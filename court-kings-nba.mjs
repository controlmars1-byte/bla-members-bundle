// Server-only NBA Traditional adapter. No member-controlled upstream parameters.
import { regularSeason } from './site/court-kings/player-stats.mjs';

const ENDPOINT = 'https://stats.nba.com/stats/leaguedashplayerstats';
const FIELDS = ['GP', 'MIN', 'PTS', 'REB', 'AST', 'FG3M', 'STL', 'BLK'];
const REQUIRED = ['PLAYER_ID', 'PLAYER_NAME', 'TEAM_ABBREVIATION', ...FIELDS];
const TTL = 6 * 3600_000;
const BACKOFF = 30 * 60_000;

export function nbaTotalsUrl(season, last = 0) {
  const params = new URLSearchParams({
    LeagueID: '00', Season: season, SeasonType: 'Regular Season', PerMode: 'Totals',
    MeasureType: 'Base', LastNGames: String(last), Month: '0', OpponentTeamID: '0',
    PaceAdjust: 'N', Period: '0', PlusMinus: 'N', Rank: 'N', TeamID: '0',
  });
  for (const key of ['College', 'Conference', 'Country', 'DateFrom', 'DateTo', 'Division',
    'DraftPick', 'DraftYear', 'GameScope', 'GameSegment', 'Height', 'Location', 'Outcome',
    'PORound', 'PlayerExperience', 'PlayerPosition', 'SeasonSegment', 'ShotClockRange',
    'StarterBench', 'VsConference', 'VsDivision', 'Weight']) params.set(key, '');
  return ENDPOINT + '?' + params;
}

function numeric(value, field) {
  return Number.isFinite(value) && value >= 0 && (field === 'MIN' || Number.isInteger(value)) ? value : null;
}

export function parseNbaTotals(data, season, last = 0) {
  const params = data?.parameters;
  const expected = { Season: season, SeasonType: 'Regular Season', PerMode: 'Totals',
    MeasureType: 'Base', LeagueID: '00', LastNGames: String(last), TeamID: '0' };
  if (!params || Object.entries(expected).some(([key, val]) => String(params[key]) !== val)) {
    throw Error('Unexpected season, scope or unit');
  }
  const table = data.resultSets?.find(t => t.name === 'LeagueDashPlayerStats');
  if (!Array.isArray(table?.rowSet) || !table.rowSet.length ||
      !REQUIRED.every(key => table.headers?.includes(key))) throw Error('Missing NBA totals');
  const groups = new Map();
  for (const values of table.rowSet) {
    if (!Array.isArray(values) || values.length !== table.headers.length) throw Error('Truncated row');
    const row = Object.fromEntries(table.headers.map((key, i) => [key, values[i]]));
    const id = row.PLAYER_ID;
    const name = String(row.PLAYER_NAME || '').trim();
    const code = String(row.TEAM_ABBREVIATION || '').toUpperCase();
    const combined = row.TEAM_ID === 0 || /^(TOT|TOTAL|\d+TM)$/.test(code);
    const team = combined ? 'TOT' : code;
    if (!Number.isSafeInteger(id) || id <= 0 || !name || !/^[A-Z]{3}$/.test(team)) throw Error('Missing identity');
    const player = { id, name, team };
    for (const field of FIELDS) player[field] = numeric(row[field], field);
    if (!groups.has(id)) groups.set(id, new Map());
    const stints = groups.get(id);
    // NBA may label one all-team row with the current team and TEAM_COUNT > 1.
    const key = row.TEAM_COUNT > 1 ? 'TOT' : team;
    const prior = stints.get(key);
    if (prior && FIELDS.some(f => prior[f] !== player[f])) throw Error('Conflicting player totals');
    if (!prior || prior.team === 'TOT') stints.set(key, player);
  }
  const players = [];
  for (const stints of groups.values()) {
    const rows = [...stints.values()];
    // Do not infer a traded player's current club from row order.
    let player = stints.get('TOT') || rows[0];
    if (!stints.has('TOT') && rows.length > 1) {
      player = { ...player, team: 'TOT' };
      for (const f of FIELDS) {
        player[f] = rows.every(r => r[f] != null) ? rows.reduce((n, r) => n + r[f], 0) : null;
      }
    }
    if (player.GP > 0) players.push(player);
  }
  return players;
}

async function fetchTotals(fetchFn, season, last, now) {
  const res = await fetchFn(nbaTotalsUrl(season, last), {
    headers: { Accept: 'application/json', Referer: 'https://www.nba.com/' },
    redirect: 'error', signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    const value = res.headers?.get('retry-after');
    const until = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value);
    throw Object.assign(Error('NBA unavailable'), { retryAt: Number.isFinite(until) ? until : 0 });
  }
  const players = parseNbaTotals(await res.json(), season, last);
  if (!last && (players.length < 50 || new Set(players.map(p => p.team).filter(t => t !== 'TOT')).size < 30)) {
    throw Error('Incomplete league response');
  }
  return players;
}

// Share one request per season across members. Persist only same-season verified
// data and a retry deadline. The optional last-five window cannot replace totals.
export function createPlayerStats({ fetchFn = fetch, clock = Date.now } = {}) {
  const pending = new Map();
  const memory = new Map();
  async function read(kv, season, now) {
    const key = 'court-kings/nba-traditional/v1/' + season;
    let cache = memory.get(key);
    if (!cache) {
      const saved = await kv.get(key).catch(() => null);
      cache = saved?.source === ENDPOINT && saved.season === season ? saved : { source: ENDPOINT, season };
    }
    const valid = cache.players?.length && Number.isFinite(cache.updated) && cache.updated <= now;
    if (!valid || now - cache.updated >= TTL) {
      if (!(cache.retryAt > now)) {
        try {
          const players = await fetchTotals(fetchFn, season, 0, now);
          let recent = new Map();
          let retryAt = 0;
          try {
            const five = await fetchTotals(fetchFn, season, 5, now);
            recent = new Map(five.filter(p => p.GP === 5 && p.MIN != null).map(p => [p.id, p.MIN / 5]));
          } catch (err) {
            retryAt = err.retryAt || 0;
          }
          for (const p of players) p.last5 = p.GP >= 5 ? recent.get(p.id) ?? null : null;
          cache = { source: ENDPOINT, season, updated: now, players, retryAt };
        } catch (err) {
          cache = { ...cache, retryAt: Math.max(now + BACKOFF, err.retryAt || 0) };
        }
        memory.set(key, cache);
        await kv.set(key, cache).catch(() => {});
      }
    }
    if (!cache.players?.length || !Number.isFinite(cache.updated) || cache.updated > now) {
      return { season, status: 'unavailable', players: [], updated: null };
    }
    return { season, updated: cache.updated, players: cache.players,
      status: now - cache.updated >= TTL ? 'stale' : 'fresh' };
  }
  return kv => {
    const now = clock();
    const season = regularSeason(new Date(now));
    if (!pending.has(season)) pending.set(season, read(kv, season, now).finally(() => pending.delete(season)));
    return pending.get(season);
  };
}

export const getPlayerStats = createPlayerStats();
