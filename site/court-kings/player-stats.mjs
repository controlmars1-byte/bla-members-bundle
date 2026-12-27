// Pure NBA Traditional season leaderboard, playing-time, role-change, 3PA volume,
// Under Signals, Tough Matchup, and L10 RA research filter calculations.
// Zero I/O. Never modifies Court Kings 0–100 matchup scores or Kelly staking math.

export const LEADERBOARD_MARKETS = Object.freeze([
  { code: 'PTS', ckMarket: 'pts', label: 'Points', fields: ['PTS'] },
  { code: 'REB', ckMarket: 'reb', label: 'Rebounds', fields: ['REB'] },
  { code: 'AST', ckMarket: 'ast', label: 'Assists', fields: ['AST'] },
  { code: '3PM', ckMarket: 'fg3m', label: '3-Pointers Made', fields: ['FG3M'] },
  { code: 'PRA', ckMarket: 'pra', label: 'Pts + Reb + Ast', fields: ['PTS', 'REB', 'AST'] },
  { code: 'PR', ckMarket: 'pr', label: 'Pts + Reb', fields: ['PTS', 'REB'] },
  { code: 'PA', ckMarket: 'pa', label: 'Pts + Ast', fields: ['PTS', 'AST'] },
  { code: 'RA', ckMarket: 'ra', label: 'Reb + Ast', fields: ['REB', 'AST'] },
  { code: 'STL', ckMarket: 'stl', label: 'Steals', fields: ['STL'] },
  { code: 'BLK', ckMarket: 'blk', label: 'Blocks', fields: ['BLK'] },
]);

export const LEADERBOARD_BY_CODE = new Map(LEADERBOARD_MARKETS.map(m => [m.code, m]));
export const LEADERBOARD_BY_CK_MARKET = new Map(LEADERBOARD_MARKETS.map(m => [m.ckMarket, m]));

const MELBOURNE_DATE_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Australia/Melbourne',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const MELBOURNE_DATETIME_FMT = new Intl.DateTimeFormat('en-AU', {
  timeZone: 'Australia/Melbourne',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
});

export function melbourneDay(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  return MELBOURNE_DATE_FMT.format(d);
}

export function labelYear(date = new Date()) {
  return melbourneDay(date).slice(0, 4);
}

/**
 * Active NBA regular season identifier (e.g. '2026-27'), kept strictly separate
 * from the Australia/Melbourne calendar display year.
 */
export function regularSeason(date = new Date()) {
  const [year, month] = melbourneDay(date).split('-').map(Number);
  const start = month >= 10 ? year : year - 1;
  return `${start}-${String(start + 1).slice(-2)}`;
}

export function formatSeasonDisplay(season) {
  return String(season || '').replace('-', '–');
}

/**
 * The one season-rank list behind the side-panel presets and the Rebound, Steal and Block Signals
 * (owner-confirmed order, labels and cutoffs, 25 Dec 2026).
 * LOCKED: these cutoffs change only when the owner/admin says "unlock" in so many words. tests/rank-table-locked.test.mjs fails on any other change. Ranked per game in the exact stat; combos rank the combined number.
 * `also`: must be inside that second list too. Each list is ranked on its own first, then compared; nobody is moved up to fill a gap.
 */
export const SEASON_RANK_PRESETS = Object.freeze([
  { code: 'PRA', top: 50, label: 'Top 50 Points, Rebounds & Assists' },
  { code: 'PR', top: 50, label: 'Top 50 Points & Rebounds' },
  { code: 'PTS', top: 50, label: 'Top 50 Point Scorers' },
  { code: 'PA', top: 50, label: 'Top 50 Points & Assists' },
  { code: 'RA', top: 30, label: 'Top 30 Assists & Rebounds' },
  { code: 'REB', top: 30, label: 'Top 30 Rebounders' },
  { code: 'AST', top: 20, label: 'Top 20 Assists' },
  { code: '3PM', top: 20, label: 'Top 20 Three-Pointers Made' },
  { code: 'STL', top: 10, label: 'Top 10 Steals' },
  { code: 'BLK', top: 15, also: 'REB', label: 'Top 15 Blocks' },
]);

export function seasonRankLabel(code) {
  return SEASON_RANK_PRESETS.find(p => p.code === code)?.label || code;
}

export function formatMelbourneUpdated(ts) {
  if (typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) return 'Unavailable';
  return MELBOURNE_DATETIME_FMT.format(new Date(ts));
}

const TEAM_ALIASES = Object.freeze({
  GS: 'GSW',
  NO: 'NOP',
  NY: 'NYK',
  SA: 'SAS',
  UTAH: 'UTA',
  WSH: 'WAS',
  PHO: 'PHX',
  BRK: 'BKN',
  CHO: 'CHA',
});

export function normalizeNbaTeam(team) {
  const raw = String(team || '').trim().toUpperCase();
  return TEAM_ALIASES[raw] || raw;
}

