// Court Kings statistical matchup, shot-zone, form, and pace scoring engine.
// Pure module (zero I/O) shared by server-side slate enrichment and client-side live filters.
// Scores are research heuristics (0-100, 50 = neutral). Prices/odds never affect rankings.

export const CK_MARKETS = Object.freeze([
  { id: 'all', label: 'All Props', tvMarket: null, bltMarket: null, scoring: false },
  { id: 'pts', label: 'Points', tvMarket: 'PTS', bltMarket: 'PTS', scoring: true, zoneMode: 'all' },
  { id: 'reb', label: 'Rebounds', tvMarket: 'REB', bltMarket: 'REB', scoring: false, zoneMode: 'none' },
  { id: 'ast', label: 'Assists', tvMarket: 'AST', bltMarket: 'AST', scoring: false, zoneMode: 'none' },
  { id: 'fg3m', label: '3-Pointers Made', tvMarket: 'FG3M', bltMarket: '3PM', scoring: true, zoneMode: 'three' },
  { id: 'fgm', label: 'Field Goals Made', tvMarket: 'FGM', bltMarket: 'FGM', scoring: true, zoneMode: 'all' },
  { id: 'pra', label: 'Pts + Reb + Ast', tvMarket: 'PRA', bltMarket: 'PRA', scoring: true, zoneMode: 'combo' },
  { id: 'pr', label: 'Pts + Reb', tvMarket: 'PR', bltMarket: 'PR', scoring: true, zoneMode: 'combo' },
  { id: 'pa', label: 'Pts + Ast', tvMarket: 'PA', bltMarket: 'PA', scoring: true, zoneMode: 'combo' },
  { id: 'ra', label: 'Reb + Ast', tvMarket: 'RA', bltMarket: 'RA', scoring: false, zoneMode: 'none' },
  { id: 'stl', label: 'Steals', tvMarket: 'STL', bltMarket: 'STL', scoring: false, zoneMode: 'none' },
  { id: 'blk', label: 'Blocks', tvMarket: 'BLK', bltMarket: 'BLK', scoring: false, zoneMode: 'none' },
]);

export const CK_ZONES = Object.freeze([
  { id: 'rim', label: 'Restricted area', isThree: false },
  { id: 'paint', label: 'Paint', isThree: false },
  { id: 'midRange', label: 'Mid-range', isThree: false },
  { id: 'leftCorner', label: 'Left corner 3', isThree: true },
  { id: 'rightCorner', label: 'Right corner 3', isThree: true },
  { id: 'aboveArc', label: 'Above the break 3', isThree: true },
]);

const MARKET_BY_ID = new Map(CK_MARKETS.filter(m => m.id !== 'all').map(m => [m.id, m]));

const MARKET_ALIASES = new Map(Object.entries({
  pts: 'pts', points: 'pts', playerpoints: 'pts',
  reb: 'reb', rebounds: 'reb', totalrebounds: 'reb', playerrebounds: 'reb',
  ast: 'ast', assists: 'ast', playerassists: 'ast',
  fg3m: 'fg3m', '3pm': 'fg3m', threes: 'fg3m', threesmade: 'fg3m', made3s: 'fg3m',
  threepointersmade: 'fg3m', '3pointersmade': 'fg3m', threepointfieldgoals: 'fg3m', playerthrees: 'fg3m',
  fgm: 'fgm', fieldgoals: 'fgm', fieldgoalsmade: 'fgm', fgmade: 'fgm', playerfieldgoals: 'fgm', playerfieldgoalsmade: 'fgm', totalfieldgoals: 'fgm',
  pra: 'pra', par: 'pra', ptsrebast: 'pra', pointsreboundsassists: 'pra', pointsreboundsandassists: 'pra',
  pr: 'pr', ptsreb: 'pr', pointsrebounds: 'pr', pointsandrebounds: 'pr',
  pa: 'pa', ptsast: 'pa', pointsassists: 'pa', pointsandassists: 'pa',
  ra: 'ra', rebast: 'ra', reboundsassists: 'ra', reboundsandassists: 'ra', assistsrebounds: 'ra',
  stl: 'stl', steals: 'stl', playersteals: 'stl',
  blk: 'blk', blocks: 'blk', playerblocks: 'blk',
}));

