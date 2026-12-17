// Automated daily NBA slate discovery, BALLDONTLIE + ESPN enrichment, and universal prop unifier for Court Kings.
// Never invents stats, odds, or results: missing inputs stay null ("Unavailable" / neutral 50 baseline).

import { CK_MARKETS, CK_ZONES, ckMarketMeta, normalizeCkMarket, scorePropRow } from './scoring.mjs';

const TEAM_ALIASES = Object.freeze({
  GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', UTAH: 'UTA',
  WSH: 'WAS', PHO: 'PHX', BRK: 'BKN', CHO: 'CHA', NJN: 'BKN',
});

export function normalizeTeamTri(code) {
  if (typeof code !== 'string') return '';
  const up = code.trim().toUpperCase().replace(/[^A-Z]/g, '');
  return TEAM_ALIASES[up] || up;
}

export function parseMatchupCode(gameText) {
  if (typeof gameText !== 'string') return null;
  const m = gameText.toUpperCase().match(/\b([A-Z]{2,4})\s*(?:@|\bAT\b|\bVS\.?\b|\bV\.?\b)\s*([A-Z]{2,4})\b/);
  if (!m) return null;
  const isVs = /\bVS\.?\b|\bV\.?\b/.test(m[0]);
  const away = normalizeTeamTri(isVs ? m[2] : m[1]);
  const home = normalizeTeamTri(isVs ? m[1] : m[2]);
  if (!away || !home || away === home) return null;
  return { away, home, gameKey: `${away}-${home}`, label: `${away} @ ${home}` };
}

