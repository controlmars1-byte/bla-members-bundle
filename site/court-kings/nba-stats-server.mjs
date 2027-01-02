// Server-only NBA.com Traditional Player Statistics & Individual Game Logs adapter.
// Blocked from static browser serving by server.mjs; never imported in browser code.
import { computeRecentAppearances, regularSeason } from './player-stats.mjs';

export const NBA_TRADITIONAL_ENDPOINT = 'https://stats.nba.com/stats/leaguedashplayerstats';
export const NBA_GAMELOGS_ENDPOINT = 'https://stats.nba.com/stats/playergamelogs';
export const NBA_TRADITIONAL_PAGE_URL = season =>
  `https://www.nba.com/stats/players/traditional?Season=${encodeURIComponent(season)}&SeasonType=Regular+Season`;

// Observation time is an upper bound on completion. It is never a guessed game end.
const observedLogs = new WeakMap();
export const observedLeagueLogs = stats => observedLogs.get(stats?.players) || null;
function retainOfficialLogs(players, payload, observedMs) {
  const table = payload?.resultSets?.find(t => t.name === 'PlayerGameLogs');
  if (!table?.headers?.includes('PTS') || !Number.isFinite(observedMs)) return;
  const idx = Object.fromEntries(table.headers.map((k,i) => [k,i]));
  const byId = new Map(), bad = new Set();
  const observedAt = new Date(observedMs).toISOString();
  for (const row of table.rowSet) {
    const id = row[idx.PLAYER_ID], gameId = String(row[idx.GAME_ID] || '');
    const date = String(row[idx.GAME_DATE] || '').slice(0,10);
    const minutes = row[idx.MIN], stat = parseTotalNumeric(row[idx.PTS], 'PTS');
    if (minutes === 0 || minutes == null) continue;
    if (!byId.has(id)) byId.set(id, new Map());
    const games = byId.get(id);
    if (!gameId || games.has(gameId) || !Number.isFinite(Date.parse(date)) ||
        Date.parse(date) > observedMs || !['W','L'].includes(row[idx.WL]) ||
        !Number.isFinite(minutes) || minutes <= 0 || stat == null) {
      bad.add(id); continue;
    }
    games.set(gameId, {gameId,date,minutes,stat,completed:true,completedAt:observedAt});
  }
  const histories = new Map();
  for (const player of players) {
    const games = byId.get(player.id);
    if (!games || bad.has(player.id) || games.size !== player.GP) continue;
    const history = [...games.values()].sort((a,b) => b.date.localeCompare(a.date));
    if (new Set(history.map(g=>g.date)).size !== history.length ||
        history.reduce((sum,g)=>sum+g.stat,0) !== player.PTS) continue;
    histories.set(player.id, history.slice(0,10));
  }
  observedLogs.set(players, {observedAt, histories});
}

const CORE_INT_FIELDS = ['GP', 'PTS', 'REB', 'AST', 'FG3M', 'STL', 'BLK'];
const OPTIONAL_INT_FIELDS = ['FG3A'];
const ALL_TOTAL_FIELDS = ['MIN', ...CORE_INT_FIELDS, ...OPTIONAL_INT_FIELDS];
const REQUIRED_HEADERS = ['PLAYER_ID', 'PLAYER_NAME', 'TEAM_ABBREVIATION', 'MIN', ...CORE_INT_FIELDS];
const REQUIRED_LOG_HEADERS = ['SEASON_YEAR', 'PLAYER_ID', 'GAME_ID', 'GAME_DATE', 'WL', 'MIN', 'REB', 'AST'];

const SNAPSHOT_TTL_MS = 6 * 3600_000;
const FAILURE_BACKOFF_MS = 30 * 60_000;
const UPSTREAM_TIMEOUT_MS = 5000;

export function nbaTotalsUrl(season, last = 0) {
  const params = new URLSearchParams({
    LeagueID: '00',
    Season: season,
    SeasonType: 'Regular Season',
    PerMode: 'Totals',
    MeasureType: 'Base',
    LastNGames: String(last),
    Month: '0',
    OpponentTeamID: '0',
    PaceAdjust: 'N',
    Period: '0',
    PlusMinus: 'N',
    Rank: 'N',
    TeamID: '0',
  });
  for (const key of [
    'College', 'Conference', 'Country', 'DateFrom', 'DateTo', 'Division',
    'DraftPick', 'DraftYear', 'GameScope', 'GameSegment', 'Height', 'Location', 'Outcome',
    'PORound', 'PlayerExperience', 'PlayerPosition', 'SeasonSegment', 'ShotClockRange',
    'StarterBench', 'VsConference', 'VsDivision', 'Weight',
  ]) {
    params.set(key, '');
  }
  return `${NBA_TRADITIONAL_ENDPOINT}?${params}`;
}