export function normalizeCkMarket(value) {
  if (typeof value !== 'string') return null;
  const cleaned = value
    .toLowerCase()
    .trim()
    .replace(/^(alternate|alt)[\s_+\/,-]+/, '')
    .replace(/[\s_+\/,-]+/g, '');
  return MARKET_ALIASES.get(cleaned) ?? null;
}

export function ckMarketMeta(marketId) {
  return MARKET_BY_ID.get(normalizeCkMarket(marketId) || marketId) ?? null;
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round1 = value => Math.round(value * 10) / 10;
const round2 = value => Math.round(value * 100) / 100;
const validRank = r => typeof r === 'number' && Number.isFinite(r) && r >= 1 && r <= 30;

/**
 * Rank 1 allows the least (toughest defense = -1 fit for Over, +1 fit for Under),
 * Rank 30 allows the most (softest defense = +1 fit for Over, -1 fit for Under).
 */
export function fitFromRank(rank) {
  if (!validRank(rank)) return null;
  return (rank - 15.5) / 14.5;
}

export function scoreDefense({ side, dvpRank }) {
  const dir = side === 'under' ? -1 : 1;
  const fit = fitFromRank(dvpRank);
  if (fit === null) return { available: false, points: 0 };
  return { available: true, points: dir * 20 * fit };
}

/**
 * Shot zones = direction * 8 * fit(attempt-weighted average defense rank) * attempts / (attempts + 25).
 * - 'pts': all ranked zones
 * - 'fg3m': three-point zones only
 * - 'pra' | 'pr' | 'pa': all ranked zones multiplied by pointsShare (0..1) of recent combo production
 * - everything else: skipped (available: false, skipped: true, points: 0)
 */
export function scoreShotZones({ market, side, zones, comboPointsShare = null }) {
  const meta = ckMarketMeta(market);
  if (!meta || meta.zoneMode === 'none') {
    return { available: false, skipped: true, points: 0, attempts: 0, weightedRank: null };
  }
  if (!zones || typeof zones !== 'object') {
    return { available: false, skipped: false, points: 0, attempts: 0, weightedRank: null };
  }
  const dir = side === 'under' ? -1 : 1;
  const eligibleZones = meta.zoneMode === 'three' ? CK_ZONES.filter(z => z.isThree) : CK_ZONES;
  let totalAttempts = 0;
  let weightedRankSum = 0;
  for (const z of eligibleZones) {
    const entry = zones[z.id];
    const fga = typeof entry?.fga === 'number' && Number.isFinite(entry.fga) && entry.fga > 0 ? entry.fga : 0;
    const oppRank = entry?.oppRank;
    if (fga > 0 && validRank(oppRank)) {
      totalAttempts += fga;
      weightedRankSum += fga * oppRank;
    }
  }
  if (totalAttempts <= 0) {
    return { available: false, skipped: false, points: 0, attempts: 0, weightedRank: null };
  }
  const weightedRank = weightedRankSum / totalAttempts;
  const fit = fitFromRank(weightedRank);
  if (fit === null) {
    return { available: false, skipped: false, points: 0, attempts: totalAttempts, weightedRank: null };
  }
  const shrinkage = totalAttempts / (totalAttempts + 25);
  let share = 1;
  if (meta.zoneMode === 'combo') {
    share = typeof comboPointsShare === 'number' && Number.isFinite(comboPointsShare)
      ? clamp(comboPointsShare, 0, 1)
      : 0.65;
  }
  const points = dir * 8 * fit * shrinkage * share;
  return {
    available: true,
    skipped: false,
    points,
    attempts: totalAttempts,
    weightedRank: round1(weightedRank),
    comboPointsShare: meta.zoneMode === 'combo' ? round2(share) : 1,
  };
}

/**
 * Recent form = 16 * (hits - misses) / (hits + misses + 4) over up to 10 appearances.
 * Pushes are excluded from hits and misses.
 */
export function scoreRecentForm({ hits, misses }) {
  if (!Number.isInteger(hits) || !Number.isInteger(misses) || hits < 0 || misses < 0 || hits + misses === 0) {
    return { available: false, points: 0, decisions: 0, hitPct: null };
  }
  const decisions = hits + misses;
  const points = (16 * (hits - misses)) / (decisions + 4);
  const hitPct = round1((hits / decisions) * 100);
  return { available: true, points, decisions, hits, misses, hitPct };
}

/**
 * Estimated pace = midpoint of the two team pace averages.
 * Pace change = estimated pace - player's own team pace.
 * Pace adjustment = clamp(direction * 3 * paceChange * min(avgMinutes / 36, 1), -6, +6).
 */
export function scorePace({ side, teamPace, oppPace, avgMinutes = null, recentStatAvg = null }) {
  const dir = side === 'under' ? -1 : 1;
  if (typeof teamPace !== 'number' || !Number.isFinite(teamPace) || teamPace <= 0 ||
      typeof oppPace !== 'number' || !Number.isFinite(oppPace) || oppPace <= 0) {
    return { available: false, points: 0, gamePace: null, paceChange: null, projectedStatDelta: null };
  }
  const gamePace = (teamPace + oppPace) / 2;
  const paceChange = gamePace - teamPace;
  const minFactor = typeof avgMinutes === 'number' && Number.isFinite(avgMinutes) && avgMinutes > 0
    ? Math.min(avgMinutes / 36, 1)
    : 0.85;
  const points = clamp(dir * 3 * paceChange * minFactor, -6, 6);
  const projectedStatDelta = typeof recentStatAvg === 'number' && Number.isFinite(recentStatAvg) && recentStatAvg >= 0
    ? round2(recentStatAvg * (paceChange / teamPace))
    : null;
  return {
    available: true,
    points,
    teamPace: round2(teamPace),
    oppPace: round2(oppPace),
    gamePace: round2(gamePace),
    paceChange: round2(paceChange),
    projectedStatDelta,
  };
}

export function evaluateGameLogs(logs, side, line) {
  if (!Array.isArray(logs) || !logs.length || typeof line !== 'number' || !Number.isFinite(line)) {
    return { sampleSize: 0, hits: 0, misses: 0, pushes: 0, avgMinutes: null, recentStatAvg: null, items: [] };
  }
  const slice = logs.slice(0, 10);
  let hits = 0, misses = 0, pushes = 0, minSum = 0, minCount = 0, statSum = 0, statCount = 0;
  const items = slice.map(g => {
    const val = typeof g?.stat === 'number' && Number.isFinite(g.stat) ? g.stat : null;
    const mins = typeof g?.minutes === 'number' && Number.isFinite(g.minutes) && g.minutes > 0 ? g.minutes : null;
    if (mins !== null) { minSum += mins; minCount++; }
    let outcome = 'unknown';
    if (val !== null) {
      statSum += val;
      statCount++;
      if (val === line) { outcome = 'push'; pushes++; }
      else if ((side === 'over' && val > line) || (side === 'under' && val < line)) { outcome = 'hit'; hits++; }
      else { outcome = 'miss'; misses++; }
    }
    return {
      date: g?.date || '',
      opp: g?.opp || '',
      minutes: mins !== null ? round1(mins) : null,
      stat: val,
      pts: typeof g?.pts === 'number' ? g.pts : null,
      outcome,
    };
  });
  return {
    sampleSize: statCount,
    hits,
    misses,
    pushes,
    avgMinutes: minCount ? minSum / minCount : null,
    recentStatAvg: statCount ? statSum / statCount : null,
    items,
  };
}

export function scorePropRow(row, { paceWindow = 10, includePace = true } = {}) {
  const market = normalizeCkMarket(row?.market) || 'pts';
  const meta = ckMarketMeta(market);
  const side = row?.side === 'under' ? 'under' : 'over';
  const line = typeof row?.line === 'number' ? row.line : Number(row?.line);
  const logEval = evaluateGameLogs(row?.logs, side, line);

  const hits = Number.isInteger(row?.hits) && Number.isInteger(row?.misses) ? row.hits : logEval.hits;
  const misses = Number.isInteger(row?.hits) && Number.isInteger(row?.misses) ? row.misses : logEval.misses;
  const pushes = Number.isInteger(row?.pushes) ? row.pushes : logEval.pushes;
  const sampleSize = Number.isInteger(row?.sampleSize) && row.sampleSize > 0
    ? row.sampleSize
    : (logEval.sampleSize || (hits + misses + pushes));

  let comboPointsShare = row?.comboPointsShare ?? null;
  if (comboPointsShare === null && meta?.zoneMode === 'combo' && logEval.items.length) {
    let ptsTotal = 0, comboTotal = 0;
    for (const item of logEval.items) {
      if (typeof item.pts === 'number' && typeof item.stat === 'number' && item.stat > 0) {
        ptsTotal += item.pts;
        comboTotal += item.stat;
      }
    }
    if (comboTotal > 0) comboPointsShare = ptsTotal / comboTotal;
  }

  const def = scoreDefense({ side, dvpRank: row?.dvpRank });
  const zones = scoreShotZones({ market, side, zones: row?.zones, comboPointsShare });
  const form = scoreRecentForm({ hits, misses });

  const paceSource = paceWindow === 5 ? row?.paceL5 : row?.paceL10;
  const teamPace = paceSource?.team ?? row?.teamPace ?? null;
  const oppPace = paceSource?.opp ?? row?.oppPace ?? null;
  const avgMinutes = typeof row?.avgMinutes === 'number' ? row.avgMinutes : logEval.avgMinutes;
  const recentStatAvg = typeof row?.recentStatAvg === 'number' ? row.recentStatAvg : logEval.recentStatAvg;
  const pace = scorePace({ side, teamPace, oppPace, avgMinutes, recentStatAvg });

  const rawWithoutPace = clamp(50 + def.points + zones.points + form.points, 0, 100);
  const rawWithPace = clamp(50 + def.points + zones.points + form.points + pace.points, 0, 100);
  const rawActive = includePace ? rawWithPace : rawWithoutPace;

  return {
    ...row,
    market,
    marketLabel: meta?.label || row?.marketLabel || market.toUpperCase(),
    tvMarket: meta?.tvMarket || null,
    bltMarket: meta?.bltMarket || null,
    isScoringMarket: Boolean(meta?.scoring),
    zoneMode: meta?.zoneMode || 'none',
    side,
    line,
    sampleSize,
    hits,
    misses,
    pushes,
    hitPct: form.hitPct ?? (typeof row?.l10Pct === 'number' ? round1(row.l10Pct) : null),
    avgMinutes: avgMinutes !== null ? round1(avgMinutes) : null,
    recentStatAvg: recentStatAvg !== null ? round1(recentStatAvg) : null,
    logs: logEval.items.length ? logEval.items : (Array.isArray(row?.logs) ? row.logs : []),
    breakdown: {
      baseline: 50,
      defenseAvailable: def.available,
      defensePts: def.points,
      defenseDisplay: def.available ? round1(def.points) : null,
      zonesAvailable: zones.available,
      zonesSkipped: zones.skipped,
      zonePts: zones.points,
      zoneDisplay: zones.skipped ? null : (zones.available ? round1(zones.points) : null),
      zoneAttempts: zones.attempts,
      zoneWeightedRank: zones.weightedRank,
      comboPointsShare: zones.comboPointsShare ?? null,
      formAvailable: form.available,
      formPts: form.points,
      formDisplay: form.available ? round1(form.points) : null,
      paceAvailable: pace.available,
      pacePts: pace.points,
      paceDisplay: pace.available ? round1(pace.points) : null,
      teamPace: pace.teamPace ?? null,
      oppPace: pace.oppPace ?? null,
      gamePace: pace.gamePace ?? null,
      paceChange: pace.paceChange ?? null,
      projectedStatDelta: pace.projectedStatDelta ?? null,
    },
    rawWithoutPace,
    rawWithPace,
    rawScore: rawActive,
    scoreWithoutPace: round1(rawWithoutPace),
    scoreWithPace: round1(rawWithPace),
    score: round1(rawActive),
  };
}

function stableTieBreak(a, b) {
  return String(a.id || '').localeCompare(String(b.id || ''));
}

/**
 * Filters and ranks the active board twice (without pace and with pace) using unrounded scores
 * to produce exact counterfactual Rank Delta on the currently active filtered view.
 */
// Cushion: the player's average over his last 5 games beats the line by at least 15%
// (Overs: avg >= line x 1.15; Unders: avg <= line x 0.85). Needs 3+ games with a stat; missing data fails closed.
export const CUSHION_PCT = 15;
export function evaluateCushion(row) {
  const line = typeof row?.line === 'number' ? row.line : Number(row?.line);
  const logs = Array.isArray(row?.logs) ? row.logs.slice(0, 5) : [];
  const vals = logs.map(g => g?.stat).filter(v => typeof v === 'number' && Number.isFinite(v));
  if (!Number.isFinite(line) || line <= 0 || vals.length < 3) return { available: false, ok: false, avg: null, games: vals.length };
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  const side = String(row?.side || 'over').toLowerCase();
  const ok = side === 'under' ? avg <= line * (1 - CUSHION_PCT / 100) : avg >= line * (1 + CUSHION_PCT / 100);
  return { available: true, ok, avg: round1(avg), games: vals.length };
}

export function rankCourtKingsBoard(rows, options = {}) {
  const {
    includePace = true,
    paceWindow = 10,
    side = 'Over', // 'Over' | 'Under' | 'Both'
    market = 'all',
    game = '',
    q = '',
    sort = 'score', // 'score' | 'move' | 'l10' | 'matchup' | 'zones' | 'pace'
    dir = 'desc', // 'desc' | 'asc'
    aligned = false,
    helps = false,
    hurts = false,
    match = false,
    zones = false,
    only = false,
    form = false,
    cushion = false,
    full = false,
    idsOnly = null,
  } = options;

  const query = typeof q === 'string' ? q.trim().toLowerCase() : '';
  const normMarket = market && market !== 'all' ? (normalizeCkMarket(market) || market) : 'all';
  const wantedSide = String(side || 'Over').toLowerCase();

  const scored = (Array.isArray(rows) ? rows : [])
    .filter(r => r && r.status !== 'Out')
    .map(r => scorePropRow(r, { paceWindow, includePace }));

  const filtered = scored.filter(r => {
    if (idsOnly instanceof Set && !idsOnly.has(r.id)) return false;
    if (wantedSide === 'over' && r.side !== 'over') return false;
    if (wantedSide === 'under' && r.side !== 'under') return false;
    if (normMarket !== 'all' && r.market !== normMarket) return false;
    if (game && r.gameKey !== game && r.game !== game) return false;
    if (query) {
      const hay = `${r.player || ''} ${r.team || ''} ${r.opp || ''} ${r.game || ''} ${r.marketLabel || ''}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    const b = r.breakdown;
    if (aligned) {
      if (!(b.defenseAvailable && b.defensePts > 0)) return false;
      if (!(b.paceAvailable && b.pacePts > 0.05)) return false;
      if (r.isScoringMarket && !(b.zonesAvailable && b.zonePts > 0.05)) return false;
    }
    if (helps && !(b.paceAvailable && b.pacePts > 0.05)) return false;
    if (hurts && !(b.paceAvailable && b.pacePts < -0.05)) return false;
    if (match && !(b.defenseAvailable && b.defensePts > 0)) return false;
    if (zones && !(b.zonesAvailable && b.zonePts > 0.05)) return false;
    if (only && (r.questionable || r.availability === 'Q' || r.availability === 'D')) return false;
    if (form && !(typeof r.hitPct === 'number' && r.hitPct >= 60)) return false;
    if (cushion && !evaluateCushion(r).ok) return false;
    if (full && !(r.sampleSize >= 10)) return false;
    return true;
  });

  const withoutPaceOrder = [...filtered].sort((a, b) => (b.rawWithoutPace - a.rawWithoutPace) || stableTieBreak(a, b));
  const withPaceOrder = [...filtered].sort((a, b) => (b.rawWithPace - a.rawWithPace) || stableTieBreak(a, b));

  const noPaceRanks = new Map(withoutPaceOrder.map((r, idx) => [r.id, idx + 1]));
  const withPaceRanks = new Map(withPaceOrder.map((r, idx) => [r.id, idx + 1]));

  const ranked = filtered.map(r => {
    const noPaceRank = noPaceRanks.get(r.id) ?? null;
    const withPaceRank = withPaceRanks.get(r.id) ?? null;
    const rankDelta = noPaceRank !== null && withPaceRank !== null ? noPaceRank - withPaceRank : 0;
    const scoreRank = includePace ? withPaceRank : noPaceRank;
    return {
      ...r,
      noPaceRank,
      withPaceRank,
      scoreRank,
      rankDelta,
    };
  });

  const factor = dir === 'asc' ? 1 : -1;
  const metricValue = r => {
    switch (sort) {
      case 'move': return r.rankDelta;
      case 'l10': return r.hitPct ?? -999;
      case 'matchup': return r.breakdown.defenseAvailable ? r.breakdown.defensePts : -999;
      case 'zones': return r.breakdown.zonesAvailable ? r.breakdown.zonePts : -999;
      case 'pace': return r.breakdown.paceAvailable ? r.breakdown.pacePts : -999;
      case 'score':
      default:
        return r.rawScore;
    }
  };

  ranked.sort((a, b) => {
    const av = metricValue(a), bv = metricValue(b);
    if (av !== bv) return (av - bv) * factor;
    return (b.rawScore - a.rawScore) || stableTieBreak(a, b);
  });

  return ranked.map((r, idx) => ({ ...r, displayRank: idx + 1 }));
}

/**
 * Fractional Kelly Stake sizing following COURT KINGZ Master Bot rules:
 * Full Kelly = edge / (decimalOdds - 1). Default 1/4 Kelly; warn at >= 1/2 Kelly.
 */
export function computeFractionalKelly({ decimalOdds, edgePct, fraction = 0.25, bankroll = 0 }) {
  const odds = Number(decimalOdds);
  const edge = Number(edgePct) / 100;
  const frac = [0.25, 0.5, 1].includes(Number(fraction)) ? Number(fraction) : 0.25;
  const roll = typeof bankroll === 'number' && Number.isFinite(bankroll) && bankroll > 0 ? bankroll : 0;

  if (!Number.isFinite(odds) || odds <= 1.001 || !Number.isFinite(edge)) {
    return { valid: false, fullPct: 0, fractionPct: 0, stake: 0, warning: null, tip: 'Enter decimal odds (> 1.01) and your estimated edge %.' };
  }
  if (edge <= 0) {
    return { valid: true, fullPct: 0, fractionPct: 0, stake: 0, warning: null, tip: 'No positive edge: recommended Kelly stake is 0 (pass).' };
  }
  const full = edge / (odds - 1);
  const applied = Math.max(0, Math.min(full * frac, 0.25)); // Hard cap 25% of bankroll safety rail
  const tip = edge < 0.02
    ? 'Small edge (<2%): use ¼ Kelly at most, or pass.'
    : edge < 0.05
      ? '¼ Kelly is the recommended Court Kingz default for this edge.'
      : 'Big edge (5%+): verify the price and cap at ½ Kelly.';
  const warning = frac === 1
    ? 'Full Kelly is not recommended — even with a true edge it carries ~50% drawdown risk.'
    : null;

  return {
    valid: true,
    fullPct: round2(full * 100),
    fractionPct: round2(applied * 100),
    stake: roll > 0 ? round2(roll * applied) : 0,
    warning,
    tip,
  };
}