export function parseOddsPair(rawOdds) {
  if (rawOdds === null || rawOdds === undefined || rawOdds === '') {
    return { decimalOdds: null, americanOdds: null };
  }
  const s = String(rawOdds).trim().replace(/[−–]/g, '-');
  if (/^[+-]\d{3,5}$/.test(s)) {
    const us = Number(s);
    if (!Number.isFinite(us) || Math.abs(us) < 100) return { decimalOdds: null, americanOdds: null };
    const dec = us > 0 ? 1 + us / 100 : 1 + 100 / Math.abs(us);
    return {
      decimalOdds: Math.round(dec * 100) / 100,
      americanOdds: us > 0 ? `+${us}` : String(us),
    };
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return { decimalOdds: null, americanOdds: null };
  if (n >= 100 || n <= -100) {
    const us = Math.round(n);
    const dec = us > 0 ? 1 + us / 100 : 1 + 100 / Math.abs(us);
    return {
      decimalOdds: Math.round(dec * 100) / 100,
      americanOdds: us > 0 ? `+${us}` : String(us),
    };
  }
  if (n > 1.001 && n <= 1000) {
    const dec = Math.round(n * 100) / 100;
    const us = dec >= 2 ? Math.round((dec - 1) * 100) : -Math.round(100 / (dec - 1));
    return {
      decimalOdds: dec,
      americanOdds: us > 0 ? `+${us}` : String(us),
    };
  }
  return { decimalOdds: null, americanOdds: null };
}

export function parseSideAndLine(rawLine, fallbackSide = 'over') {
  if (typeof rawLine === 'number' && Number.isFinite(rawLine) && rawLine >= 0) {
    return { side: fallbackSide === 'under' ? 'under' : 'over', line: Math.round(rawLine * 10) / 10 };
  }
  if (typeof rawLine !== 'string') return null;
  const cleaned = rawLine.trim();
  const m = cleaned.match(/^(?:(over|under|o|u)\s*)?(\d{1,3}(?:\.[05])?)/i);
  if (!m) return null;
  const token = (m[1] || fallbackSide || 'over').toLowerCase();
  const side = token.startsWith('u') ? 'under' : 'over';
  const line = Number(m[2]);
  if (!Number.isFinite(line) || line < 0) return null;
  return { side, line: Math.round(line * 10) / 10 };
}

function cleanPlayerKey(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(jr|sr|ii|iii|iv)\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function posBucket(pos) {
  const p = String(pos || '').toUpperCase().trim();
  if (p.includes('PG')) return 'PG';
  if (p.includes('SG')) return 'SG';
  if (p.includes('SF')) return 'SF';
  if (p.includes('PF')) return 'PF';
  if (p === 'C' || p.startsWith('C-') || p.endsWith('-C')) return 'C';
  if (p.startsWith('G')) return 'G';
  if (p.startsWith('F')) return 'F';
  return 'G';
}

function parseMinutesNum(minVal) {
  if (typeof minVal === 'number' && Number.isFinite(minVal) && minVal >= 0) return minVal;
  if (typeof minVal !== 'string') return 0;
  const parts = minVal.trim().split(':');
  if (parts.length === 2) {
    const m = Number(parts[0]), s = Number(parts[1]);
    return Number.isFinite(m) && Number.isFinite(s) ? m + s / 60 : 0;
  }
  const n = Number(parts[0]);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function statForMarket(market, box) {
  const n = k => (typeof box?.[k] === 'number' && Number.isFinite(box[k]) ? box[k] : 0);
  switch (market) {
    case 'pts': return n('pts');
    case 'reb': return n('reb');
    case 'ast': return n('ast');
    case 'fg3m': return n('fg3m');
    case 'pra': return n('pts') + n('reb') + n('ast');
    case 'pr': return n('pts') + n('reb');
    case 'pa': return n('pts') + n('ast');
    case 'ra': return n('reb') + n('ast');
    case 'stl': return n('stl');
    case 'blk': return n('blk');
    default: return null;
  }
}

function formatEtDate(ms, offsetDays = 0) {
  const d = new Date(ms + offsetDays * 86400000);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d).map(p => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * Computes L5 and L10 team pace (possessions per 48 min) and Opponent DvP ranks (#1-#30)
 * from verified final BALLDONTLIE player box score rows.
 */
export function buildTeamAnalyticsFromStats(statRows) {
  if (!Array.isArray(statRows) || !statRows.length) {
    return { teamPace: new Map(), dvpRanks: new Map() };
  }
  // Group box rows by game_id -> team_id
  const games = new Map();
  for (const r of statRows) {
    const g = r?.game;
    const teamId = r?.team?.id;
    const tri = normalizeTeamTri(r?.team?.abbreviation);
    if (!g || (g.status_state !== 'final' && g.status !== 'Final') || g.postponed === true || g.postseason === true) continue;
    if (!g.id || !teamId || !tri) continue;
    const mins = parseMinutesNum(r.min);
    const played = mins > 0 || ['fga', 'fgm', 'reb', 'ast', 'stl', 'blk'].some(k => Number(r[k]) > 0);
    if (!played) continue;

    let gEntry = games.get(g.id);
    if (!gEntry) {
      gEntry = { id: g.id, date: String(g.date || ''), teams: new Map() };
      games.set(g.id, gEntry);
    }
    let tEntry = gEntry.teams.get(teamId);
    if (!tEntry) {
      tEntry = { teamId, tri, min: 0, fga: 0, fta: 0, oreb: 0, turnover: 0, players: [] };
      gEntry.teams.set(teamId, tEntry);
    }
    tEntry.min += mins;
    tEntry.fga += Number(r.fga) || 0;
    tEntry.fta += Number(r.fta) || 0;
    tEntry.oreb += Number(r.oreb) || 0;
    tEntry.turnover += Number(r.turnover) || 0;
    tEntry.players.push({ pos: posBucket(r?.player?.position), row: r, mins });
  }

  // Compute per-team game pace history & opponent allowed by position
  const teamGamePaces = new Map(); // tri -> [{ date, pace }]
  const oppAllowed = new Map(); // `${oppTri}|${posGroup}|${market}` -> { sum, games: Set }

  for (const g of games.values()) {
    const sides = [...g.teams.values()];
    if (sides.length !== 2) continue;
    const [t1, t2] = sides;
    const poss1 = t1.fga + 0.44 * t1.fta - t1.oreb + t1.turnover;
    const poss2 = t2.fga + 0.44 * t2.fta - t2.oreb + t2.turnover;
    if (poss1 > 40 && poss2 > 40) {
      const avgPoss = (poss1 + poss2) / 2;
      const teamMinutes = Math.max(240, (t1.min + t2.min) / 2);
      const pace48 = (avgPoss / (teamMinutes / 5)) * 48;
      if (pace48 >= 80 && pace48 <= 120) {
        for (const t of sides) {
          const arr = teamGamePaces.get(t.tri) || [];
          arr.push({ date: g.date, pace: pace48 });
          teamGamePaces.set(t.tri, arr);
        }
      }
    }

    // DvP aggregation: what t1 allowed to t2's players, and t2 allowed to t1's players
    for (const [defTeam, offTeam] of [[t1, t2], [t2, t1]]) {
      const broadTotals = { G: {}, F: {}, C: {} };
      for (const p of offTeam.players) {
        const broad = p.pos === 'PG' || p.pos === 'SG' || p.pos === 'G' ? 'G' : p.pos === 'C' ? 'C' : 'F';
        for (const m of CK_MARKETS) {
          if (m.id === 'all') continue;
          const val = statForMarket(m.id, p.row) || 0;
          broadTotals[broad][m.id] = (broadTotals[broad][m.id] || 0) + val;
          if (['PG', 'SG', 'SF', 'PF', 'C'].includes(p.pos)) {
            const keyExact = `${defTeam.tri}|${p.pos}|${m.id}`;
            const rec = oppAllowed.get(keyExact) || { sum: 0, count: 0 };
            rec.sum += val;
            rec.count += Math.max(p.mins / 32, 0.25);
            oppAllowed.set(keyExact, rec);
          }
        }
      }
      for (const broad of ['G', 'F', 'C']) {
        for (const [mId, total] of Object.entries(broadTotals[broad])) {
          const keyBroad = `${defTeam.tri}|${broad}|${mId}`;
          const rec = oppAllowed.get(keyBroad) || { sum: 0, count: 0 };
          rec.sum += total;
          rec.count += 1;
          oppAllowed.set(keyBroad, rec);
        }
      }
    }
  }

  const teamPace = new Map();
  for (const [tri, list] of teamGamePaces) {
    list.sort((a, b) => b.date.localeCompare(a.date));
    const l5Slice = list.slice(0, 5);
    const l10Slice = list.slice(0, 10);
    const avg = arr => (arr.length ? Math.round((arr.reduce((s, x) => s + x.pace, 0) / arr.length) * 100) / 100 : null);
    teamPace.set(tri, { l5: avg(l5Slice), l10: avg(l10Slice), sample: l10Slice.length });
  }

  // Rank teams 1..N (scaled to 1..30 when all 30 teams present; #1 = lowest allowed, #30 = highest allowed)
  const dvpRanks = new Map();
  const posGroups = ['PG', 'SG', 'SF', 'PF', 'C', 'G', 'F'];
  for (const pos of posGroups) {
    for (const m of CK_MARKETS) {
      if (m.id === 'all') continue;
      const entries = [];
      for (const [k, rec] of oppAllowed) {
        const [tri, kPos, kMkt] = k.split('|');
        if (kPos === pos && kMkt === m.id && rec.count >= 2) {
          entries.push({ tri, perGame: rec.sum / rec.count });
        }
      }
      if (entries.length < 4) continue;
      entries.sort((a, b) => a.perGame - b.perGame);
      const n = entries.length;
      entries.forEach((item, idx) => {
        const scaledRank = n === 30 ? idx + 1 : Math.max(1, Math.min(30, Math.round(1 + (idx / Math.max(1, n - 1)) * 29)));
        dvpRanks.set(`${item.tri}|${pos}|${m.id}`, {
          rank: scaledRank,
          teamsRanked: n,
          allowedPerGame: Math.round(item.perGame * 10) / 10,
        });
      });
    }
  }

  return { teamPace, dvpRanks };
}

/**
 * Converts existing research doc (`props`, `alerts`, `testerCards`) and Tiffany_AI `markets`
 * into normalized Court Kings candidate prop rows without inventing prices or stats.
 */
export function extractSitePropCandidates({ researchDoc, testerCards = [], tiffanyMarkets = [], nowMs = Date.now() }) {
  const candidates = new Map();
  const addCandidate = raw => {
    const market = normalizeCkMarket(raw.market);
    if (!market) return;
    const player = typeof raw.player === 'string' ? raw.player.trim() : '';
    if (!player || player.length < 3) return;
    const parsedLine = parseSideAndLine(raw.line, raw.side);
    if (!parsedLine) return;
    const matchup = parseMatchupCode(raw.game || '');
    const gameKey = matchup?.gameKey || '';
    const gameLabel = matchup?.label || String(raw.game || '').trim();
    if (!gameLabel) return;
    const tipMs = raw.tipUTC ? Date.parse(raw.tipUTC) : raw.tipAEDT ? Date.parse(raw.tipAEDT) : NaN;
    if (Number.isFinite(tipMs) && tipMs <= nowMs - 3.5 * 3600 * 1000) return;

    const { decimalOdds, americanOdds } = parseOddsPair(raw.odds);
    const dedupeKey = `${cleanPlayerKey(player)}|${gameKey || gameLabel}|${market}|${parsedLine.side}|${parsedLine.line}`;
    const existing = candidates.get(dedupeKey);
    if (existing) {
      if ((decimalOdds && (!existing.decimalOdds || decimalOdds > existing.decimalOdds))) {
        existing.decimalOdds = decimalOdds;
        existing.americanOdds = americanOdds;
        existing.bookmaker = raw.bookmaker || existing.bookmaker;
      }
      if (raw.coinEligible) existing.coinEligible = true;
      if (raw.marketId && !existing.marketId) existing.marketId = raw.marketId;
      if (raw.exactSplits && !existing.exactSplits) existing.exactSplits = raw.exactSplits;
      if (raw.shotChartInputs && !existing.shotChartInputs) existing.shotChartInputs = raw.shotChartInputs;
      return;
    }

    // Extract hits/misses if exactSplits.l10 is already verified on the card
    let hits = null, misses = null, sampleSize = null, l10Pct = null;
    const l10Split = raw.exactSplits?.l10;
    if (l10Split && Number.isInteger(l10Split.hit) && Number.isInteger(l10Split.of) && l10Split.of > 0) {
      hits = l10Split.hit;
      misses = l10Split.of - l10Split.hit;
      sampleSize = l10Split.of;
      l10Pct = Math.round((hits / sampleSize) * 1000) / 10;
    } else if (typeof raw.l10 === 'number' && Number.isFinite(raw.l10)) {
      l10Pct = raw.l10;
    }

    // Extract verified shot-zone attempts if shotChartInputs are attached
    let zones = null;
    const l5Zones = raw.shotChartInputs?.lastFive?.zones;
    const h2hZones = raw.shotChartInputs?.headToHead?.zones;
    if (l5Zones || h2hZones) {
      zones = {};
      for (const z of CK_ZONES) {
        const a1 = Number(l5Zones?.[z.id]?.attempted) || 0;
        const m1 = Number(l5Zones?.[z.id]?.made) || 0;
        const a2 = Number(h2hZones?.[z.id]?.attempted) || 0;
        const m2 = Number(h2hZones?.[z.id]?.made) || 0;
        const att = a1 + a2;
        const made = m1 + m2;
        if (att > 0) {
          // Estimate zone defensive rank from FG% allowed in H2H/recent verified shots when full league shot rank is absent
          const fgPct = (made / att) * 100;
          const estRank = Math.max(1, Math.min(30, Math.round(1 + ((fgPct - 28) / 40) * 29)));
          zones[z.id] = { fga: att, fgm: made, oppFgPct: Math.round(fgPct * 10) / 10, oppRank: estRank };
        }
      }
      if (!Object.keys(zones).length) zones = null;
    }

    candidates.set(dedupeKey, {
      id: raw.id || `ck-${Buffer.from(dedupeKey).toString('base64url').slice(0, 22)}`,
      player,
      playerKey: cleanPlayerKey(player),
      team: normalizeTeamTri(raw.team || '') || '',
      opp: '',
      position: raw.position || '',
      availability: raw.availability || (raw.questionable ? 'Q' : ''),
      questionable: Boolean(raw.questionable || raw.availability === 'Q'),
      game: gameLabel,
      gameKey,
      away: matchup?.away || '',
      home: matchup?.home || '',
      tipISO: Number.isFinite(tipMs) ? new Date(tipMs).toISOString() : null,
      market,
      side: parsedLine.side,
      line: parsedLine.line,
      decimalOdds,
      americanOdds,
      bookmaker: raw.bookmaker || null,
      source: raw.source || 'Court Kingz Research',
      coinEligible: Boolean(raw.coinEligible && decimalOdds && decimalOdds >= 1.01),
      marketId: raw.marketId || null,
      espnGameId: raw.espnGameId || null,
      espnPlayerId: raw.espnPlayerId || null,
      hits,
      misses,
      sampleSize,
      l10Pct,
      zones,
      logs: Array.isArray(raw.logs) ? raw.logs : [],
      dvpRank: typeof raw.dvpRank === 'number' ? raw.dvpRank : null,
      dvpAllowed: typeof raw.dvpAllowed === 'number' ? raw.dvpAllowed : null,
      paceL10: raw.paceL10 || null,
      paceL5: raw.paceL5 || null,
    });
  };

  for (const r of Array.isArray(researchDoc?.props) ? researchDoc.props : []) {
    if (!r || typeof r !== 'object') continue;
    addCandidate({
      id: r.id,
      player: r.player,
      team: r.team,
      game: r.game,
      tipAEDT: r.tipAEDT || r.tipUTC,
      market: r.market || r.prop,
      side: r.side === 'under' ? 'under' : 'over',
      line: r.line,
      odds: r.odds,
      bookmaker: r.bookmaker || r.bookie || r.book || null,
      l10: r.l10,
      exactSplits: r.exactSplits,
      source: "Today's Props",
      coinEligible: true,
    });
  }

  for (const r of Array.isArray(researchDoc?.alerts) ? researchDoc.alerts : []) {
    if (!r || typeof r !== 'object') continue;
    addCandidate({
      id: r.id,
      player: r.player,
      team: r.team,
      game: r.game,
      tipAEDT: r.tipAEDT || r.tipUTC,
      market: r.prop || r.market,
      side: r.side,
      line: r.line,
      odds: r.odds,
      bookmaker: r.bookmaker || r.bookie || r.book || null,
      l10: r.l10,
      exactSplits: r.exactSplits,
      source: 'AI Watching',
      coinEligible: true,
    });
  }

  for (const r of Array.isArray(testerCards) ? testerCards : []) {
    if (!r || typeof r !== 'object') continue;
    addCandidate({
      id: r.id,
      player: r.player,
      team: r.team,
      game: r.game,
      tipAEDT: r.tipAEDT,
      market: r.market,
      line: r.line,
      odds: r.odds,
      bookmaker: r.bookmaker || null,
      l10: r.l10,
      exactSplits: r.exactSplits,
      shotChartInputs: r.shotChartInputs,
      source: 'AI Watching Card',
      coinEligible: false,
    });
  }

  for (const m of Array.isArray(tiffanyMarkets) ? tiffanyMarkets : []) {
    if (!m || typeof m !== 'object' || m.status !== 'open') continue;
    addCandidate({
      id: `blt-${m.id}`,
      marketId: m.id,
      player: m.player,
      game: m.game,
      tipUTC: m.tipUTC,
      market: m.market,
      side: m.side,
      line: m.lineNum,
      odds: m.odds,
      bookmaker: 'Tiffany_AI',
      source: 'Tiffany_AI Board',
      coinEligible: true,
    });
  }

  return [...candidates.values()];
}

const BDL_PROP_MARKET_MAP = Object.freeze({
  points: 'pts',
  rebounds: 'reb',
  assists: 'ast',
  threes: 'fg3m',
  three_pointers_made: 'fg3m',
  points_rebounds_assists: 'pra',
  points_rebounds: 'pr',
  points_assists: 'pa',
  rebounds_assists: 'ra',
  steals: 'stl',
  blocks: 'blk',
});

/**
 * Stateful automated daily Court Kings slate manager with TTL caching + background refresh.
 */
export function createCourtKingsSlateService({
  getBdlKey = () => process.env.BALLDONTLIE_API_KEY || '',
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
  ttlMs = 15 * 60 * 1000,
  analyticsTtlMs = 2 * 60 * 60 * 1000,
} = {}) {
  let cachedExternal = null;
  let cachedExternalAt = 0;
  let inflightExternal = null;
  let cachedAnalytics = null;
  let cachedAnalyticsAt = 0;

  async function bdlGet(path, params, apiKey) {
    if (!apiKey || typeof fetchImpl !== 'function') return null;
    const url = new URL(path, 'https://api.balldontlie.io');
    for (const [k, v] of params) url.searchParams.append(k, String(v));
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/json', Authorization: apiKey.trim() },
      redirect: 'error',
      signal: AbortSignal.timeout(7500),
    });
    if (!res.ok) return null;
    return res.json();
  }

  async function espnScoreboard(dates) {
    if (typeof fetchImpl !== 'function') return [];
    const games = [];
    for (const d of dates) {
      try {
        const ymd = d.replace(/-/g, '');
        const res = await fetchImpl(
          `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${ymd}`,
          { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5500) }
        );
        if (!res.ok) continue;
        const json = await res.json();
        for (const ev of Array.isArray(json?.events) ? json.events : []) {
          const comp = ev?.competitions?.[0];
          const awayC = comp?.competitors?.find(c => c.homeAway === 'away');
          const homeC = comp?.competitors?.find(c => c.homeAway === 'home');
          const away = normalizeTeamTri(awayC?.team?.abbreviation || '');
          const home = normalizeTeamTri(homeC?.team?.abbreviation || '');
          const state = ev?.status?.type?.state;
          if (!away || !home || state === 'post') continue;
          games.push({
            espnGameId: String(ev.id || ''),
            away,
            home,
            gameKey: `${away}-${home}`,
            label: `${away} @ ${home}`,
            tipISO: ev.date ? new Date(ev.date).toISOString() : null,
            state: state || 'pre',
          });
        }
      } catch {
        // Ignore transient ESPN network errors; fail gracefully
      }
    }
    const unique = new Map();
    for (const g of games) if (!unique.has(g.gameKey)) unique.set(g.gameKey, g);
    return [...unique.values()];
  }

  async function refreshAnalytics(apiKey, nowMs) {
    if (cachedAnalytics && nowMs - cachedAnalyticsAt < analyticsTtlMs) return cachedAnalytics;
    if (!apiKey) return { teamPace: new Map(), dvpRanks: new Map(), playerLogs: new Map(), playerMeta: new Map() };

    const endDay = formatEtDate(nowMs, 0);
    const startDay = formatEtDate(nowMs, -24);
    const statRows = [];
    let cursor = null;
    for (let page = 0; page < 8; page++) {
      const params = [
        ['start_date', startDay],
        ['end_date', endDay],
        ['per_page', '100'],
        ['postseason', 'false'],
      ];
      if (cursor !== null) params.push(['cursor', String(cursor)]);
      const json = await bdlGet('/v1/stats', params, apiKey).catch(() => null);
      if (!Array.isArray(json?.data) || !json.data.length) break;
      statRows.push(...json.data);
      cursor = json?.meta?.next_cursor ?? null;
      if (cursor === null) break;
    }

    const { teamPace, dvpRanks } = buildTeamAnalyticsFromStats(statRows);
    const playerLogs = new Map();
    const playerMeta = new Map();

    // Build per-player recent non-DNP logs (newest first)
    const sortedRows = [...statRows].sort((a, b) => String(b?.game?.date || '').localeCompare(String(a?.game?.date || '')));
    for (const r of sortedRows) {
      const g = r?.game;
      if (!g || (g.status_state !== 'final' && g.status !== 'Final') || g.postponed === true) continue;
      const mins = parseMinutesNum(r.min);
      const played = mins > 0 || ['fga', 'fgm', 'reb', 'ast', 'stl', 'blk'].some(k => Number(r[k]) > 0);
      if (!played) continue;
      const fullName = `${r?.player?.first_name || ''} ${r?.player?.last_name || ''}`.trim();
      const pKey = cleanPlayerKey(fullName);
      if (!pKey) continue;
      const teamTri = normalizeTeamTri(r?.team?.abbreviation || '');
      if (!playerMeta.has(pKey)) {
        playerMeta.set(pKey, {
          bdlPlayerId: r.player.id,
          name: fullName,
          team: teamTri,
          position: posBucket(r?.player?.position || ''),
        });
      }
      const list = playerLogs.get(pKey) || [];
      if (list.length < 10 && !list.some(x => x.gameId === g.id)) {
        list.push({
          gameId: g.id,
          date: String(g.date || '').slice(5).replace('-', '/'),
          isoDate: String(g.date || ''),
          teamId: r?.team?.id,
          homeTeamId: g.home_team_id,
          visitorTeamId: g.visitor_team_id,
          minutes: mins,
          box: r,
        });
        playerLogs.set(pKey, list);
      }
    }

    cachedAnalytics = { teamPace, dvpRanks, playerLogs, playerMeta };
    cachedAnalyticsAt = nowMs;
    return cachedAnalytics;
  }

  async function refreshExternalSlate(nowMs) {
    const apiKey = getBdlKey();
    const isTestEnv = process.env.NODE_ENV === 'test' && fetchImpl === globalThis.fetch;
    if (isTestEnv) {
      return {
        games: [],
        externalProps: [],
        analytics: { teamPace: new Map(), dvpRanks: new Map(), playerLogs: new Map(), playerMeta: new Map() },
        fetchedAt: new Date(nowMs).toISOString(),
        liveSource: 'local-research-only',
      };
    }

    const todayEt = formatEtDate(nowMs, 0);
    const tomorrowEt = formatEtDate(nowMs, 1);
    const [espnGames, analytics, bdlGamesJson] = await Promise.all([
      espnScoreboard([todayEt, tomorrowEt]),
      refreshAnalytics(apiKey, nowMs),
      apiKey
        ? bdlGet('/v1/games', [['dates[]', todayEt], ['dates[]', tomorrowEt], ['per_page', '50']], apiKey).catch(() => null)
        : Promise.resolve(null),
    ]);

    const gamesByKey = new Map();
    for (const eg of espnGames) {
      gamesByKey.set(eg.gameKey, { ...eg, bdlGameId: null });
    }

    const teamIdToTri = new Map();
    const upcomingBdlGames = [];
    for (const bg of Array.isArray(bdlGamesJson?.data) ? bdlGamesJson.data : []) {
      const away = normalizeTeamTri(bg?.visitor_team?.abbreviation || '');
      const home = normalizeTeamTri(bg?.home_team?.abbreviation || '');
      if (bg?.visitor_team?.id && away) teamIdToTri.set(bg.visitor_team.id, away);
      if (bg?.home_team?.id && home) teamIdToTri.set(bg.home_team.id, home);
      if (!away || !home || bg.postponed === true || bg.status_state === 'final' || bg.status === 'Final') continue;
      const gameKey = `${away}-${home}`;
      const existing = gamesByKey.get(gameKey) || {
        espnGameId: null,
        away,
        home,
        gameKey,
        label: `${away} @ ${home}`,
        tipISO: bg.datetime ? new Date(bg.datetime).toISOString() : null,
        state: bg.status_state === 'in_progress' ? 'in' : 'pre',
      };
      existing.bdlGameId = bg.id;
      if (!existing.tipISO && bg.datetime) existing.tipISO = new Date(bg.datetime).toISOString();
      gamesByKey.set(gameKey, existing);
      upcomingBdlGames.push(existing);
    }

    // Select the primary active/next slate (if today has active games use them, plus tomorrow's upcoming slate)
    const externalProps = [];
    if (apiKey && upcomingBdlGames.length) {
      const propFetchGames = upcomingBdlGames.slice(0, 14);
      const activePlayersJson = await bdlGet(
        '/v1/players/active',
        [['per_page', '100']],
        apiKey
      ).catch(() => null);
      const bdlIdToPlayer = new Map();
      for (const p of Array.isArray(activePlayersJson?.data) ? activePlayersJson.data : []) {
        if (p?.id) {
          bdlIdToPlayer.set(p.id, {
            name: `${p.first_name || ''} ${p.last_name || ''}`.trim(),
            team: normalizeTeamTri(p?.team?.abbreviation || ''),
            position: posBucket(p.position || ''),
          });
        }
      }
      for (const meta of analytics.playerMeta.values()) {
        if (meta.bdlPlayerId && !bdlIdToPlayer.has(meta.bdlPlayerId)) {
          bdlIdToPlayer.set(meta.bdlPlayerId, meta);
        }
      }

      for (const g of propFetchGames) {
        if (!g.bdlGameId) continue;
        const propsJson = await bdlGet('/v2/odds/player_props', [['game_id', String(g.bdlGameId)]], apiKey).catch(() => null);
        if (!Array.isArray(propsJson?.data)) continue;
        // Group best Over and best Under price per (player_id, market, line_value)
        const bestBySide = new Map();
        for (const item of propsJson.data) {
          const mkt = BDL_PROP_MARKET_MAP[String(item?.prop_type || '').toLowerCase()];
          if (!mkt || item?.market?.type !== 'over_under') continue;
          const lineVal = Number(item?.line_value);
          if (!Number.isFinite(lineVal) || lineVal < 0) continue;
          const pInfo = bdlIdToPlayer.get(item.player_id);
          if (!pInfo?.name) continue;
          const vendor = String(item.vendor || '').trim() || null;

          for (const [side, rawPrice] of [['over', item?.market?.over_odds], ['under', item?.market?.under_odds]]) {
            const parsed = parseOddsPair(rawPrice);
            if (!parsed.decimalOdds) continue;
            const k = `${item.player_id}|${mkt}|${side}|${lineVal}`;
            const cur = bestBySide.get(k);
            if (!cur || parsed.decimalOdds > cur.decimalOdds) {
              bestBySide.set(k, {
                id: `bdl-${g.bdlGameId}-${item.player_id}-${mkt}-${side}-${lineVal}`,
                player: pInfo.name,
                playerKey: cleanPlayerKey(pInfo.name),
                team: pInfo.team || '',
                position: pInfo.position || '',
                game: g.label,
                gameKey: g.gameKey,
                away: g.away,
                home: g.home,
                tipISO: g.tipISO,
                espnGameId: g.espnGameId,
                market: mkt,
                side,
                line: Math.round(lineVal * 10) / 10,
                decimalOdds: parsed.decimalOdds,
                americanOdds: parsed.americanOdds,
                bookmaker: vendor,
                source: vendor ? `Live Slate · ${vendor}` : 'Live Slate',
                coinEligible: false,
              });
            }
          }
        }
        externalProps.push(...bestBySide.values());
      }
    }

    return {
      games: [...gamesByKey.values()],
      externalProps,
      analytics,
      teamIdToTri,
      fetchedAt: new Date(nowMs).toISOString(),
      liveSource: apiKey ? 'balldontlie+espn' : 'espn+research',
    };
  }

  async function getExternalSlate(nowMs, force = false) {
    if (!force && cachedExternal && nowMs - cachedExternalAt < ttlMs) return cachedExternal;
    if (inflightExternal) return inflightExternal;
    inflightExternal = refreshExternalSlate(nowMs)
      .then(res => {
        cachedExternal = res;
        cachedExternalAt = nowMs;
        inflightExternal = null;
        return res;
      })
      .catch(() => {
        inflightExternal = null;
        return cachedExternal || {
          games: [],
          externalProps: [],
          analytics: { teamPace: new Map(), dvpRanks: new Map(), playerLogs: new Map(), playerMeta: new Map() },
          teamIdToTri: new Map(),
          fetchedAt: new Date(nowMs).toISOString(),
          liveSource: 'fallback',
        };
      });
    return inflightExternal;
  }

  async function buildSlate({ kv, testerCards = [], forceRefresh = false } = {}) {
    const nowDate = now();
    const nowMs = nowDate.getTime();
    const [researchDoc, tiffanyMarkets, ext] = await Promise.all([
      kv ? kv.get('research/latest') : null,
      kv ? kv.get('blt/markets') : [],
      getExternalSlate(nowMs, forceRefresh),
    ]);

    const siteCandidates = extractSitePropCandidates({
      researchDoc,
      testerCards,
      tiffanyMarkets: Array.isArray(tiffanyMarkets) ? tiffanyMarkets : [],
      nowMs,
    });

    // Merge site props (priority: preserves coinEligible & official research splits) with automated slate props
    const mergedMap = new Map();
    for (const c of siteCandidates) {
      const key = `${c.playerKey}|${c.gameKey || c.game}|${c.market}|${c.side}|${c.line}`;
      mergedMap.set(key, { ...c });
    }
    for (const ep of ext.externalProps || []) {
      const key = `${ep.playerKey}|${ep.gameKey || ep.game}|${ep.market}|${ep.side}|${ep.line}`;
      if (mergedMap.has(key)) {
        const cur = mergedMap.get(key);
        if (!cur.decimalOdds && ep.decimalOdds) {
          cur.decimalOdds = ep.decimalOdds;
          cur.americanOdds = ep.americanOdds;
          cur.bookmaker = ep.bookmaker;
        }
        if (!cur.espnGameId && ep.espnGameId) cur.espnGameId = ep.espnGameId;
        if (!cur.team && ep.team) cur.team = ep.team;
        if (!cur.position && ep.position) cur.position = ep.position;
      } else {
        mergedMap.set(key, { ...ep });
      }
    }

    // Build unified games map with L5 & L10 pace
    const gamesMap = new Map();
    for (const g of ext.games || []) {
      const awayPace = ext.analytics.teamPace.get(g.away) || null;
      const homePace = ext.analytics.teamPace.get(g.home) || null;
      gamesMap.set(g.gameKey, {
        gameKey: g.gameKey,
        label: g.label,
        away: g.away,
        home: g.home,
        tipISO: g.tipISO,
        espnGameId: g.espnGameId || null,
        state: g.state || 'pre',
        paceL10: {
          away: awayPace?.l10 ?? null,
          home: homePace?.l10 ?? null,
          game: awayPace?.l10 && homePace?.l10 ? Math.round(((awayPace.l10 + homePace.l10) / 2) * 10) / 10 : null,
        },
        paceL5: {
          away: awayPace?.l5 ?? null,
          home: homePace?.l5 ?? null,
          game: awayPace?.l5 && homePace?.l5 ? Math.round(((awayPace.l5 + homePace.l5) / 2) * 10) / 10 : null,
        },
      });
    }

    // Enrich every prop row with team/opponent, L10/L5 pace, DvP rank, and verified L10 game logs
    const enrichedProps = [];
    for (const row of mergedMap.values()) {
      const pMeta = ext.analytics.playerMeta.get(row.playerKey);
      const team = row.team || pMeta?.team || '';
      const position = row.position || pMeta?.position || 'G';
      const parsed = parseMatchupCode(row.game);
      const away = row.away || parsed?.away || '';
      const home = row.home || parsed?.home || '';
      const gameKey = row.gameKey || parsed?.gameKey || (away && home ? `${away}-${home}` : row.game);

      if (away && home && !gamesMap.has(gameKey)) {
        const awayPace = ext.analytics.teamPace.get(away) || null;
        const homePace = ext.analytics.teamPace.get(home) || null;
        gamesMap.set(gameKey, {
          gameKey,
          label: `${away} @ ${home}`,
          away,
          home,
          tipISO: row.tipISO || null,
          espnGameId: row.espnGameId || null,
          state: 'pre',
          paceL10: {
            away: awayPace?.l10 ?? null,
            home: homePace?.l10 ?? null,
            game: awayPace?.l10 && homePace?.l10 ? Math.round(((awayPace.l10 + homePace.l10) / 2) * 10) / 10 : null,
          },
          paceL5: {
            away: awayPace?.l5 ?? null,
            home: homePace?.l5 ?? null,
            game: awayPace?.l5 && homePace?.l5 ? Math.round(((awayPace.l5 + homePace.l5) / 2) * 10) / 10 : null,
          },
        });
      }

      const resolvedTeam = team && [away, home].includes(team) ? team : away || team;
      const opp = resolvedTeam && away && home ? (resolvedTeam === away ? home : away) : row.opp || '';
      const gInfo = gamesMap.get(gameKey);

      const teamPaceObj = resolvedTeam ? ext.analytics.teamPace.get(resolvedTeam) : null;
      const oppPaceObj = opp ? ext.analytics.teamPace.get(opp) : null;
      const paceL10 = row.paceL10 || (teamPaceObj?.l10 && oppPaceObj?.l10 ? { team: teamPaceObj.l10, opp: oppPaceObj.l10 } : null);
      const paceL5 = row.paceL5 || (teamPaceObj?.l5 && oppPaceObj?.l5 ? { team: teamPaceObj.l5, opp: oppPaceObj.l5 } : null);

      const broadPos = position === 'PG' || position === 'SG' ? 'G' : position === 'SF' || position === 'PF' ? 'F' : position;
      const dvp = opp
        ? (ext.analytics.dvpRanks.get(`${opp}|${position}|${row.market}`) ||
           ext.analytics.dvpRanks.get(`${opp}|${broadPos}|${row.market}`) ||
           null)
        : null;

      let logs = Array.isArray(row.logs) && row.logs.length ? row.logs : [];
      const rawLogs = ext.analytics.playerLogs.get(row.playerKey);
      if (!logs.length && Array.isArray(rawLogs) && rawLogs.length) {
        logs = rawLogs.map(item => {
          const oppId = item.teamId === item.homeTeamId ? item.visitorTeamId : item.homeTeamId;
          const oppTri = ext.teamIdToTri?.get(oppId) || '';
          return {
            date: item.date,
            opp: oppTri,
            minutes: Math.round(item.minutes * 10) / 10,
            stat: statForMarket(row.market, item.box),
            pts: typeof item.box?.pts === 'number' ? item.box.pts : null,
          };
        });
      }

      const preScored = scorePropRow(
        {
          ...row,
          team: resolvedTeam,
          opp,
          position,
          away,
          home,
          gameKey,
          espnGameId: row.espnGameId || gInfo?.espnGameId || null,
          tipISO: row.tipISO || gInfo?.tipISO || null,
          dvpRank: row.dvpRank ?? dvp?.rank ?? null,
          dvpAllowed: row.dvpAllowed ?? dvp?.allowedPerGame ?? null,
          paceL10,
          paceL5,
          logs,
        },
        { paceWindow: 10, includePace: true }
      );
      enrichedProps.push(preScored);
    }

    const games = [...gamesMap.values()].sort((a, b) =>
      String(a.tipISO || '9999').localeCompare(String(b.tipISO || '9999')) || a.label.localeCompare(b.label)
    );

    return {
      generatedAt: nowDate.toISOString(),
      fetchedAt: ext.fetchedAt,
      autoRefreshMinutes: Math.round(ttlMs / 60000),
      liveSource: ext.liveSource,
      games,
      props: enrichedProps,
      counts: {
        games: games.length,
        totalProps: enrichedProps.length,
        overProps: enrichedProps.filter(p => p.side === 'over').length,
        underProps: enrichedProps.filter(p => p.side === 'under').length,
        coinEligibleProps: enrichedProps.filter(p => p.coinEligible).length,
      },
    };
  }

  return { buildSlate, getExternalSlate };
}
