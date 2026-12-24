// COURT KINGZ — VEGAS WATCHER: Live Stat Corrections (Isolated Read-Only Audit Prototype)
// Tracks REB and AST ONLY per exact (gameId, playerId).
// NOT wired into scorecard.js, live ingestion, alerts, or production routes until Admin approves visual design & source coverage.
// Observational log ONLY — NEVER modifies grades, raw hit rates, Ladder, balances, Pro slips, or settlement,
// and NEVER asserts betting-market or bookmaker interference.

export const VEGAS_WATCHER_TITLE = 'VEGAS WATCHER — live stat corrections';
export const VEGAS_WATCHER_DISCLAIMER =
  'Observational stat-correction log only — not proof of betting-market or bookmaker interference. Official HIT/MISS/VOID grades and all-props hit rates remain unchanged.';

export const VEGAS_WATCHER_ALLOWED_STATS = new Set(['reb', 'ast']);
export const VEGAS_WATCHER_DEFAULT_THRESHOLD = 4;

export const VEGAS_WATCHER_STATES = Object.freeze({
  PENDING_WATCH: 'pending_watch',
  CONFIRMED_CORRECTION: 'confirmed_correction',
  RESOLVED_RESTORED: 'resolved_restored',
  UNVERIFIED_CONFLICT: 'unverified_conflict',
  NO_DATA: 'no_data',
});

export const VERIFIED_STAT_SOURCES = new Set([
  'balldontlie_live_box',
  'balldontlie_pbp',
  'nba_official_final_box',
  'nba_official_pbp',
]);

function normId(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s.length > 0 ? s : null;
}

function normStat(v) {
  const s = String(v || '').trim().toLowerCase();
  if (s === 'reb' || s === 'rebound' || s === 'rebounds') return 'reb';
  if (s === 'ast' || s === 'assist' || s === 'assists') return 'ast';
  return null;
}

