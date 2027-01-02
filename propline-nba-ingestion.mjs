// Server-only optional supplemental NBA odds source. Never export the raw provider board.
const TTL_MS = 15 * 60_000;
const MATCH_TIP_TOLERANCE_MS = 15 * 60_000;
const RESERVE_REQUESTS = 100;
const MAX_BODY_BYTES = 20 * 1024 * 1024;
const MARKETS = Object.freeze({
  player_points: 'pts', player_rebounds: 'reb', player_assists: 'ast',
  player_threes: 'fg3m', player_points_rebounds_assists: 'pra',
  player_points_rebounds: 'pr', player_points_assists: 'pa',
  player_rebounds_assists: 'ra', player_steals: 'stl', player_blocks: 'blk',
});
const BOOKS = Object.freeze({ draftkings:'DraftKings', fanduel:'FanDuel', bet365:'bet365',
  sportsbet:'Sportsbet', pointsbet:'PointsBet', pointsbet_au:'PointsBet', betmgm:'BetMGM',
  caesars:'Caesars', fanatics:'Fanatics' });
const TEAM_NAMES = Object.freeze({
  'atlanta hawks':'ATL', 'boston celtics':'BOS', 'brooklyn nets':'BKN', 'charlotte hornets':'CHA',
  'chicago bulls':'CHI', 'cleveland cavaliers':'CLE', 'dallas mavericks':'DAL', 'denver nuggets':'DEN',
  'detroit pistons':'DET', 'golden state warriors':'GSW', 'houston rockets':'HOU', 'indiana pacers':'IND',
  'los angeles clippers':'LAC', 'la clippers':'LAC', 'los angeles lakers':'LAL', 'la lakers':'LAL',
  'memphis grizzlies':'MEM', 'miami heat':'MIA', 'milwaukee bucks':'MIL', 'minnesota timberwolves':'MIN',
  'new orleans pelicans':'NOP', 'new york knicks':'NYK', 'oklahoma city thunder':'OKC',
  'orlando magic':'ORL', 'philadelphia 76ers':'PHI', 'phoenix suns':'PHX', 'portland trail blazers':'POR',
  'sacramento kings':'SAC', 'san antonio spurs':'SAS', 'toronto raptors':'TOR',
  'utah jazz':'UTA', 'washington wizards':'WAS',
});
const keyName = name => String(name ?? '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const team = name => TEAM_NAMES[keyName(name)] || null;
const number = n => typeof n === 'number' && Number.isFinite(n);
const safeId = x => (typeof x === 'string' || typeof x === 'number') && /^[a-zA-Z0-9_:-]{1,100}$/.test(String(x)) ? String(x) : null;
const time = value => typeof value === 'string' ? Date.parse(value) : NaN;

function odds(o) {
  const p = o?.price;
  const american = Number.isInteger(p) && Math.abs(p) >= 100 && Math.abs(p) <= 100000
    ? (p > 0 ? '+' + p : String(p)) : null;
  const decimal = number(o?.price_decimal) ? o.price_decimal :
    american ? (p > 0 ? 1 + p / 100 : 1 + 100 / -p) : null;
  return number(decimal) && decimal > 1 && decimal <= 1000
    ? { decimalOdds: decimal, americanOdds: american } : null;
}

// Require the explicit line_type from the outcome or its containing market.
// Never infer an alternate merely because it is far from the main line.
export function normalizePropLineNba(raw, observedMs) {
  if (!Array.isArray(raw) || !number(observedMs)) return [];
  const events = [];
  for (const e of raw) {
    const eventId = safeId(e?.id);
    const away = team(e?.away_team), home = team(e?.home_team);
    const tip = time(e?.commence_time);
    if (!eventId || e?.sport_key !== 'basketball_nba' || e?.live !== false || e?.is_outright === true ||
        !away || !home || away === home || !number(tip) || tip <= observedMs) continue;
    const quotes = [];
    for (const b of Array.isArray(e.bookmakers) ? e.bookmakers : []) {
      const bookmaker = BOOKS[b?.key];
      if (!bookmaker) continue;
      for (const m of Array.isArray(b.markets) ? b.markets : []) {
        const market = MARKETS[m?.key];
        if (!market || m?.suspended_at != null || (m?.period != null && m.period !== 'full_game')) continue;
        for (const o of Array.isArray(m.outcomes) ? m.outcomes : []) {
          const type = o?.line_type ?? m?.line_type;
          if (type !== 'alternate' && type !== 'milestone' && type !== 'main') continue;
          if (o?.line_type != null && m?.line_type != null && o.line_type !== m.line_type) continue;
          const playerId = safeId(o?.player_id);
          const playerName = typeof o?.description === 'string' ? o.description.trim() : '';
          const playerTeam = team(o?.player_team);
          const seen = time(o?.last_seen_at);
          const price = odds(o);
          if (!playerId || !playerName || !playerTeam || ![away, home].includes(playerTeam) ||
              !number(seen) || seen > observedMs || seen >= tip || observedMs - seen >= TTL_MS || !price) continue;
          let line, side;
          if (type === 'milestone') {
            const match = /^(\d+)\+\s+\S/.exec(String(o?.name || ''));
            const threshold = match ? Number(match[1]) : null;
            if (!Number.isSafeInteger(threshold) || threshold < 1 || (o?.point != null && o.point !== threshold)) continue;
            line = threshold - 0.5;
            side = 'over';
          } else {
            if (!number(o?.point) || o.point <= 0 || !['Over','Under'].includes(o?.name)) continue;
            line = o.point;
            side = o.name.toLowerCase();
          }
          const quoteId = safeId(o?.outcome_id) || safeId(o?.book_outcome_id) ||
            ['pl', eventId, playerId, b.key, market, type, side, line].join(':');
          quotes.push({playerName, playerTeam, sourcePlayerId: playerId, sourceEventId: eventId,
            market, side, line, sourceLineType: type, bookmaker, source: 'PropLine',
            quoteId, quotedAt: new Date(seen).toISOString(), ...price});
        }
      }
    }
    if (quotes.length) events.push({eventId, away, home, tip, quotes});
  }
  return events;
}

// Join the provider's player+team and matchup to ONE current ESPN roster/game.
// Keep the raw provider identifiers out of regular player/game identity fields.
export function matchPropLineToSlate(events, games, rosters, nowMs) {
  const out = new Map();
  if (!Array.isArray(events) || !Array.isArray(games) || !(rosters?.byId instanceof Map) || !number(nowMs)) return out;
  const people = [...rosters.byId.values()];
  for (const e of events) {
    const matches = games.filter(g => g?.state === 'pre' && g.espnGameId && g.gameKey && g.away === e.away && g.home === e.home &&
      time(g.tipISO) > nowMs && Math.abs(time(g.tipISO) - e.tip) <= MATCH_TIP_TOLERANCE_MS);
    if (matches.length !== 1) continue;
    const g = matches[0], officialTip = time(g.tipISO);
    for (const q of e.quotes) {
      if (q.side !== 'over' || q.sourceLineType === 'main') continue;
      const qMs = time(q.quotedAt);
      if (!number(qMs) || qMs > nowMs || qMs >= officialTip || nowMs - qMs >= TTL_MS) continue;
      const pm = people.filter(p => p?.espnPlayerId && p.playerKey && p.team === q.playerTeam &&
        p.status !== 'Out' && keyName(p.name) === keyName(q.playerName));
      if (pm.length !== 1) continue;
      const p = pm[0], k = p.playerKey + '|' + g.gameKey + '|' + q.market;
      const candidate = { line:q.line, side:'over', decimalOdds:q.decimalOdds, americanOdds:q.americanOdds,
        bookmaker:q.bookmaker, vendor:q.bookmaker, source:q.source, quoteId:q.quoteId, quotedAt:q.quotedAt,
        eventId:String(g.espnGameId), playerId:String(p.espnPlayerId), gameKey:g.gameKey,
        playerKey:p.playerKey, tipISO:g.tipISO, espnGameId:String(g.espnGameId), espnPlayerId:String(p.espnPlayerId),
        market:q.market, marketType:q.sourceLineType === 'milestone' ? 'milestone' : 'over_under',
        sourceLineType:q.sourceLineType };
      const rows = out.get(k) || [];
      rows.push(candidate);
      out.set(k, rows);
    }
  }
  return out;
}

// Bound the decoded response in the live fetch, so unexpectedly large boards cannot
// exhaust the small service's memory. Synthetic test fetch adapters may omit body.
async function boundedJson(r) {
  const declared = Number(r?.headers?.get?.('content-length'));
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    await r?.body?.cancel?.();
    return null;
  }
  if (!r?.body?.getReader) return r.json();
  const reader = r.body.getReader(), chunks = [];
  let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) { await reader.cancel(); return null; }
      chunks.push(value);
    }
    const combined = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { combined.set(chunk, offset); offset += chunk.byteLength; }
    return JSON.parse(new TextDecoder().decode(combined));
  } finally { reader.releaseLock(); }
}