export function nbaGameLogsUrl(season) {
  const params = new URLSearchParams({
    DateFrom: '',
    DateTo: '',
    GameSegment: '',
    LastNGames: '0',
    LeagueID: '00',
    Location: '',
    MeasureType: 'Base',
    Month: '0',
    OpponentTeamID: '0',
    Outcome: '',
    PORound: '0',
    PerMode: 'Totals',
    Period: '0',
    PlayerID: '',
    Season: season,
    SeasonSegment: '',
    SeasonType: 'Regular Season',
    ShotClockRange: '',
    TeamID: '',
    VsConference: '',
    VsDivision: '',
  });
  return `${NBA_GAMELOGS_ENDPOINT}?${params}`;
}

function parseTotalNumeric(value, field) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
  if (field === 'MIN') return value;
  return Number.isInteger(value) ? value : null;
}

export function parseNbaTotals(data, season, last = 0) {
  const params = data?.parameters;
  const expected = {
    Season: season,
    SeasonType: 'Regular Season',
    PerMode: 'Totals',
    MeasureType: 'Base',
    LeagueID: '00',
    LastNGames: String(last),
    TeamID: '0',
  };
  if (!params || Object.entries(expected).some(([key, val]) => String(params[key]) !== val)) {
    throw new Error('Unexpected season, scope or unit');
  }
  const table = data.resultSets?.find(t => t.name === 'LeagueDashPlayerStats');
  if (
    !Array.isArray(table?.rowSet) ||
    !table.rowSet.length ||
    !REQUIRED_HEADERS.every(key => table.headers?.includes(key))
  ) {
    throw new Error('Missing NBA totals');
  }

  const hasFg3a = table.headers.includes('FG3A');
  const hasFg3Pct = table.headers.includes('FG3_PCT');
  const groups = new Map();

  for (const values of table.rowSet) {
    if (!Array.isArray(values) || values.length !== table.headers.length) {
      throw new Error('Truncated row');
    }
    const row = Object.fromEntries(table.headers.map((key, idx) => [key, values[idx]]));
    const id = row.PLAYER_ID;
    const name = String(row.PLAYER_NAME || '').trim();
    const code = String(row.TEAM_ABBREVIATION || '').trim().toUpperCase();
    const isCombinedLabel = row.TEAM_ID === 0 || /^(TOT|TOTAL|\d+TM)$/.test(code);
    const team = isCombinedLabel ? 'TOT' : code;
    if (!Number.isSafeInteger(id) || id <= 0 || !name || !/^[A-Z]{3}$/.test(team)) {
      throw new Error('Missing identity');
    }

    const player = { id, name, team, traded: Boolean(isCombinedLabel || row.TEAM_COUNT > 1) };
    player.MIN = parseTotalNumeric(row.MIN, 'MIN');
    for (const field of CORE_INT_FIELDS) {
      player[field] = parseTotalNumeric(row[field], field);
    }
    player.FG3A = hasFg3a ? parseTotalNumeric(row[fieldNameFg3a()], 'FG3A') : null;
    player.FG3_PCT =
      hasFg3Pct && typeof row.FG3_PCT === 'number' && Number.isFinite(row.FG3_PCT) && row.FG3_PCT >= 0 && row.FG3_PCT <= 1
        ? row.FG3_PCT
        : null;

    if (!groups.has(id)) groups.set(id, new Map());
    const stints = groups.get(id);
    const stintKey = row.TEAM_COUNT > 1 ? 'TOT' : team;
    const prior = stints.get(stintKey);
    if (
      prior &&
      ALL_TOTAL_FIELDS.some(f => {
        if (f === 'FG3A' && !hasFg3a) return false;
        return prior[f] !== player[f];
      })
    ) {
      throw new Error('Conflicting player totals');
    }
    if (!prior || prior.team === 'TOT') {
      stints.set(stintKey, player);
    }
  }

  const players = [];
  for (const stints of groups.values()) {
    const rows = [...stints.values()];
    let player = stints.get('TOT') || rows[0];
    if (!stints.has('TOT') && rows.length > 1) {
      player = { ...player, team: 'TOT', traded: true };
      for (const f of ALL_TOTAL_FIELDS) {
        player[f] = rows.every(r => r[f] != null) ? rows.reduce((sum, r) => sum + r[f], 0) : null;
      }
      player.FG3_PCT =
        player.FG3A != null && player.FG3A > 0 && player.FG3M != null
          ? player.FG3M / player.FG3A
          : null;
    }
    if (player.GP > 0) players.push(player);
  }
  return players;
}

function fieldNameFg3a() {
  return 'FG3A';
}