function toTimestampMs(v) {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    const parsed = Date.parse(v);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * Append-only raw observation helper. Never mutates existing ledger or input object.
 * Returns a new frozen array containing the normalized immutable observation record.
 */
export function appendObservation(existingLog = [], rawInput = {}) {
  const base = Array.isArray(existingLog) ? existingLog : [];
  const gameId = normId(rawInput.gameId ?? rawInput.bdlGameId ?? rawInput.nbaGameId);
  const playerId = normId(rawInput.playerId ?? rawInput.bdlPlayerId ?? rawInput.nbaPlayerId);
  const stat = normStat(rawInput.stat);
  const valueNum = Number(rawInput.value);
  const source = String(rawInput.source || '').trim().toLowerCase();
  const sourceTimestamp = typeof rawInput.sourceTimestamp === 'string' ? rawInput.sourceTimestamp : null;
  const sourceTsMs = toTimestampMs(rawInput.sourceTimestamp);
  const sequenceVersion = Number.isFinite(Number(rawInput.sequenceVersion)) ? Number(rawInput.sequenceVersion) : null;

  const entry = Object.freeze({
    eventId: normId(rawInput.eventId) || `${gameId || 'no-game'}|${playerId || 'no-player'}|${stat || 'unsupported'}|${sequenceVersion ?? 'na'}|${source || 'unknown'}|${Number.isFinite(valueNum) ? valueNum : 'na'}`,
    providerRevisionId: normId(rawInput.providerRevisionId),
    gameId,
    gameDate: normId(rawInput.gameDate),
    playerId,
    playerName: normId(rawInput.playerName) || null,
    stat,
    rawStat: normId(rawInput.stat),
    value: Number.isFinite(valueNum) && valueNum >= 0 ? valueNum : null,
    source: source || null,
    sourceVerified: VERIFIED_STAT_SOURCES.has(source) || rawInput.nbaOfficialVerified === true,
    nbaOfficialFinal: rawInput.nbaOfficialFinal === true || source === 'nba_official_final_box',
    sourceTimestamp,
    sourceTsMs,
    ingestedAt: typeof rawInput.ingestedAt === 'string' ? rawInput.ingestedAt : null,
    quarter: Number.isInteger(Number(rawInput.quarter)) ? Number(rawInput.quarter) : null,
    sequenceVersion,
    propLine: Number.isFinite(Number(rawInput.propLine)) ? Number(rawInput.propLine) : null,
    finalOutcome: rawInput.finalOutcome ? String(rawInput.finalOutcome).toLowerCase() : null,
  });

  return Object.freeze([...base, entry]);
}

function formatRemovalBreakdown(netReb, netAst) {
  const parts = [];
  if (netReb > 0) parts.push(`−${netReb} REB`);
  if (netAst > 0) parts.push(`−${netAst} AST`);
  return parts.length ? parts.join(' / ') : '0 confirmed net removals';
}

/**
 * Reconciles sequential append-only observations for a single (gameId, playerId, stat).
 * Rejects stale/out-of-order feeds, collapses exact duplicates, flags conflicting sources,
 * and computes UNIQUE confirmed net removals (never sums repeated oscillation dips).
 */
export function reconcileStatSeries(observations = []) {
  const timeline = [];
  const seenExact = new Set();

  let highestSeq = -Infinity;
  let latestTsMs = -Infinity;
  let accepted = [];
  let conflictDetected = false;
  let staleOrOutOfOrderCount = 0;
  let duplicateCount = 0;

  for (const obs of observations) {
    if (!obs || !obs.gameId || !obs.playerId || !VEGAS_WATCHER_ALLOWED_STATS.has(obs.stat) || obs.value === null) {
      timeline.push({ ...obs, status: 'ignored_invalid_or_unsupported' });
      continue;
    }

    const dupKey = `${obs.gameId}|${obs.playerId}|${obs.stat}|${obs.sequenceVersion ?? 'na'}|${obs.value}|${obs.source || ''}|${obs.sourceTimestamp || ''}|${obs.nbaOfficialFinal ? '1' : '0'}`;
    if (seenExact.has(dupKey)) {
      duplicateCount += 1;
      timeline.push({ ...obs, status: 'deduped_duplicate' });
      continue;
    }
    seenExact.add(dupKey);

    // Check stale / out-of-order sequenceVersion or sourceTimestamp
    const isSeqStale = obs.sequenceVersion !== null && highestSeq > -Infinity && obs.sequenceVersion < highestSeq;
    const isTsStale = obs.sourceTsMs !== null && latestTsMs > -Infinity && obs.sourceTsMs < latestTsMs && (obs.sequenceVersion === null || obs.sequenceVersion <= highestSeq);

    if (isSeqStale || isTsStale) {
      staleOrOutOfOrderCount += 1;
      timeline.push({ ...obs, status: 'ignored_stale_or_out_of_order' });
      continue;
    }

    // Check conflicting sources at identical sequenceVersion (or competing official finals)
    const sameRev = obs.sequenceVersion !== null
      ? accepted.find(a => a.sequenceVersion === obs.sequenceVersion && a.value !== obs.value && a.source !== obs.source)
      : null;
    const competingFinal = obs.nbaOfficialFinal
      ? accepted.find(a => a.nbaOfficialFinal && a.value !== obs.value)
      : null;

    if (sameRev || competingFinal) {
      conflictDetected = true;
      timeline.push({ ...obs, status: 'unverified_conflict' });
      continue;
    }

    if (obs.sequenceVersion !== null && obs.sequenceVersion > highestSeq) highestSeq = obs.sequenceVersion;
    if (obs.sourceTsMs !== null && obs.sourceTsMs > latestTsMs) latestTsMs = obs.sourceTsMs;

    const prev = accepted.length ? accepted[accepted.length - 1] : null;
    const delta = prev ? obs.value - prev.value : 0;
    const record = { ...obs, delta, status: 'accepted' };
    accepted.push(record);
    timeline.push(record);
  }

  if (accepted.length === 0) {
    return {
      state: VEGAS_WATCHER_STATES.NO_DATA,
      peakValue: null,
      currentValue: null,
      netRemoved: 0,
      provisionalDipDetected: false,
      watchEvents: [],
      timeline,
      staleOrOutOfOrderCount,
      duplicateCount,
      conflictDetected,
      watchKey: null,
    };
  }

  let peakValue = -Infinity;
  const watchEvents = [];
  for (let i = 0; i < accepted.length; i += 1) {
    const cur = accepted[i];
    if (cur.value > peakValue) peakValue = cur.value;
    if (cur.delta < 0 && cur.sourceVerified) {
      const prev = accepted[i - 1];
      watchEvents.push({
        watchKey: `${cur.gameId}|${cur.playerId}|${cur.stat}|${prev?.sequenceVersion ?? i - 1}->${cur.sequenceVersion ?? i}`,
        gameId: cur.gameId,
        playerId: cur.playerId,
        playerName: cur.playerName,
        stat: cur.stat,
        fromValue: prev?.value ?? null,
        toValue: cur.value,
        delta: cur.delta,
        quarter: cur.quarter,
        source: cur.source,
        sourceTimestamp: cur.sourceTimestamp,
        originalPropLine: cur.propLine,
        currentObservedValue: cur.value,
        provisional: !cur.nbaOfficialFinal,
        label: 'PROVISIONAL / UNDER REVIEW',
      });
    }
  }

  const latest = accepted[accepted.length - 1];
  const hasDip = watchEvents.length > 0;
  const rawNetDrop = Math.max(0, peakValue - latest.value);

  let state = VEGAS_WATCHER_STATES.NO_DATA;
  let netRemoved = 0;

  if (conflictDetected) {
    state = VEGAS_WATCHER_STATES.UNVERIFIED_CONFLICT;
    netRemoved = 0;
  } else if (hasDip && rawNetDrop === 0) {
    state = VEGAS_WATCHER_STATES.RESOLVED_RESTORED;
    netRemoved = 0;
  } else if (hasDip && rawNetDrop > 0 && latest.nbaOfficialFinal && latest.sourceVerified) {
    state = VEGAS_WATCHER_STATES.CONFIRMED_CORRECTION;
    netRemoved = rawNetDrop;
  } else if (hasDip && rawNetDrop > 0) {
    state = VEGAS_WATCHER_STATES.PENDING_WATCH;
    netRemoved = 0; // Provisional only — NOT counted as confirmed removal until verified final!
  }

  const propLine = latest.propLine ?? accepted.find(a => a.propLine !== null)?.propLine ?? null;
  const finalOutcome = latest.finalOutcome ?? accepted.find(a => a.finalOutcome !== null)?.finalOutcome ?? null;
  const isMissAfterConfirmed = state === VEGAS_WATCHER_STATES.CONFIRMED_CORRECTION && finalOutcome === 'miss';
  const counterfactualValue = isMissAfterConfirmed ? latest.value + netRemoved : null;
  const counterfactual = isMissAfterConfirmed && propLine !== null
    ? {
        counterfactual: true,
        originalPropLine: propLine,
        officialFinalValue: latest.value,
        valueIfRemovedRemained: counterfactualValue,
        wouldHaveClearedIfRemovedRemained: counterfactualValue > propLine,
        note: 'Counterfactual only — official MISS grade is unchanged and this does not imply betting-market interference.',
      }
    : null;

  return {
    gameId: latest.gameId,
    gameDate: latest.gameDate,
    playerId: latest.playerId,
    playerName: latest.playerName,
    stat: latest.stat,
    state,
    peakValue,
    currentValue: latest.value,
    netRemoved,
    provisionalDipDetected: hasDip,
    watchEvents,
    timeline,
    propLine,
    finalOutcome,
    counterfactual,
    staleOrOutOfOrderCount,
    duplicateCount,
    conflictDetected,
    watchKey: hasDip ? watchEvents[watchEvents.length - 1].watchKey : null,
  };
}

/**
 * Evaluates all append-only observations across games/players/stats (REB & AST only),
 * supports optional dateFilter (YYYY-MM-DD), aggregates UNIQUE confirmed net removals
 * per (gameId, playerId), and flags 4+ (configurable) verified net removals.
 */
export function summarizeVegasWatcher(observations = [], { dateFilter = null, threshold = VEGAS_WATCHER_DEFAULT_THRESHOLD } = {}) {
  const minRemovals = Number.isFinite(Number(threshold)) && Number(threshold) > 0
    ? Number(threshold)
    : VEGAS_WATCHER_DEFAULT_THRESHOLD;

  const filtered = dateFilter
    ? observations.filter(o => o?.gameDate === dateFilter)
    : observations;

  const bySeries = new Map();
  for (const obs of filtered) {
    if (!obs?.gameId || !obs?.playerId || !VEGAS_WATCHER_ALLOWED_STATS.has(obs.stat)) continue;
    const key = `${obs.gameId}|${obs.playerId}|${obs.stat}`;
    if (!bySeries.has(key)) bySeries.set(key, []);
    bySeries.get(key).push(obs);
  }

  const seriesResults = [];
  const byPlayerGameMap = new Map();

  const counts = {
    pendingWatchCount: 0,
    confirmedCount: 0,
    resolvedRestoredCount: 0,
    unverifiedConflictCount: 0,
    noDataCount: 0,
    flaggedThresholdCount: 0,
  };

  for (const [, list] of bySeries) {
    const res = reconcileStatSeries(list);
    seriesResults.push(res);

    if (res.state === VEGAS_WATCHER_STATES.PENDING_WATCH) counts.pendingWatchCount += 1;
    else if (res.state === VEGAS_WATCHER_STATES.CONFIRMED_CORRECTION) counts.confirmedCount += 1;
    else if (res.state === VEGAS_WATCHER_STATES.RESOLVED_RESTORED) counts.resolvedRestoredCount += 1;
    else if (res.state === VEGAS_WATCHER_STATES.UNVERIFIED_CONFLICT) counts.unverifiedConflictCount += 1;
    else counts.noDataCount += 1;

    const pgKey = `${res.gameId}|${res.playerId}`;
    if (!byPlayerGameMap.has(pgKey)) {
      byPlayerGameMap.set(pgKey, {
        gameId: res.gameId,
        gameDate: res.gameDate,
        playerId: res.playerId,
        playerName: res.playerName,
        netRebRemoved: 0,
        netAstRemoved: 0,
        totalConfirmedNetRemoved: 0,
        breakdownLabel: '',
        verifiedCorrectionStamp: false,
        stats: {},
        finalOutcomes: {},
      });
    }
    const pg = byPlayerGameMap.get(pgKey);
    pg.stats[res.stat] = res;
    if (res.finalOutcome) pg.finalOutcomes[res.stat] = res.finalOutcome;
    if (res.stat === 'reb') pg.netRebRemoved += res.netRemoved;
    if (res.stat === 'ast') pg.netAstRemoved += res.netRemoved;
    pg.totalConfirmedNetRemoved = pg.netRebRemoved + pg.netAstRemoved;
    pg.breakdownLabel = formatRemovalBreakdown(pg.netRebRemoved, pg.netAstRemoved);
    pg.verifiedCorrectionStamp = pg.totalConfirmedNetRemoved >= minRemovals;
  }

  const byPlayerGame = [...byPlayerGameMap.values()];
  counts.flaggedThresholdCount = byPlayerGame.filter(pg => pg.verifiedCorrectionStamp).length;

  return {
    title: VEGAS_WATCHER_TITLE,
    disclaimer: VEGAS_WATCHER_DISCLAIMER,
    dateFilter: dateFilter || null,
    threshold: minRemovals,
    counts,
    seriesResults,
    byPlayerGame,
  };
}

/**
 * Generates opt-in, source-verified, deduplicated alerts ONLY (never auto bets).
 * Returns [] when optIn !== true. Never re-emits unchanged alertKeys.
 */
export function buildOptInAlerts(summary, { optIn = false, alreadySentKeys = new Set() } = {}) {
  if (optIn !== true || !summary || !Array.isArray(summary.seriesResults)) return [];
  const sent = new Set(alreadySentKeys);
  const alerts = [];

  for (const s of summary.seriesResults) {
    if (s.state !== VEGAS_WATCHER_STATES.PENDING_WATCH && s.state !== VEGAS_WATCHER_STATES.CONFIRMED_CORRECTION) {
      continue;
    }
    const alertKey = `${s.state}|${s.watchKey || `${s.gameId}|${s.playerId}|${s.stat}`}`;
    if (sent.has(alertKey)) continue;
    sent.add(alertKey);

    alerts.push({
      alertKey,
      gameId: s.gameId,
      playerId: s.playerId,
      playerName: s.playerName,
      stat: s.stat.toUpperCase(),
      state: s.state,
      provisional: s.state === VEGAS_WATCHER_STATES.PENDING_WATCH,
      netRemoved: s.netRemoved,
      currentValue: s.currentValue,
      autoBetPlaced: false,
      disclaimer: VEGAS_WATCHER_DISCLAIMER,
    });
  }

  return alerts;
}