// A single process-local collection per 15 minutes, even on failed or forced refreshes.
// Use the same central cache via both site projections; never perform a call per game.
export function createPropLineNbaSource({
  getKey = () => process.env.PROPLINE_API_KEY || '',
  enabled = () => process.env.CK_PROPLINE_ENABLED === '1',
  fetchImpl = globalThis.fetch, clock = Date.now,
} = {}) {
  let lastAttempt = -Infinity, lastSuccess = -Infinity, pausedUntil = 0, cached = [], inflight = null;
  async function refresh() {
    const now = clock();
    if (!enabled() || !String(getKey() || '').trim() || typeof fetchImpl !== 'function') return [];
    if (inflight) return inflight;
    if (now < pausedUntil || now - lastAttempt < TTL_MS) return now - lastSuccess < TTL_MS ? cached : [];
    lastAttempt = now;
    inflight = Promise.resolve().then(async () => {
      try {
        const url = new URL('https://api.prop-line.com/v1/sports/basketball_nba/odds');
        url.searchParams.set('markets', ['player_points','player_rebounds','player_assists','player_threes','player_points_rebounds_assists'].join(','));
        url.searchParams.set('includePregameOnly', 'true');
        url.searchParams.set('bookmakers', Object.keys(BOOKS).join(','));
        const r = await fetchImpl(url, {
          headers: { Accept:'application/json', 'X-API-Key':String(getKey()).trim() },
          signal:AbortSignal.timeout(12_000), redirect:'error',
        });
        const remaining = r?.headers?.get?.('X-Daily-Remaining');
        if (r?.status === 429 || (remaining != null && remaining !== '' && Number(remaining) <= RESERVE_REQUESTS)) {
          const reset = Number(r?.headers?.get?.('X-Daily-Reset')) * 1000;
          const t = new Date(clock()); t.setUTCHours(24,0,0,0);
          pausedUntil = Number.isFinite(reset) && reset > clock() ? Math.max(reset, clock() + TTL_MS) : t.getTime();
        }
        if (!r?.ok) { cached = []; lastSuccess = -Infinity; return []; }
        const raw = await boundedJson(r), received = clock();
        if (!Array.isArray(raw)) { cached = []; lastSuccess = -Infinity; return []; }
        cached = normalizePropLineNba(raw, received);
        lastSuccess = received;
        return cached;
      } catch { cached = []; lastSuccess = -Infinity; return []; }
      finally { inflight = null; }
    });
    return inflight;
  }
  return async ({games, rosters}) => {
    const data = await refresh();
    return matchPropLineToSlate(data, games, rosters, clock());
  };
}