/**
 * Parses official NBA.com PlayerGameLogs to compute each player's actual individual
 * recent appearances (5 most recent verified appearances for Last 5 MPG, and 10 most
 * recent verified appearances for Last 10 RA/G), excluding DNPs and missed team games.
 */
export function parseNbaGameLogs(data, season) {
  const params = data?.parameters;
  const paramSeason = params?.SeasonYear ?? params?.Season;
  if (
    !params ||
    String(paramSeason) !== season ||
    String(params.SeasonType) !== 'Regular Season' ||
    String(params.LeagueID) !== '00' ||
    String(params.PerMode) !== 'Totals'
  ) {
    throw new Error('Unexpected game logs season, scope or unit');
  }

  const table = data.resultSets?.find(t => t.name === 'PlayerGameLogs');
  if (
    !Array.isArray(table?.rowSet) ||
    !table.rowSet.length ||
    !REQUIRED_LOG_HEADERS.every(key => table.headers?.includes(key))
  ) {
    throw new Error('Missing NBA player game logs');
  }

  const idx = Object.fromEntries(table.headers.map((k, i) => [k, i]));
  const byPlayer = new Map();

  for (const values of table.rowSet) {
    if (!Array.isArray(values) || values.length !== table.headers.length) {
      throw new Error('Truncated game log row');
    }
    const rowSeason = String(values[idx.SEASON_YEAR] || '');
    if (rowSeason !== season) throw new Error('Mismatched game log season row');
    const playerId = values[idx.PLAYER_ID];
    const gameId = String(values[idx.GAME_ID] || '').trim();
    const gameDate = String(values[idx.GAME_DATE] || '').trim();
    const wl = values[idx.WL];
    const min = values[idx.MIN];
    if (!Number.isSafeInteger(playerId) || playerId <= 0 || !gameId || !gameDate) continue;
    // Exclude any DNP / missed / invalid minutes entry
    if (typeof min !== 'number' || !Number.isFinite(min) || min < 0) continue;
    if (min === 0 && wl !== 'W' && wl !== 'L') continue;

    let mapForPlayer = byPlayer.get(playerId);
    if (!mapForPlayer) {
      mapForPlayer = new Map();
      byPlayer.set(playerId, mapForPlayer);
    }
    if (!mapForPlayer.has(gameId)) {
      mapForPlayer.set(gameId, {
        gameId,
        gameDate,
        WL: wl,
        MIN: min,
        REB: parseTotalNumeric(values[idx.REB], 'REB'),
        AST: parseTotalNumeric(values[idx.AST], 'AST'),
      });
    }
  }

  const summaries = new Map();
  for (const [playerId, gameMap] of byPlayer) {
    const ordered = [...gameMap.values()].sort(
      (a, b) => b.gameDate.localeCompare(a.gameDate) || b.gameId.localeCompare(a.gameId)
    );
    summaries.set(playerId, computeRecentAppearances(ordered));
  }
  return summaries;
}

async function fetchNbaJson(fetchFn, url, now) {
  const res = await fetchFn(url, {
    headers: { Accept: 'application/json', Referer: 'https://www.nba.com/' },
    redirect: 'error',
    signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
  });
  if (!res.ok) {
    const retryHeader = res.headers?.get?.('retry-after') || '';
    const until = /^\d+$/.test(retryHeader)
      ? now + Number(retryHeader) * 1000
      : Date.parse(retryHeader);
    throw Object.assign(new Error(`NBA upstream HTTP ${res.status}`), {
      status: res.status,
      retryAt: Number.isFinite(until) ? until : 0,
    });
  }
  return res.json();
}

async function fetchVerifiedTotals(fetchFn, season, last, now) {
  const json = await fetchNbaJson(fetchFn, nbaTotalsUrl(season, last), now);
  const players = parseNbaTotals(json, season, last);
  if (!last) {
    const clubCount = new Set(players.map(p => p.team).filter(t => t !== 'TOT')).size;
    if (players.length < 50 || clubCount < 30) {
      throw new Error('Incomplete league response');
    }
  }
  return players;
}

/**
 * Shared server service: coalesces concurrent requests per season, caches verified
 * snapshots for 6 hours in memory + approved kv storage, respects HTTP 429 Retry-After,
 * backs off 30 minutes on failure, and computes actual individual L5 MPG & L10 RA/G
 * from official NBA.com PlayerGameLogs (falling back to LastNGames=5 only for full GP===5
 * rows if game logs time out, so missed team games are NEVER counted as 0 or partial L5).
 */