export function normalizePlayerName(name) {
  return String(name || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function stripGenerationSuffix(name) {
  return String(name || '').replace(/(?:[,\s.]+)(jr\.?|sr\.?|ii|iii|iv)\s*$/i, '').trim();
}

const CANONICAL_GIVEN_NAMES = Object.freeze({
  herb: 'herbert',
  nic: 'nicolas',
  cam: 'cameron',
  alex: 'alexandre',
  bub: 'carlton',
  ron: 'ronald',
});

function canonicalGivenNameKey(name) {
  const stripped = stripGenerationSuffix(name);
  const parts = stripped
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
  if (parts.length < 2) return '';
  const mappedFirst = CANONICAL_GIVEN_NAMES[parts[0]] || parts[0];
  return [mappedFirst, ...parts.slice(1)].join('');
}

export function normalizePositionBucket(pos) {
  const p = String(pos || '').trim().toUpperCase();
  if (p === 'PG' || p === 'SG' || p === 'G') return 'G';
  if (p === 'SF' || p === 'PF' || p === 'F') return 'F';
  if (p === 'C') return 'C';
  return null;
}

/**
 * Formats MPG for display without misrepresenting unrounded eligibility cutoffs
 * (27.0, 28.0, 30.0). For example, 27.96 displays as "27.96" and 27.999 as "27.999"
 * rather than rounding up to "28.0" inside an Under-28 filter.
 */
export function formatMpgDisplay(rawMpg) {
  if (typeof rawMpg !== 'number' || !Number.isFinite(rawMpg)) return '—';
  const r1 = Math.round(rawMpg * 10) / 10;
  for (const cutoff of [27, 28, 30]) {
    if (rawMpg < cutoff && r1 >= cutoff) {
      const r2 = Math.round(rawMpg * 100) / 100;
      if (r2 < cutoff) return r2.toFixed(2);
      const r3 = Math.round(rawMpg * 1000) / 1000;
      if (r3 < cutoff) return r3.toFixed(3);
      return (Math.floor(rawMpg * 1000) / 1000).toFixed(3);
    }
  }
  return r1.toFixed(1);
}

/**
 * Computes Last 5 MPG and Last 10 RA/G from a chronological (most-recent-first) list
 * of individual player game entries, excluding DNPs and missed games and looking back
 * across earlier appearances to collect 5 (for L5 MPG) and 10 (for L10 RA/G) verified appearances.
 *
 * Accepts numbers (e.g. [24, 'DNP', 28, 30, 'DNP', 26, 32]) or log objects
 * ({ minutes/MIN, reb/REB, ast/AST, dnp, wl/WL }).
 */
export function computeRecentAppearances(entries = []) {
  const verified = [];
  for (const item of Array.isArray(entries) ? entries : []) {
    if (typeof item === 'number') {
      if (Number.isFinite(item) && item > 0) {
        verified.push({ min: item, reb: null, ast: null });
      }
      continue;
    }
    if (!item || typeof item !== 'object') continue;
    if (item.dnp === true || item.didNotPlay === true || item.missed === true) continue;
    const rawStatus = String(item.status || item.comment || '').toUpperCase();
    if (rawStatus.includes('DNP') || rawStatus.includes('DID NOT PLAY') || rawStatus.includes('INACTIVE')) continue;
    const min = item.MIN !== undefined ? item.MIN : item.minutes;
    if (typeof min !== 'number' || !Number.isFinite(min) || min < 0) continue;
    const hasOfficialResult = item.WL === 'W' || item.WL === 'L' || item.wl === 'W' || item.wl === 'L';
    if (min === 0 && !hasOfficialResult) continue;
    const reb = item.REB !== undefined ? item.REB : item.reb;
    const ast = item.AST !== undefined ? item.AST : item.ast;
    verified.push({
      min,
      reb: typeof reb === 'number' && Number.isFinite(reb) && reb >= 0 ? reb : null,
      ast: typeof ast === 'number' && Number.isFinite(ast) && ast >= 0 ? ast : null,
    });
  }

  const recent5Slice = verified.slice(0, 5);
  const recent5Count = recent5Slice.length;
  let last5Mpg = null;
  let last5Complete = false;
  let last5Partial = false;
  if (recent5Count === 5) {
    last5Mpg = recent5Slice.reduce((sum, g) => sum + g.min, 0) / 5;
    last5Complete = true;
  } else if (recent5Count === 3 || recent5Count === 4) {
    last5Mpg = recent5Slice.reduce((sum, g) => sum + g.min, 0) / recent5Count;
    last5Partial = true;
  }

  const recent10Slice = verified.slice(0, 10);
  let last10Ra = null;
  let last10Games = 0;
  if (recent10Slice.length === 10 && recent10Slice.every(g => g.reb !== null && g.ast !== null)) {
    last10Ra = recent10Slice.reduce((sum, g) => sum + g.reb + g.ast, 0) / 10;
    last10Games = 10;
  }

  return {
    appearancesCount: verified.length,
    last5Mpg,
    last5Games: recent5Count >= 3 ? recent5Count : 0,
    rawRecentCount: recent5Count,
    last5Complete,
    last5Partial,
    last10Ra,
    last10Games,
  };
}

/**
 * Builds a fail-closed matcher linking slate props to verified NBA.com season records.
 * Never equates ESPN/BALLDONTLIE IDs with NBA.com PLAYER_ID.
 */
export function createPlayerMatcher(players = []) {
  const list = Array.isArray(players) ? players : [];
  const byNbaId = new Map();
  const byExactName = new Map();
  const byTeamAndExactName = new Map();
  const byStrippedName = new Map();
  const byAliasName = new Map();

  const putUnique = (map, key, player) => {
    if (!key) return;
    map.set(key, map.has(key) ? null : player);
  };

  for (const p of list) {
    if (!p || !Number.isSafeInteger(p.id)) continue;
    byNbaId.set(p.id, p);
    const exact = normalizePlayerName(p.name);
    putUnique(byExactName, exact, p);
    if (p.team && p.team !== 'TOT') {
      putUnique(byTeamAndExactName, `${p.team}|${exact}`, p);
    }
    const stripped = normalizePlayerName(stripGenerationSuffix(p.name));
    putUnique(byStrippedName, stripped, p);
    const aliasKey = canonicalGivenNameKey(p.name);
    putUnique(byAliasName, aliasKey, p);
  }

  return function matchProp(prop) {
    if (!prop || typeof prop !== 'object') return null;
    const propTeam = normalizeNbaTeam(prop.team);

    if (prop.nbaPlayerId != null && prop.nbaPlayerId !== '') {
      const hit = byNbaId.get(Number(prop.nbaPlayerId)) || null;
      if (!hit || !propTeam) return null;
      if (hit.team !== 'TOT' && hit.team !== propTeam) return null;
      return hit;
    }

    if (!propTeam) return null;
    const exactKey = normalizePlayerName(prop.player);
    if (!exactKey) return null;

    let hit = byExactName.get(exactKey);
    if (hit) {
      if (hit.team !== 'TOT' && hit.team !== propTeam) return null;
      return hit;
    }

    if (byExactName.has(exactKey) && !list.some(p => p.team === 'TOT' && normalizePlayerName(p.name) === exactKey)) {
      const teamHit = byTeamAndExactName.get(`${propTeam}|${exactKey}`);
      if (teamHit) return teamHit;
      return null;
    }

    const strippedKey = normalizePlayerName(stripGenerationSuffix(prop.player));
    if (strippedKey) {
      const sHit = byStrippedName.get(strippedKey);
      if (sHit && sHit.team !== 'TOT' && sHit.team === propTeam) {
        return sHit;
      }
    }

    const aliasKey = canonicalGivenNameKey(prop.player);
    if (aliasKey) {
      const aHit = byAliasName.get(aliasKey);
      if (aHit && aHit.team !== 'TOT' && aHit.team === propTeam) {
        return aHit;
      }
    }

    return null;
  };
}

export function playerMarketTotal(player, marketCode) {
  const meta = LEADERBOARD_BY_CODE.get(marketCode) || LEADERBOARD_BY_CK_MARKET.get(marketCode);
  if (!meta || !player || !(player.GP > 0)) return null;
  for (const f of meta.fields) {
    if (typeof player[f] !== 'number' || !Number.isFinite(player[f])) return null;
  }
  return meta.fields.reduce((sum, f) => sum + player[f], 0);
}

/**
 * Ranks league-wide Top 50 by season TOTALS (highest first).
 * Combo totals are summed before ranking. Equal totals share competition rank (1, 2, 2, 4).
 * Deterministic tiebreak at the 50-player cutoff: ascending official NBA PLAYER_ID.
 */
export function computeSeasonLeaders(players = [], marketCode) {
  const meta = LEADERBOARD_BY_CODE.get(marketCode);
  if (!meta) return [];
  const eligible = [];
  for (const p of Array.isArray(players) ? players : []) {
    const total = playerMarketTotal(p, meta.code);
    if (total === null) continue;
    eligible.push({
      ...p,
      marketCode: meta.code,
      ckMarket: meta.ckMarket,
      total,
      average: total / p.GP,
      mpg: typeof p.MIN === 'number' && Number.isFinite(p.MIN) ? p.MIN / p.GP : null,
    });
  }
  eligible.sort((a, b) => b.total - a.total || a.id - b.id);
  const top50 = eligible.slice(0, 50);
  top50.forEach((row, idx) => {
    row.rank = idx > 0 && row.total === top50[idx - 1].total ? top50[idx - 1].rank : idx + 1;
  });
  return top50;
}

/** Per-game leaders for one preset, highest first. Players missing any part of the stat are left out, never guessed. */
export function computePerGameLeaders(players = [], marketCode) {
  const preset = SEASON_RANK_PRESETS.find(p => p.code === marketCode);
  if (!preset) return [];
  const meta = LEADERBOARD_BY_CODE.get(preset.code);
  const rows = [];
  for (const p of Array.isArray(players) ? players : []) {
    const total = Number.isSafeInteger(p?.id) && p.id > 0 ? playerMarketTotal(p, meta.code) : null;
    if (total === null || total < 0) continue;
    rows.push({ ...p, marketCode: meta.code, ckMarket: meta.ckMarket, total, average: total / p.GP,
      mpg: typeof p.MIN === 'number' && Number.isFinite(p.MIN) ? p.MIN / p.GP : null });
  }
  // Cross-multiplied so equal averages compare as exactly equal. NBA id breaks a tie at the cutoff.
  rows.sort((a, b) => b.total * a.GP - a.total * b.GP || a.id - b.id);
  const top = rows.slice(0, preset.top);
  top.forEach((row, i) => { row.rank = i > 0 && row.total * top[i - 1].GP === top[i - 1].total * row.GP ? top[i - 1].rank : i + 1; });
  if (!preset.also) return top;
  const other = new Set(computePerGameLeaders(players, preset.also).map(p => p.id));
  return top.filter(p => other.has(p.id));
}

/**
 * Top N league scorers by season points PER GAME (PTS / GP). Players need `minGp` games (NBA.com per-game leaders list uses a games minimum; 20 matches it today) so a
 * one-game outlier cannot top the list. Returns a Set of NBA player ids.
 */
export function topPerGameScorerIds(players = [], n = 30, minGp = 20) {
  const eligible = [];
  for (const p of Array.isArray(players) ? players : []) {
    if (!(p?.GP >= minGp) || typeof p.PTS !== 'number' || !Number.isFinite(p.PTS)) continue;
    eligible.push({ id: p.id, ppg: p.PTS / p.GP });
  }
  eligible.sort((a, b) => b.ppg - a.ppg || a.id - b.id);
  return new Set(eligible.slice(0, n).map(r => r.id));
}

/**
 * Full league player production ranks (#1 = highest season total, higher ranks = lower production).
 */
export function computeFullProductionRanks(players = [], marketCode) {
  const meta = LEADERBOARD_BY_CODE.get(marketCode) || LEADERBOARD_BY_CK_MARKET.get(marketCode);
  if (!meta) return new Map();
  const eligible = [];
  for (const p of Array.isArray(players) ? players : []) {
    const total = playerMarketTotal(p, meta.code);
    if (total === null) continue;
    eligible.push({ id: p.id, total });
  }
  eligible.sort((a, b) => b.total - a.total || a.id - b.id);
  const out = new Map();
  let prevRank = 1;
  eligible.forEach((row, idx) => {
    const rank = idx > 0 && row.total === eligible[idx - 1].total ? prevRank : idx + 1;
    prevRank = rank;
    out.set(row.id, { rank, totalPlayers: eligible.length, total: row.total });
  });
  return out;
}

/**
 * Computes position-adjusted Per-36 bottom-25% low-production eligibility (GP >= 15, MIN >= 300).
 * Separate from matchup scoring and disabled by default.
 */
export function buildLowPer36Lookup(players = [], marketCode, positionByPlayerId = new Map()) {
  const meta = LEADERBOARD_BY_CODE.get(marketCode) || LEADERBOARD_BY_CK_MARKET.get(marketCode);
  if (!meta) return new Map();
  const buckets = { G: [], F: [], C: [] };
  for (const p of Array.isArray(players) ? players : []) {
    if (!p || !(p.GP >= 15) || typeof p.MIN !== 'number' || !(p.MIN >= 300)) continue;
    const total = playerMarketTotal(p, meta.code);
    if (total === null) continue;
    const pos = normalizePositionBucket(positionByPlayerId.get(p.id) || p.position);
    if (!pos || !buckets[pos]) continue;
    buckets[pos].push({ id: p.id, per36: (total / p.MIN) * 36, pos });
  }
  const lookup = new Map();
  for (const [pos, cohort] of Object.entries(buckets)) {
    if (cohort.length < 4) continue;
    cohort.sort((a, b) => a.per36 - b.per36 || a.id - b.id);
    const cutoffCount = Math.max(1, Math.floor(cohort.length * 0.25));
    const cutoffValue = cohort[cutoffCount - 1].per36;
    cohort.forEach((entry, idx) => {
      lookup.set(entry.id, {
        pos,
        per36: entry.per36,
        cohortSize: cohort.length,
        percentileAsc: ((idx + 1) / cohort.length) * 100,
        isBottom25: entry.per36 <= cutoffValue,
      });
    });
  }
  return lookup;
}

/**
 * Evaluates Last 5 MPG vs Season MPG role shift and warning level from verified individual appearances.
 * 5 verified appearances = Full Last 5 MPG; 3–4 verified appearances = Partial sample; < 3 = Unavailable.
 */
export function evaluatePlayerRole(player) {
  if (!player || !(player.GP > 0) || typeof player.MIN !== 'number' || !Number.isFinite(player.MIN)) {
    return {
      seasonMpg: null,
      recentMpg: null,
      recentGames: 0,
      isFullLast5: false,
      isPartialRecent: false,
      deltaMpg: null,
      warning: null,
      warningLabel: '',
      roleRising: false,
      roleFalling: false,
      stableMinutes: false,
      last5AtLeast28: false,
    };
  }
  const seasonMpg = player.MIN / player.GP;
  const recentGames = Number.isInteger(player.last5Games)
    ? player.last5Games
    : typeof player.last5 === 'number'
      ? 5
      : 0;
  const rawRecent =
    typeof player.last5Mpg === 'number'
      ? player.last5Mpg
      : typeof player.last5 === 'number'
        ? player.last5
        : null;

  if (rawRecent === null || !Number.isFinite(rawRecent) || recentGames < 3 || player.GP < recentGames) {
    return {
      seasonMpg,
      recentMpg: null,
      recentGames: 0,
      isFullLast5: false,
      isPartialRecent: false,
      deltaMpg: null,
      warning: null,
      warningLabel: '',
      roleRising: false,
      roleFalling: false,
      stableMinutes: false,
      last5AtLeast28: false,
    };
  }

  const isFullLast5 = recentGames === 5 && player.GP >= 5;
  const isPartialRecent = !isFullLast5 && (recentGames === 3 || recentGames === 4);
  const deltaMpg = rawRecent - seasonMpg;

  const roleRising = isFullLast5 && (deltaMpg >= 3.0 || (rawRecent >= 28.0 && seasonMpg < 28.0));
  const minutesIncreasing = isFullLast5 && !roleRising && deltaMpg >= 2.0 && deltaMpg < 3.0;
  const roleFalling = isFullLast5 && deltaMpg <= -3.0;
  const stableMinutes = isFullLast5 && deltaMpg > -3.0 && deltaMpg < 3.0;
  const last5AtLeast28 = isFullLast5 && rawRecent >= 28.0;

  let warning = null;
  let warningLabel = '';
  if (roleRising) {
    warning = 'rising';
    warningLabel = 'ROLE RISING';
  } else if (minutesIncreasing) {
    warning = 'increasing';
    warningLabel = 'Minutes increasing';
  } else if (roleFalling) {
    warning = 'falling';
    warningLabel = 'Role Falling';
  }

  return {
    seasonMpg,
    recentMpg: rawRecent,
    recentGames,
    isFullLast5,
    isPartialRecent,
    deltaMpg,
    warning,
    warningLabel,
    roleRising,
    roleFalling,
    stableMinutes,
    last5AtLeast28,
  };
}

export function evaluatePlayer3pa(player) {
  if (!player || !(player.GP > 0) || typeof player.FG3A !== 'number' || !Number.isFinite(player.FG3A)) {
    return { available: false, fg3aPerGame: null, fg3mPerGame: null, fg3Pct: null, gp: player?.GP ?? 0 };
  }
  const fg3aPerGame = player.FG3A / player.GP;
  const fg3mPerGame = typeof player.FG3M === 'number' && Number.isFinite(player.FG3M) ? player.FG3M / player.GP : null;
  let fg3Pct = null;
  if (player.FG3A > 0) {
    if (typeof player.FG3_PCT === 'number' && Number.isFinite(player.FG3_PCT)) {
      fg3Pct = player.FG3_PCT * 100;
    } else if (fg3mPerGame !== null) {
      fg3Pct = (player.FG3M / player.FG3A) * 100;
    }
  }
  return {
    available: true,
    fg3aPerGame,
    fg3mPerGame,
    fg3Pct,
    gp: player.GP,
  };
}

/**
 * Evaluates Last 10 RA per game requiring 10 verified individual appearances.
 */
export function evaluatePlayerLast10Ra(player, prop = null) {
  const seasonRaTotal = player ? playerMarketTotal(player, 'RA') : null;
  const seasonRaPerGame = seasonRaTotal !== null && player.GP > 0 ? seasonRaTotal / player.GP : null;

  if (player && player.GP >= 10 && player.last10Games === 10 && typeof player.last10Ra === 'number' && Number.isFinite(player.last10Ra)) {
    return {
      available: true,
      last10Ra: player.last10Ra,
      seasonRa: seasonRaPerGame,
      deltaRa: seasonRaPerGame !== null ? player.last10Ra - seasonRaPerGame : null,
      source: 'NBA.com L10 appearances (10G)',
    };
  }

  const logs = Array.isArray(prop?.logs) ? prop.logs.slice(0, 10) : [];
  if (logs.length === 10) {
    const vals = logs.map(g => {
      if (typeof g?.ra === 'number' && Number.isFinite(g.ra)) return g.ra;
      if (prop?.market === 'ra' && typeof g?.stat === 'number' && Number.isFinite(g.stat)) return g.stat;
      return null;
    });
    if (vals.every(v => v !== null)) {
      const avg = vals.reduce((s, v) => s + v, 0) / 10;
      return {
        available: true,
        last10Ra: avg,
        seasonRa: seasonRaPerGame,
        deltaRa: seasonRaPerGame !== null ? avg - seasonRaPerGame : null,
        source: 'Verified L10 boxscores (10G)',
      };
    }
  }

  return {
    available: false,
    last10Ra: null,
    seasonRa: seasonRaPerGame,
    deltaRa: null,
    source: null,
  };
}

/**
 * Evaluates Tough Matchup within Under Signals with strict verified defensive coverage.
 * Requires verified match on ALL 6 dimensions:
 * 1. Correct opponent
 * 2. Correct player position (never substituted)
 * 3. Correct statistical market (never substituted)
 * 4. Correct statistical season
 * 5. Minimum 10 verified opponent games
 * 6. Complete 30-team unscaled comparison coverage (teamsRanked === 30)
 */
export function evaluateToughMatchup(prop, mode = 'standard', expectedSeason = null) {
  if (!prop || typeof prop !== 'object') {
    return { eligible: false, status: 'unavailable', rank: null, missingReasons: ['Missing prop record'] };
  }
  const dv = prop.dvpVerified;
  if (!dv || typeof dv !== 'object') {
    return {
      eligible: false,
      status: 'unavailable',
      rank: null,
      missingReasons: ['Verified 30-team opponent defensive coverage unavailable'],
    };
  }

  const missing = [];
  const propOpp = normalizeNbaTeam(prop.opp);
  const dvOpp = normalizeNbaTeam(dv.opp);
  if (!propOpp || !dvOpp || propOpp !== dvOpp) {
    missing.push('Verified opponent match unavailable');
  }

  const verifiedPos = prop.verifiedPosition || null;
  if (!verifiedPos || !dv.position || String(dv.position).toUpperCase() !== String(verifiedPos).toUpperCase()) {
    missing.push('Exact player position defensive coverage unavailable');
  }

  if (!prop.market || !dv.market || String(dv.market) !== String(prop.market)) {
    missing.push('Exact statistical market defensive coverage unavailable');
  }

  if (expectedSeason && (!dv.season || String(dv.season) !== String(expectedSeason))) {
    missing.push(`Defensive season mismatch (expected ${expectedSeason})`);
  } else if (!dv.season) {
    missing.push('Defensive statistical season unverified');
  }

  if (typeof dv.oppGames !== 'number' || !Number.isFinite(dv.oppGames) || dv.oppGames < 10) {
    missing.push(
      typeof dv.oppGames === 'number' && Number.isFinite(dv.oppGames)
        ? `Only ${dv.oppGames}/10 verified opponent games`
        : 'Verified opponent game count unavailable'
    );
  }

  if (dv.teamsRanked !== 30 || dv.scaled === true) {
    missing.push(
      typeof dv.teamsRanked === 'number' && Number.isFinite(dv.teamsRanked)
        ? `Incomplete ${dv.teamsRanked}/30 team DvP coverage`
        : 'Complete 30-team DvP coverage unavailable'
    );
  }

  const rank = dv.unscaledRank;
  if (typeof rank !== 'number' || !Number.isInteger(rank) || rank < 1 || rank > 30) {
    missing.push('Unscaled 30-team opponent defensive rank unavailable');
  }

  if (mode === 'strict') {
    const b = prop.breakdown;
    if (!b?.paceAvailable || typeof b.paceChange !== 'number' || !Number.isFinite(b.paceChange)) {
      missing.push('Verified pace change unavailable');
    }
    if (prop.isScoringMarket) {
      if (!b?.zonesAvailable || typeof b.zoneWeightedRank !== 'number' || !Number.isFinite(b.zoneWeightedRank)) {
        missing.push('Verified shot-zone defense rank unavailable');
      }
    }
  }

  if (missing.length > 0) {
    return { eligible: false, status: 'unavailable', rank: null, missingReasons: missing };
  }

  const maxRank = mode === 'standard' ? 8 : 10;
  if (rank > maxRank) {
    return { eligible: false, status: 'fail', rank, missingReasons: [] };
  }

  if (mode === 'strict') {
    const b = prop.breakdown;
    if (b.paceChange > 0.75) {
      return { eligible: false, status: 'fail', rank, missingReasons: [] };
    }
    if (prop.isScoringMarket && b.zoneWeightedRank > 13) {
      return { eligible: false, status: 'fail', rank, missingReasons: [] };
    }
  }

  return { eligible: true, status: 'pass', rank, missingReasons: [] };
}

export function isPropOnMelbourneToday(prop, gamesByKey, now = new Date()) {
  const today = melbourneDay(now);
  const tip = prop?.tipISO || (prop?.gameKey && gamesByKey?.get(prop.gameKey)?.tipISO) || null;
  if (!tip) return false;
  const ms = Date.parse(tip);
  return Number.isFinite(ms) && melbourneDay(new Date(ms)) === today;
}

export const DEFAULT_PLAYER_STATS_FILTERS = Object.freeze({
  leaderboard: '',
  todayOnly: false,
  inspectTop50: false,
  minutesMin: 0, // 0 | 27 | 30
  underSignals: false,
  underMinGp10: false,
  toughMatchup: false,
  toughMode: 'standard', // 'standard' | 'expanded10' | 'strict'
  lowPer36: false,
  roleMode: '', // '' | 'rising' | 'falling' | 'stable' | 'l5_28'
  hideRisingFromUnder: false,
  threePaMode: '', // '' | '6.0+' | '6.5+' | 'under3.5' | 'custom'
  threePaMin: '',
  threePaMax: '',
  l10RaMin: '',
});

export function countActivePlayerStatsFilters(f = DEFAULT_PLAYER_STATS_FILTERS) {
  let n = 0;
  if (f.leaderboard) n++;
  if (f.todayOnly) n++;
  if (f.minutesMin === 27 || f.minutesMin === 30) n++;
  if (f.underSignals) n++;
  if (f.underMinGp10) n++;
  if (f.toughMatchup) n++;
  if (f.lowPer36) n++;
  if (f.roleMode) n++;
  if (f.hideRisingFromUnder) n++;
  if (f.threePaMode) n++;
  if (String(f.l10RaMin ?? '').trim() !== '' && Number.isFinite(Number(f.l10RaMin)) && Number(f.l10RaMin) > 0) n++;
  return n;
}

export function hasAnyPlayerStatsFilter(f = DEFAULT_PLAYER_STATS_FILTERS) {
  return countActivePlayerStatsFilters(f) > 0;
}

/**
 * Enriches and filters scored board rows with official NBA season context without
 * altering any 0–100 score, breakdown weight, or Kelly calculation.
 */
export function buildPlayerStatsFilterContext({
  statsData,
  slate,
  filters = DEFAULT_PLAYER_STATS_FILTERS,
  now = new Date(),
}) {
  const expectedSeason = statsData?.season || regularSeason(now);
  const players = Array.isArray(statsData?.players) ? statsData.players : [];
  const statsAvailable = players.length > 0 && (statsData?.status === 'fresh' || statsData?.status === 'stale');
  const matcher = createPlayerMatcher(players);
  const gamesByKey = new Map((Array.isArray(slate?.games) ? slate.games : []).map(g => [g.gameKey, g]));

  const positionByPlayerId = new Map();
  const rosterPos = slate?.rosterPositions && typeof slate.rosterPositions === 'object' ? slate.rosterPositions : null;
  for (const p of players) {
    if (p.position) {
      const b = normalizePositionBucket(p.position);
      if (b) positionByPlayerId.set(p.id, b);
      continue;
    }
    if (rosterPos) {
      const k1 = normalizePlayerName(p.name);
      const k2 = normalizePlayerName(stripGenerationSuffix(p.name));
      const found = rosterPos[k1] || rosterPos[k2];
      const b = normalizePositionBucket(found);
      if (b) positionByPlayerId.set(p.id, b);
    }
  }
  for (const prop of Array.isArray(slate?.props) ? slate.props : []) {
    if (!prop?.verifiedPosition && !prop?.position) continue;
    const matched = matcher(prop);
    if (matched && !positionByPlayerId.has(matched.id)) {
      const b = normalizePositionBucket(prop.verifiedPosition || prop.position);
      if (b) positionByPlayerId.set(matched.id, b);
    }
  }

  let leadersList = [];
  let leadersById = new Map();
  if (filters.leaderboard && statsAvailable) {
    leadersList = computePerGameLeaders(players, filters.leaderboard);
    leadersById = new Map(leadersList.map(row => [row.id, row]));
  }

  const productionRanksByMarket = new Map();
  const getProdRankMap = ckMarket => {
    const meta = LEADERBOARD_BY_CK_MARKET.get(ckMarket);
    if (!meta || !statsAvailable) return null;
    if (!productionRanksByMarket.has(meta.code)) {
      productionRanksByMarket.set(meta.code, computeFullProductionRanks(players, meta.code));
    }
    return productionRanksByMarket.get(meta.code);
  };

  const lowPer36ByMarket = new Map();
  const getLowPer36Map = ckMarket => {
    const meta = LEADERBOARD_BY_CK_MARKET.get(ckMarket);
    if (!meta || !statsAvailable) return null;
    if (!lowPer36ByMarket.has(meta.code)) {
      lowPer36ByMarket.set(meta.code, buildLowPer36Lookup(players, meta.code, positionByPlayerId));
    }
    return lowPer36ByMarket.get(meta.code);
  };

  const roleCache = new Map();
  const getRole = p => {
    if (!p) return null;
    if (!roleCache.has(p.id)) roleCache.set(p.id, evaluatePlayerRole(p));
    return roleCache.get(p.id);
  };

  const threePaCache = new Map();
  const get3pa = p => {
    if (!p) return null;
    if (!threePaCache.has(p.id)) threePaCache.set(p.id, evaluatePlayer3pa(p));
    return threePaCache.get(p.id);
  };

  function enrichRow(row) {
    const toughEval = evaluateToughMatchup(row, filters.toughMode, expectedSeason);
    const matched = statsAvailable ? matcher(row) : null;
    if (!matched) {
      return {
        ...row,
        toughEval,
        nbaStats: null,
      };
    }
    const role = getRole(matched);
    const threePa = get3pa(matched);
    const l10Ra = row.market === 'ra' || String(filters.l10RaMin ?? '').trim() !== ''
      ? evaluatePlayerLast10Ra(matched, row)
      : null;
    const marketMeta = LEADERBOARD_BY_CK_MARKET.get(row.market);
    const seasonMarketTotal = marketMeta ? playerMarketTotal(matched, marketMeta.code) : null;
    const seasonMarketAvg = seasonMarketTotal !== null && matched.GP > 0 ? seasonMarketTotal / matched.GP : null;
    const prodEntry = getProdRankMap(row.market)?.get(matched.id) || null;
    const leaderEntry = leadersById.get(matched.id) || null;
    const per36Entry = getLowPer36Map(row.market)?.get(matched.id) || null;

    return {
      ...row,
      toughEval,
      nbaStats: {
        nbaPlayerId: matched.id,
        name: matched.name,
        team: matched.team,
        gp: matched.GP,
        totalMin: matched.MIN,
        seasonMpg: role.seasonMpg,
        seasonMpgDisplay: formatMpgDisplay(role.seasonMpg),
        smallSample: matched.GP < 8,
        recentMpg: role.recentMpg,
        recentGames: role.recentGames,
        isFullLast5: role.isFullLast5,
        isPartialRecent: role.isPartialRecent,
        deltaMpg: role.deltaMpg,
        warning: role.warning,
        warningLabel: role.warningLabel,
        roleRising: role.roleRising,
        roleFalling: role.roleFalling,
        stableMinutes: role.stableMinutes,
        last5AtLeast28: role.last5AtLeast28,
        seasonMarketTotal,
        seasonMarketAvg,
        productionRank: prodEntry?.rank ?? null,
        productionTotalPlayers: prodEntry?.totalPlayers ?? null,
        leaderRank: leaderEntry?.rank ?? null,
        leaderTotal: leaderEntry?.total ?? null,
        leaderAverage: leaderEntry?.average ?? null,
        leaderCode: leaderEntry?.marketCode ?? null,
        fg3aPerGame: threePa.fg3aPerGame,
        fg3mPerGame: threePa.fg3mPerGame,
        fg3Pct: threePa.fg3Pct,
        l10Ra,
        per36: per36Entry,
      },
    };
  }

  function matchesFilters(enrichedRow, f = filters, diagnostics = null) {
    if (f.todayOnly && !isPropOnMelbourneToday(enrichedRow, gamesByKey, now)) {
      return false;
    }

    const needsNba =
      Boolean(f.leaderboard) ||
      f.minutesMin === 27 ||
      f.minutesMin === 30 ||
      f.underSignals ||
      f.underMinGp10 ||
      f.lowPer36 ||
      Boolean(f.roleMode) ||
      f.hideRisingFromUnder ||
      Boolean(f.threePaMode) ||
      (String(f.l10RaMin ?? '').trim() !== '' && Number(f.l10RaMin) > 0);

    if (!needsNba) {
      if (f.toughMatchup) {
        const tm = evaluateToughMatchup(enrichedRow, f.toughMode, expectedSeason);
        if (tm.status === 'unavailable' && diagnostics) {
          for (const reason of tm.missingReasons) diagnostics.toughMissing.add(reason);
          diagnostics.toughUnavailableCount++;
        }
        if (!tm.eligible) return false;
      }
      return true;
    }

    if (!statsAvailable) {
      if (diagnostics) diagnostics.nbaUnavailable = true;
      return false;
    }

    const ns = enrichedRow.nbaStats;
    if (!ns) return false;

    if (f.leaderboard) {
      const meta = LEADERBOARD_BY_CODE.get(f.leaderboard);
      if (!meta) return false;
      if (enrichedRow.market !== meta.ckMarket) return false;
      if (!leadersById.has(ns.nbaPlayerId)) return false;
    }

    if (f.minutesMin === 27 || f.minutesMin === 30) {
      if (typeof ns.seasonMpg !== 'number' || !Number.isFinite(ns.seasonMpg)) return false;
      if (ns.seasonMpg < f.minutesMin) return false;
    }

    if (f.underSignals) {
      if (enrichedRow.side !== 'under') return false;
      if (typeof ns.seasonMpg !== 'number' || !Number.isFinite(ns.seasonMpg)) return false;
      if (!(ns.seasonMpg < 28)) return false;
    }

    if (f.underMinGp10 && !(ns.gp >= 10)) {
      return false;
    }

    if (f.hideRisingFromUnder && ns.roleRising) {
      return false;
    }

    if (f.toughMatchup) {
      const tm = evaluateToughMatchup(enrichedRow, f.toughMode, expectedSeason);
      if (tm.status === 'unavailable' && diagnostics) {
        for (const reason of tm.missingReasons) diagnostics.toughMissing.add(reason);
        diagnostics.toughUnavailableCount++;
      }
      if (!tm.eligible) return false;
    }

    if (f.lowPer36) {
      const p36Map = getLowPer36Map(enrichedRow.market);
      const p36 = p36Map?.get(ns.nbaPlayerId);
      if (!p36 || !p36.isBottom25) return false;
    }

    if (f.roleMode) {
      if (!ns.isFullLast5) return false;
      if (f.roleMode === 'rising' && !(ns.deltaMpg >= 3.0)) return false;
      if (f.roleMode === 'falling' && !(ns.deltaMpg <= -3.0)) return false;
      if (f.roleMode === 'stable' && !(ns.deltaMpg > -3.0 && ns.deltaMpg < 3.0)) return false;
      if (f.roleMode === 'l5_28' && !(ns.recentMpg >= 28.0)) return false;
    }

    if (f.threePaMode) {
      if (typeof ns.fg3aPerGame !== 'number' || !Number.isFinite(ns.fg3aPerGame)) return false;
      if (f.threePaMode === '6.0+') {
        if (!(ns.gp >= 10 && ns.fg3aPerGame >= 6.0)) return false;
      } else if (f.threePaMode === '6.5+') {
        if (!(ns.gp >= 10 && ns.fg3aPerGame >= 6.5)) return false;
      } else if (f.threePaMode === 'under3.5') {
        if (!(ns.gp >= 10 && ns.fg3aPerGame < 3.5)) return false;
      } else if (f.threePaMode === 'custom') {
        const minStr = String(f.threePaMin ?? '').trim();
        const maxStr = String(f.threePaMax ?? '').trim();
        const hasMin = minStr !== '' && Number.isFinite(Number(minStr));
        const hasMax = maxStr !== '' && Number.isFinite(Number(maxStr));
        if (hasMin && ns.fg3aPerGame < Number(minStr)) return false;
        if (hasMax && ns.fg3aPerGame > Number(maxStr)) return false;
      }
    }

    const raMinStr = String(f.l10RaMin ?? '').trim();
    if (raMinStr !== '' && Number.isFinite(Number(raMinStr)) && Number(raMinStr) > 0) {
      if (enrichedRow.market !== 'ra') return false;
      const raEval = ns.l10Ra || evaluatePlayerLast10Ra(players.find(p => p.id === ns.nbaPlayerId) || null, enrichedRow);
      if (!raEval?.available || !(raEval.last10Ra >= Number(raMinStr))) return false;
    }

    return true;
  }

  return {
    expectedSeason,
    statsAvailable,
    leadersList,
    leadersById,
    gamesByKey,
    matcher,
    enrichRow,
    matchesFilters,
  };
}