export function createPlayerStatsService({ fetchFn = fetch, clock = Date.now } = {}) {
  const pending = new Map();
  const memory = new Map();

  async function read(kv, season, now) {
    const key = `court-kings/nba-traditional/v3/${season}`;
    let cache = memory.get(key);
    if (!cache && kv?.get) {
      const saved = await kv.get(key).catch(() => null);
      cache =
        saved?.source === NBA_TRADITIONAL_ENDPOINT && saved.season === season
          ? saved
          : { source: NBA_TRADITIONAL_ENDPOINT, season };
    }
    if (!cache) cache = { source: NBA_TRADITIONAL_ENDPOINT, season };

    const hasValidPlayers =
      Array.isArray(cache.players) &&
      cache.players.length > 0 &&
      Number.isFinite(cache.updated) &&
      cache.updated <= now;

    if (!hasValidPlayers || now - cache.updated >= SNAPSHOT_TTL_MS) {
      if (!(cache.retryAt > now)) {
        try {
          const players = await fetchVerifiedTotals(fetchFn, season, 0, now);
          let logSummaries = null;
          let fallback5 = null;
          let retryAt = 0;

          try {
            const logsJson = await fetchNbaJson(fetchFn, nbaGameLogsUrl(season), now);
            logSummaries = parseNbaGameLogs(logsJson, season);
            if (process.env.CK_QUEEN_V2_ENABLED === '1') {
              try { retainOfficialLogs(players, logsJson, clock()); } catch { /* fail closed without changing totals */ }
            }
          } catch (err) {
            retryAt = Math.max(retryAt, err?.retryAt || 0);
            // Secondary verification: LastNGames=5 is ONLY safe when a player appeared in all 5 of 5 games
            try {
              const five = await fetchVerifiedTotals(fetchFn, season, 5, now);
              fallback5 = new Map(
                five.filter(p5 => p5.GP === 5 && p5.MIN != null).map(p5 => [p5.id, p5.MIN / 5])
              );
            } catch (err2) {
              retryAt = Math.max(retryAt, err2?.retryAt || 0);
            }
          }

          for (const p of players) {
            const rec = logSummaries?.get(p.id) || null;
            if (rec && rec.last5Mpg !== null && p.GP >= rec.last5Games) {
              p.last5Mpg = rec.last5Mpg;
              p.last5Games = rec.last5Games;
              p.last5Complete = rec.last5Complete;
              p.last5 = rec.last5Complete ? rec.last5Mpg : null;
            } else if (!logSummaries && fallback5?.has(p.id) && p.GP >= 5) {
              const mpg5 = fallback5.get(p.id);
              p.last5Mpg = mpg5;
              p.last5Games = 5;
              p.last5Complete = true;
              p.last5 = mpg5;
            } else {
              p.last5Mpg = null;
              p.last5Games = 0;
              p.last5Complete = false;
              p.last5 = null;
            }

            if (rec && rec.last10Games === 10 && rec.last10Ra !== null && p.GP >= 10) {
              p.last10Ra = rec.last10Ra;
              p.last10Games = 10;
            } else {
              p.last10Ra = null;
              p.last10Games = 0;
            }
          }

          cache = {
            source: NBA_TRADITIONAL_ENDPOINT,
            logsSource: logSummaries ? NBA_GAMELOGS_ENDPOINT : null,
            pageUrl: NBA_TRADITIONAL_PAGE_URL(season),
            season,
            seasonType: 'Regular Season',
            updated: now,
            players,
            retryAt,
          };
        } catch (err) {
          cache = {
            ...cache,
            lastError: err?.message || 'NBA upstream unavailable',
            retryAt: Math.max(now + FAILURE_BACKOFF_MS, err?.retryAt || 0),
          };
        }
        memory.set(key, cache);
        if (kv?.set) await kv.set(key, cache).catch(() => {});
      }
    }

    if (!Array.isArray(cache.players) || !cache.players.length || !Number.isFinite(cache.updated) || cache.updated > now) {
      return {
        season,
        seasonType: 'Regular Season',
        source: 'NBA.com Traditional',
        pageUrl: NBA_TRADITIONAL_PAGE_URL(season),
        status: 'unavailable',
        updated: null,
        players: [],
      };
    }

    return {
      season,
      seasonType: 'Regular Season',
      source: 'NBA.com Traditional',
      logsVerified: Boolean(cache.logsSource),
      pageUrl: cache.pageUrl || NBA_TRADITIONAL_PAGE_URL(season),
      status: now - cache.updated >= SNAPSHOT_TTL_MS ? 'stale' : 'fresh',
      updated: cache.updated,
      players: cache.players,
    };
  }

  return function getStats(kv) {
    const now = clock();
    const season = regularSeason(new Date(now));
    if (!pending.has(season)) {
      pending.set(
        season,
        read(kv, season, now).finally(() => pending.delete(season))
      );
    }
    return pending.get(season);
  };
}

export const getPlayerStats = createPlayerStatsService();
