// COURT KINGZ — Pregame Top-Group Pinning Rules & Postgame Prop Scorecard Snapshot/Grading Engine
// Pure module (zero I/O) shared by Pregame board, server snapshot freezer, Postgame Prop Scorecard UI, and tests.
// Never changes the 0–100 scoring formula, never invents a score cutoff or win probability,
// never recalculates scores after tip-off, never duplicates entries on refresh, and never backfills missing snapshots.

import { combineKingProps, kingPropRows, kingV3PropRows, king3PMPropRows } from './king-props.mjs';
import { ckMarketMeta, normalizeCkMarket, rankCourtKingsBoard } from './scoring.mjs';

export const POINTS_BASED_MARKETS = Object.freeze(
  new Set(['pts', 'pr', 'pa', 'pra', 'fg3m', 'fgm'])
);

export function isPointsBasedMarket(market) {
  const norm = normalizeCkMarket(market) || String(market || '').toLowerCase().trim();
  return POINTS_BASED_MARKETS.has(norm);
}

const validRank = r => typeof r === 'number' && Number.isFinite(r) && r >= 1 && r <= 30;
const round1 = v => Math.round(v * 10) / 10;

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

function stableTieBreak(a, b) {
  return String(a?.id || a?.snapshotKey || '').localeCompare(String(b?.id || b?.snapshotKey || ''));
}

export const TOP_PROP_MIN_SCORE = 60; // the score must be over this
// Saved with each new frozen result. Entries without it were frozen under the earlier Elite rule.
export const ELITE_RULE_VERSION = 'two-greens-l5-over-60-2026-12-25';
export const TOP_PROP_MIN_L5_PCT = 70;

/**
 * Evaluates Last 5 appearances hit rate for Top Prop "in form" qualification.
 * Requires >= 70% hit rate (e.g. 4/5 = 80%, 5/5 = 100%, 3/4 = 75%, 3/3 = 100%)
 * over at least 3 decided appearances (pushes excluded). Missing or stale data fails closed.
 */
export function evaluateLast5Form(row, { stale = false } = {}) {
  if (stale || !row || typeof row !== 'object') {
    return { available: false, inForm: false, hitPct: null, hits: 0, misses: 0, pushes: 0, decisions: 0 };
  }
  const side = row.side === 'under' ? 'under' : 'over';
  const line = typeof row.line === 'number' ? row.line : Number(row.line);

  if (Array.isArray(row.logs) && row.logs.length > 0) {
    const last5 = row.logs.slice(0, 5);
    let hits = 0;
    let misses = 0;
    let pushes = 0;
    for (const g of last5) {
      if (!g || typeof g !== 'object') continue;
      if (g.outcome === 'hit') {
        hits++;
      } else if (g.outcome === 'miss') {
        misses++;
      } else if (g.outcome === 'push') {
        pushes++;
      } else if (typeof g.stat === 'number' && Number.isFinite(g.stat) && Number.isFinite(line)) {
        if (g.stat === line) pushes++;
        else if ((side === 'over' && g.stat > line) || (side === 'under' && g.stat < line)) hits++;
        else misses++;
      }
    }
    const decisions = hits + misses;
    if (decisions < 3) {
      return { available: false, inForm: false, hitPct: null, hits, misses, pushes, decisions };
    }
    const ratio = hits / decisions;
    return {
      available: true,
      inForm: ratio * 100 >= TOP_PROP_MIN_L5_PCT,
      hitPct: round1(ratio * 100),
      hits,
      misses,
      pushes,
      decisions,
    };
  }

  if (Number.isInteger(row.l5Hits) && Number.isInteger(row.l5Misses) && row.l5Hits >= 0 && row.l5Misses >= 0) {
    const decisions = row.l5Hits + row.l5Misses;
    if (decisions < 3) {
      return { available: false, inForm: false, hitPct: null, hits: row.l5Hits, misses: row.l5Misses, pushes: 0, decisions };
    }
    const ratio = row.l5Hits / decisions;
    return {
      available: true,
      inForm: ratio * 100 >= TOP_PROP_MIN_L5_PCT,
      hitPct: round1(ratio * 100),
      hits: row.l5Hits,
      misses: row.l5Misses,
      pushes: 0,
      decisions,
    };
  }

  if (typeof row.l5HitPct === 'number' && Number.isFinite(row.l5HitPct)) {
    return {
      available: true,
      inForm: row.l5HitPct >= TOP_PROP_MIN_L5_PCT,
      hitPct: round1(row.l5HitPct),
      hits: null,
      misses: null,
      pushes: null,
      decisions: null,
    };
  }

  return { available: false, inForm: false, hitPct: null, hits: 0, misses: 0, pushes: 0, decisions: 0 };
}

/**
 * Elite Props (owner rule, 25 Dec 2026): any two greens out of Matchup, Shot Zones and Pace, plus a score over 60.
 * - Shot Zones only exist for points-based markets, so other markets need green Matchup and green Pace.
 * - Rank comes from pace, so it is recorded but never counted as a second green.
 * - Last 5 is recorded for display and is no longer a requirement.
 * - Missing or stale evidence never counts as green.
 */
// Owner rule, 26 Dec 2026: Elite Props, the 3PM Signal and the A+R Signal need a player averaging 27 or more minutes a game.
// King, Queen, Rebound, Steal and Block keep their own locked 28, which is already stricter.
export const MIN_SEASON_MPG = 27;
/** Season average before the game. Without the season table, the average of the recent games on the card. null = unknown. */
export function averageMinutes(row) {
  for (const v of [row?.nbaStats?.seasonMpg, row?.seasonMpg]) if (typeof v === 'number' && Number.isFinite(v)) return v;
  const mins = (Array.isArray(row?.logs) ? row.logs : []).slice(0, 10).map(g => g?.minutes ?? g?.min).filter(m => typeof m === 'number' && Number.isFinite(m) && m > 0);
  return mins.length >= 3 ? mins.reduce((a, b) => a + b, 0) / mins.length : null;
}

export function evaluateTopGroupQualification(row, { includePace = true, slateStale = false } = {}) {
  if (!row || typeof row !== 'object') {
    return {
      qualifies: false,
      ruleFamily: 'other',
      pointsBased: false,
      matchupGreen: false,
      shotZonesGreen: false,
      rankGreen: false,
      paceGreen: false,
      scoreHigh: false,
      l5InForm: false,
      l5HitPct: null,
      l5Hits: 0,
      l5Decisions: 0,
      passedChecks: [],
    };
  }

  const market = normalizeCkMarket(row.market) || String(row.market || '').toLowerCase().trim();
  const pointsBased = isPointsBasedMarket(market);
  const b = row.breakdown || {};
  const rowStale = Boolean(slateStale || row.stale === true);

  const matchupStale = Boolean(rowStale || row.matchupStale === true || row.dvpStale === true);
  const zonesStale = Boolean(rowStale || row.zonesStale === true || row.shotZonesStale === true);
  const rankStale = Boolean(rowStale || row.rankStale === true || row.paceStale === true);
  const paceStale = Boolean(rowStale || row.paceStale === true);

  // Existing green Matchup indicator: valid 1..30 dvpRank, defenseAvailable, defensePts > 0 for exact side
  const matchupGreen = Boolean(
    !matchupStale &&
      validRank(row.dvpRank) &&
      b.defenseAvailable === true &&
      typeof b.defensePts === 'number' &&
      b.defensePts > 0
  );

  // Existing green Shot Zones indicator: not skipped, zonesAvailable, zonePts > 0.05 for exact market & side
  const shotZonesGreen = Boolean(
    !zonesStale &&
      b.zonesSkipped !== true &&
      b.zonesAvailable === true &&
      typeof b.zonePts === 'number' &&
      b.zonePts > 0.05
  );

  // Existing green Rank indicator (Rank Δ ↑ N): positive integer rankDelta backed by verified pace comparison
  const rankGreen = Boolean(
    !rankStale &&
      includePace !== false &&
      b.paceAvailable === true &&
      Number.isInteger(row.rankDelta) &&
      row.rankDelta > 0
  );

  const paceGreen = Boolean(
    !paceStale &&
      b.paceAvailable === true &&
      typeof b.pacePts === 'number' &&
      b.pacePts > 0.05
  );

  // Score requirement: over 60
  const scoreVal = typeof row.rawScore === 'number' && Number.isFinite(row.rawScore)
    ? row.rawScore
    : Number(row.score);
  const scoreHigh = Boolean(!rowStale && Number.isFinite(scoreVal) && scoreVal > TOP_PROP_MIN_SCORE);

  // Last 5 at 70% of decided games (at least 3) is required again (owner, 25 Dec 2026); the signals run through Elite so they inherit it.
  const l5 = evaluateLast5Form(row, { stale: rowStale });
  const l5InForm = Boolean(l5.inForm);

  const greens = [matchupGreen, pointsBased && shotZonesGreen, includePace !== false && paceGreen].filter(Boolean).length;
  const seasonMpg = averageMinutes(row);
  const minutesOk = seasonMpg !== null && seasonMpg >= MIN_SEASON_MPG;
  const qualifies = greens >= 2 && scoreHigh && l5InForm && minutesOk;
  const passedChecks = [];
  if (matchupGreen) passedChecks.push('Green Matchup');
  if (pointsBased && shotZonesGreen) passedChecks.push('Green Shot Zones');
  if (includePace !== false && paceGreen) passedChecks.push('Green Pace');
  if (scoreHigh) passedChecks.push('Score over 60');
  if (l5InForm) {
    passedChecks.push(
      typeof l5.hits === 'number' && typeof l5.decisions === 'number' && l5.decisions > 0
        ? `L5 ${Math.round(l5.hitPct)}% (${l5.hits}/${l5.decisions})`
        : `L5 ${Math.round(l5.hitPct)}%`
    );
  }

  return {
    qualifies,
    ruleFamily: pointsBased ? 'points' : 'other',
    pointsBased,
    matchupGreen,
    shotZonesGreen,
    rankGreen,
    paceGreen,
    scoreHigh,
    l5InForm,
    l5HitPct: l5.hitPct,
    l5Hits: l5.hits,
    l5Decisions: l5.decisions,
    seasonMpg,
    minutesOk,
    passedChecks,
  };
}

/**
 * Pins qualifying props above the rest by default, ordered highest existing score first,
 * while keeping all remaining props visible below (also ordered highest existing score first).
 */
export function partitionPregameTopGroup(rankedRows, { includePace = true, slateStale = false, pinByDefault = true } = {}) {
  const list = Array.isArray(rankedRows) ? rankedRows : [];
  const annotated = list.map(row => {
    const topGroup = evaluateTopGroupQualification(row, { includePace, slateStale });
    return {
      ...row,
      isPinnedTopGroup: Boolean(topGroup.qualifies),
      topGroup,
    };
  });

  if (!pinByDefault) {
    return {
      pinned: annotated.filter(r => r.isPinnedTopGroup),
      remaining: annotated.filter(r => !r.isPinnedTopGroup),
      ordered: annotated,
    };
  }

  const byHighestScoreFirst = (a, b) => {
    const sa = typeof a.rawScore === 'number' ? a.rawScore : Number(a.score) || 0;
    const sb = typeof b.rawScore === 'number' ? b.rawScore : Number(b.score) || 0;
    return sb - sa || stableTieBreak(a, b);
  };

  const pinned = annotated.filter(r => r.isPinnedTopGroup).sort(byHighestScoreFirst);
  const remaining = annotated.filter(r => !r.isPinnedTopGroup).sort(byHighestScoreFirst);
  const ordered = [...pinned, ...remaining].map((row, index) => ({
    ...row,
    pinnedOrder: index + 1,
  }));

  return { pinned, remaining, ordered };
}

// The best qualifying line is chosen before view/search filters so hiding it cannot promote an alternate.
const kingScore = r => Number.isFinite(r.rawScore) ? r.rawScore : r.score;
export function compareKing(a, b) {
  return kingScore(b) - kingScore(a)
    || String(a.side).localeCompare(String(b.side))
    || (a.side === 'under' ? b.line - a.line : a.line - b.line)
    || stableTieBreak(a, b);
}
export function pinKingSignal(rows, ids) {
  const kings = [], rest = [];
  for (const row of rows) {
    if (row.side === "over" && row.market === "pts" && !row.isAltLine && !row.isQueenAltLine && row.selectionKind !== "alt" && ids.has(row.id)) kings.push({ ...row, isKingSignal: true });
    else rest.push(row.isKingSignal ? { ...row, isKingSignal: false } : row);
  }
  return kings.sort(compareKing).concat(rest);
}

export function buildScorecardSnapshotKey(row) {
  const gameKey = String(row?.gameKey || row?.game || '').trim().toUpperCase();
  const playerKey = row?.playerKey || cleanPlayerKey(row?.player || '');
  const market = normalizeCkMarket(row?.market) || String(row?.market || '').toLowerCase().trim();
  const side = row?.side === 'under' ? 'under' : 'over';
  const line = typeof row?.line === 'number' ? row.line : Number(row?.line);
  return `${gameKey}|${playerKey}|${market}|${side}|${line}`;
}

export function formatEtSlateDate(ms = Date.now()) {
  const d = new Date(ms);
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
 * Freezes qualifying props strictly BEFORE tip-off into an existing scorecard store document.
 *
 * Invariants:
 * 1. Never freezes or backfills any prop whose game has reached/passed tip-off (nowMs >= tipMs or gameState !== 'pre').
 * 2. Never mutates or recalculates `originalScore`, `line`, `side`, or `passedChecks` of an already-frozen game after tip-off.
 * 3. Deduplicates deterministically by `snapshotKey` so repeated refreshes never duplicate entries.
 */
const SIGNAL_ORDER = Object.freeze(['King', 'Queen', 'Rebound', 'Steal', 'Block']);
const SIGNAL_TITLE = Object.freeze({
  King: 'King Props',
  Queen: 'Queen Alt Lines',
  Rebound: 'Rebound Signal',
  Steal: 'Steal Signal',
  Block: 'Block Signal',
});

function isPublicPropSource(source) {
  return ["Today's Props", 'DraftKings Live Slate', 'BALLDONTLIE'].includes(source) || /^Live Slate · [A-Za-z0-9 _-]+$/.test(source || '');
}

export function freezePregameQualifyingProps({
  existingStore = null,
  slate = null,
  signalEvaluation = null,
  nowMs = Date.now(),
  gameStatesByKey = null, // optional Map<gameKey, 'pre' | 'in' | 'post'>
} = {}) {
  // Independent King snapshots never enter the Elite denominator. Carry frozen
  // picks across outages, never synthesize a historical pick from a box score.
  const savedKings = Array.isArray(existingStore?.kingEntries) ? existingStore.kingEntries : [];
  const savedKing3PM = Array.isArray(existingStore?.king3PMEntries) ? existingStore.king3PMEntries : [];
  const savedKingV3 = Array.isArray(existingStore?.kingV3Entries) ? existingStore.kingV3Entries : [];
  const prevEntries = Array.isArray(existingStore?.entries) ? existingStore.entries : [];
  const entriesByKey = new Map();
  for (const entry of prevEntries) {
    if (entry && typeof entry.snapshotKey === 'string' && String(entry.side || '').toLowerCase() !== 'under') {
      entriesByKey.set(entry.snapshotKey, entry);
    }
  }

  const missingSnapshotGames = new Set(Array.isArray(existingStore?.missingSnapshotGames) ? existingStore.missingSnapshotGames : []);

  if (!slate || slate.stale === true || !Array.isArray(slate.props) || !slate.props.length) {
    return {
      slateDate: existingStore?.slateDate || formatEtSlateDate(nowMs),
      updatedAt: existingStore?.updatedAt || new Date(nowMs).toISOString(),
      signalsEvaluated: Boolean(existingStore?.signalsEvaluated),
      ...(savedKings.length ? { kingEntries: savedKings } : {}),
      ...(savedKing3PM.length ? { king3PMEntries:savedKing3PM } : {}),
      ...(savedKingV3.length ? { kingV3Entries:savedKingV3 } : {}),
      entries: sortScorecardEntries([...entriesByKey.values()]),
      missingSnapshotGames: [...missingSnapshotGames],
    };
  }

  const legacy = signalEvaluation?.idsBySignal?.get('King');
  const legacyKings = legacy ? slate.props.filter(r => r && (legacy.has(r.id) || legacy.has(buildScorecardSnapshotKey(r)))) : [];
  const originalKings = new Set(legacyKings);
  const chosen = combineKingProps(legacyKings, kingPropRows(slate, nowMs));
  const extra = new Map(savedKings.map(r => [r.snapshotKey, r]));
  for (const r of chosen) {
    if (r.market !== 'pts' || r.side !== 'over' || !Number.isFinite(r.line) ||
        r.status === 'Out' || r.stale || r.oddsStale || r.isAltLine || r.isQueenAltLine || r.selectionKind === 'alt' ||
        !(Date.parse(r.tipISO) > nowMs)) continue;
    const gameKey = String(r.gameKey || r.game || '').trim().toUpperCase();
    const phase = gameStatesByKey?.get(gameKey) || r.gameState;
    if (!gameKey || (phase && phase !== 'pre')) continue;
    const key = buildScorecardSnapshotKey(r);
    if (extra.has(key)) continue;
    const rule = originalKings.has(r) ? 'original' : slate.kingProps?.rules?.[r.id];
    extra.set(key, {
      ...(rule ? { kingRule: rule } : {}),
      snapshotKey: key, id: r.id || key, frozenAt: new Date(nowMs).toISOString(), tipISO: r.tipISO,
      gameKey, game: r.game || gameKey, espnGameId: r.espnGameId || null,
      espnPlayerId: r.espnPlayerId || null, player: r.player, playerKey: r.playerKey || cleanPlayerKey(r.player),
      team: r.team, opp: r.opp, market: 'pts', marketLabel: 'Points', side: r.side, line: r.line,
      signalsEvaluated: true, signals: ['King'], publicSettledEligible: false,
      originalScore: r.score ?? null, originalRawScore: r.rawScore ?? null,
    });
  }

  // The same quote can be counted by two methods. Preserve the first
  // observation for each method without changing the existing King ledger.
  function independent(saved, batch, select, prefix, stamp) {
    const result = new Map(saved.map(r=>[r.snapshotKey,r]));
    const freezeMs = Math.max(nowMs, Number(batch?.evaluatedAt) || nowMs);
    for (const r of select(slate,freezeMs)) {
      const gameKey = String(r.gameKey || r.game || '').trim().toUpperCase();
      const phase=gameStatesByKey?.get(gameKey) || r.gameState;
      if (!gameKey || (phase && phase!=='pre') || !r.espnGameId || !r.espnPlayerId) continue;
      const key=prefix+':'+[r.espnGameId,r.espnPlayerId,r.market,r.side,r.line].join('|');
      if (result.has(key)) continue;
      result.set(key,{snapshotKey:key,id:r.id || key,frozenAt:new Date(freezeMs).toISOString(),tipISO:r.tipISO,
        gameKey,game:r.game || gameKey,espnGameId:r.espnGameId,espnPlayerId:r.espnPlayerId,
        player:r.player,playerKey:r.playerKey || cleanPlayerKey(r.player),team:r.team,opp:r.opp,
        market:r.market,marketLabel:r.market==='pts'?'Points':'3-pointers made',side:'over',line:r.line,
        ...stamp,publicSettledEligible:false,originalScore:r.score ?? null,originalRawScore:r.rawScore ?? null});
    }
    return [...result.values()];
  }
  const points=independent(savedKingV3,slate.kingProps?.v3,kingV3PropRows,'king-v3',{kingV3Stamp:'King V3'});
  const threes=independent(savedKing3PM,slate.kingProps?.threePm,king3PMPropRows,'king-3pm',{king3PMStamp:'King 3PM'});
  // Freeze Over qualifying props only (Unders are excluded from frozen pre-tip snapshots)
  const overRanked = rankCourtKingsBoard(slate.props, {
    includePace: true,
    paceWindow: 10,
    side: 'Over',
    market: 'all',
  });
  const allRanked = overRanked.filter(row => String(row?.side || '').toLowerCase() !== 'under');

  // Track which games already have at least one pre-tip frozen entry
  const frozenGames = new Set([...extra.values()].map(r => r.gameKey));
  for (const e of entriesByKey.values()) {
    if (e.gameKey) frozenGames.add(e.gameKey);
  }

  let sawPreTipSignalEval = Boolean(existingStore?.signalsEvaluated);

  for (const ranked of allRanked) {
    const known = signalEvaluation?.mpgById?.get(ranked.id);
    const row = typeof known === 'number' ? { ...ranked, seasonMpg: known } : ranked;
    const gameKey = String(row.gameKey || row.game || '').trim().toUpperCase();
    const tipMs = row.tipISO ? Date.parse(row.tipISO) : NaN;
    const explicitState = gameStatesByKey instanceof Map ? gameStatesByKey.get(gameKey) : row.gameState;
    const hasStartedOrFinished =
      (explicitState && explicitState !== 'pre') ||
      !Number.isFinite(tipMs) ||
      nowMs >= tipMs;

    if (hasStartedOrFinished) {
      // Never backfill missing snapshots or recalculate after tip-off!
      if (gameKey && !frozenGames.has(gameKey)) {
        missingSnapshotGames.add(gameKey);
      }
      continue;
    }

    const qual = evaluateTopGroupQualification(row, { includePace: true, slateStale: false });
    const snapKey = buildScorecardSnapshotKey(row);

    if (!qual.qualifies) {
      // If a prop had been tentatively captured earlier pre-tip and no longer qualifies BEFORE tip-off,
      // remove it only while the game is still strictly pre-tip.
      const existing = entriesByKey.get(snapKey);
      // A stats outage (minutes unknown) never drops a prop that was already saved.
      if (existing && qual.seasonMpg !== null) {
        const exTip = existing.tipISO ? Date.parse(existing.tipISO) : NaN;
        if (Number.isFinite(exTip) && nowMs < exTip) {
          entriesByKey.delete(snapKey);
        }
      }
      continue;
    }

    const priorEntry = entriesByKey.get(snapKey);
    let signalsEvaluated = false;
    let signals = [];
    let queenAltLine = row.queenAltLine || priorEntry?.queenAltLine || null;
    let queenRule = priorEntry?.queenRule || null;
    let queenQuoteCapturedAt = priorEntry?.queenQuoteCapturedAt || null;

    if (signalEvaluation?.evaluated === true && signalEvaluation.idsBySignal instanceof Map) {
      signalsEvaluated = true;
      sawPreTipSignalEval = true;
      signals = SIGNAL_ORDER.filter(sig => {
        const set = signalEvaluation.idsBySignal.get(sig);
        return set?.has(row.id) || set?.has(snapKey);
      });
      const evalAlt =
        (row.id && signalEvaluation.queenAltByPropId?.get(row.id)) ||
        signalEvaluation.queenAltByPropId?.get(snapKey) ||
        null;
      if (evalAlt) queenAltLine = evalAlt;
      queenRule = signals.includes('Queen') ? signalEvaluation.queenRule || null : null;
      queenQuoteCapturedAt = queenRule && queenAltLine ? new Date(nowMs).toISOString() : null;
    } else if (Array.isArray(row.signals)) {
      signalsEvaluated = row.signalsEvaluated !== false;
      if (signalsEvaluated) sawPreTipSignalEval = true;
      signals = SIGNAL_ORDER.filter(sig => row.signals.includes(sig));
    } else if (priorEntry?.signalsEvaluated === true) {
      signalsEvaluated = true;
      sawPreTipSignalEval = true;
      signals = Array.isArray(priorEntry.signals) ? [...priorEntry.signals] : [];
    }

    const meta = ckMarketMeta(row.market);
    const frozenRecord = {
      snapshotKey: snapKey,
      // Only trusted public-slate sources can be published to the guest results view.
      // Unknown historic entries stay unmarked; the pre-tip-only freeze guard above prevents backfill.
      // Blended rows, privately sourced alt lines, and props once seen privately all stay private.
      publicSettledEligible: priorEntry?.publicSettledEligible !== false && row[Symbol.for('ck.mixedProvenance')] !== true &&
        isPublicPropSource(row.source) && (!queenAltLine || isPublicPropSource(queenAltLine.source)),
      id: row.id || snapKey,
      frozenAt: priorEntry?.frozenAt || new Date(nowMs).toISOString(),
      player: row.player,
      playerKey: row.playerKey || cleanPlayerKey(row.player),
      team: row.team || '',
      opp: row.opp || '',
      position: row.verifiedPosition || row.position || '',
      game: row.game || gameKey,
      gameKey,
      tipISO: row.tipISO,
      espnGameId: row.espnGameId || null,
      espnPlayerId: row.espnPlayerId || null,
      market: row.market,
      marketLabel: meta?.label || row.marketLabel || row.market.toUpperCase(),
      rawMarket: row.rawMarket || row.marketLabel || row.market,
      side: row.side === 'under' ? 'under' : 'over',
      line: row.line,
      originalScore: row.score,
      originalRawScore: row.rawScore,
      seasonMpg: Math.round(qual.seasonMpg * 100) / 100,
      ruleFamily: qual.ruleFamily,
      eliteRule: ELITE_RULE_VERSION,
      passedChecks: qual.passedChecks,
      signalsEvaluated,
      signals,
      ...(signals.includes('King') && (legacy?.has(row.id) || legacy?.has(snapKey)) ? { kingRule: 'original' } : {}),
      queenAltLine,
      ...(queenRule ? { queenRule, queenQuoteCapturedAt } : {}),
      greenIndicators: {
        matchupGreen: qual.matchupGreen,
        shotZonesGreen: qual.shotZonesGreen,
        rankGreen: qual.rankGreen,
        paceGreen: qual.paceGreen,
        l5InForm: qual.l5InForm,
        l5HitPct: qual.l5HitPct,
        l5Hits: qual.l5Hits,
        l5Decisions: qual.l5Decisions,
        dvpRank: row.dvpRank ?? null,
        defenseDisplay: row.breakdown?.defenseDisplay ?? null,
        zoneDisplay: row.breakdown?.zoneDisplay ?? null,
        rankDelta: row.rankDelta ?? 0,
      },
      americanOdds: row.americanOdds || null,
      decimalOdds: row.decimalOdds ?? null,
      bookmaker: row.bookmaker || null,
    };

    entriesByKey.set(snapKey, frozenRecord);
    if (gameKey) {
      frozenGames.add(gameKey);
      missingSnapshotGames.delete(gameKey);
    }
  }

  return {
    slateDate: existingStore?.slateDate || formatEtSlateDate(nowMs),
    updatedAt: new Date(nowMs).toISOString(),
    ...(extra.size ? { kingEntries: [...extra.values()] } : {}),
    ...(points.length ? {kingV3Entries:points} : {}),
    ...(threes.length ? {king3PMEntries:threes} : {}),
    signalsEvaluated: sawPreTipSignalEval,
    entries: sortScorecardEntries([...entriesByKey.values()]),
    missingSnapshotGames: [...missingSnapshotGames],
  };
}

export function extractBoxStatForMarket(market, box) {
  if (!box || typeof box !== 'object') return null;
  const num = k => (typeof box[k] === 'number' && Number.isFinite(box[k]) ? box[k] : null);
  const norm = normalizeCkMarket(market) || String(market || '').toLowerCase().trim();
  switch (norm) {
    case 'pts': return num('pts');
    case 'reb': return num('reb');
    case 'ast': return num('ast');
    case 'fg3m': return num('fg3m');
    case 'fgm': return num('fgm');
    case 'stl': return num('stl');
    case 'blk': return num('blk');
    case 'pra': {
      const p = num('pts'), r = num('reb'), a = num('ast');
      return p !== null && r !== null && a !== null ? p + r + a : null;
    }
    case 'pr': {
      const p = num('pts'), r = num('reb');
      return p !== null && r !== null ? p + r : null;
    }
    case 'pa': {
      const p = num('pts'), a = num('ast');
      return p !== null && a !== null ? p + a : null;
    }
    case 'ra': {
      const r = num('reb'), a = num('ast');
      return r !== null && a !== null ? r + a : null;
    }
    default:
      return null;
  }
}

export function sortScorecardEntries(entries) {
  return [...(Array.isArray(entries) ? entries : [])].sort((a, b) => {
    const sa = typeof a.originalRawScore === 'number' ? a.originalRawScore : Number(a.originalScore) || 0;
    const sb = typeof b.originalRawScore === 'number' ? b.originalRawScore : Number(b.originalScore) || 0;
    return sb - sa || stableTieBreak(a, b);
  });
}

function gradeOneScorecardEntry(entry, finalsByGame, { useQueenAlt = false } = {}) {
  const preservedScore = entry.originalScore;
  const preservedRawScore = entry.originalRawScore;
  const alt = useQueenAlt && entry?.queenAltLine && Number.isFinite(entry.queenAltLine.line) ? entry.queenAltLine : null;
  const targetLine = alt ? alt.line : entry.line;
  const altProps = alt
    ? {
        openingLine: entry.line,
        line: alt.line,
        isQueenAltLine: true,
        queenReductionPct: alt.reductionPct ?? null,
        // Entries saved with a rule version never borrow the regular line's price or book.
        americanOdds: alt.americanOdds || (entry.queenRule ? null : entry.americanOdds) || null,
        decimalOdds: alt.decimalOdds ?? (entry.queenRule ? null : entry.decimalOdds) ?? null,
        bookmaker: alt.bookmaker || (entry.queenRule ? null : entry.bookmaker) || null,
      }
    : {};

  const gameResult =
    (entry.espnGameId && finalsByGame.get(String(entry.espnGameId))) ||
    (entry.gameKey && finalsByGame.get(String(entry.gameKey).toUpperCase())) ||
    null;

  if (!gameResult) {
    return {
      ...entry,
      ...altProps,
      originalScore: preservedScore,
      originalRawScore: preservedRawScore,
      grade: 'pending',
      finalStat: null,
      finalScoreLabel: null,
      gradeNote: 'Awaiting official final',
    };
  }

  if (gameResult.voidedGame === true) {
    return {
      ...entry,
      ...altProps,
      originalScore: preservedScore,
      originalRawScore: preservedRawScore,
      grade: 'void',
      finalStat: null,
      finalScoreLabel: gameResult.finalScoreLabel || 'Postponed / Void',
      gradeNote: 'Game postponed or cancelled',
    };
  }

  if (gameResult.officialFinal !== true) {
    return {
      ...entry,
      ...altProps,
      originalScore: preservedScore,
      originalRawScore: preservedRawScore,
      grade: 'pending',
      finalStat: null,
      finalScoreLabel: gameResult.finalScoreLabel || 'In progress',
      gradeNote: 'Waiting for official final',
    };
  }

  const pKey = entry.playerKey || cleanPlayerKey(entry.player);
  const playerBox =
    (entry.espnPlayerId && gameResult.playersById?.get(String(entry.espnPlayerId))) ||
    gameResult.playersByKey?.get(pKey) ||
    null;

  if (!playerBox || playerBox.didNotPlay === true || playerBox.played === false) {
    return {
      ...entry,
      ...altProps,
      originalScore: preservedScore,
      originalRawScore: preservedRawScore,
      grade: 'void',
      finalStat: null,
      finalScoreLabel: gameResult.finalScoreLabel || 'Official Final',
      gradeNote: 'Did not play (Void)',
    };
  }

  const finalStat = extractBoxStatForMarket(entry.market, playerBox);
  if (finalStat === null) {
    return {
      ...entry,
      ...altProps,
      originalScore: preservedScore,
      originalRawScore: preservedRawScore,
      grade: 'pending',
      finalStat: null,
      finalScoreLabel: gameResult.finalScoreLabel || 'Official Final',
      gradeNote: 'Official stat pending verification',
    };
  }

  let grade = 'miss';
  if (finalStat === targetLine) {
    grade = 'push';
  } else if (
    (entry.side === 'over' && finalStat > targetLine) ||
    (entry.side === 'under' && finalStat < targetLine)
  ) {
    grade = 'hit';
  }

  return {
    ...entry,
    ...altProps,
    originalScore: preservedScore,
    originalRawScore: preservedRawScore,
    grade,
    finalStat,
    minutesPlayed: typeof playerBox.minutes === 'number' ? round1(playerBox.minutes) : null,
    finalScoreLabel: gameResult.finalScoreLabel || 'Official Final',
    gradeNote:
      grade === 'hit'
        ? 'Official Final · Hit'
        : grade === 'miss'
          ? 'Official Final · Miss'
          : 'Official Final · Push',
  };
}

/**
 * Grades a frozen pregame snapshot strictly against official final box scores WITHOUT modifying `originalScore`.
 */
// Pick only among qualified offers. Never collapse different games or stat markets.
export function closestQueenRows(rows) {
  const best = new Map();
  // Compare each posted offer against its own regular line, independent of the outcome.
  const distance = r => Number.isFinite(r.line) && r.line > 0
    ? Math.round(Math.abs(10 * r.queenAltLine.line - 7 * r.line) * 1000) : Infinity;
  const score = r => r.rawScore ?? r.originalRawScore ?? r.score ?? r.originalScore ?? 0;
  for (const r of rows) {
    const player = r.playerKey || cleanPlayerKey(r.player || '') || r.espnPlayerId;
    const game = r.gameKey || r.espnGameId || r.game || r.tipISO;
    const line = r.queenAltLine?.line;
    if (!player || !game || !r.market || !Number.isFinite(line)) { best.set(r, r); continue; }
    const key = JSON.stringify([player, game, normalizeCkMarket(r.market) || r.market]);
    const old = best.get(key);
    if (!old || distance(r) < distance(old) ||
        (distance(r) === distance(old) && (line < old.queenAltLine.line ||
          (line === old.queenAltLine.line && (score(r) > score(old) ||
          (score(r) === score(old) && String(r.id) < String(old.id))))))) best.set(key, r);
  }
  return new Set(best.values());
}

export function gradeScorecardSnapshot(storeDoc, finalsByGame = new Map()) {
  const rawEntries = (Array.isArray(storeDoc?.entries) ? storeDoc.entries : []).filter(
    e => String(e?.side || '').toLowerCase() !== 'under'
  );
  const graded = rawEntries.map(entry => gradeOneScorecardEntry(entry, finalsByGame, { useQueenAlt: false }));
  const orderedAll = sortScorecardEntries(graded);
  const hitsOnly = orderedAll.filter(e => e.grade === 'hit');
  const summary = summarizeScorecard(orderedAll);

  const independent = (storeDoc?.kingEntries || []).filter(e => e?.market === 'pts' && e.side === 'over' &&
    e.signalsEvaluated === true && e.signals?.includes('King') && Date.parse(e.frozenAt) < Date.parse(e.tipISO));
  const evaluatedRaw = rawEntries.filter(e => e?.signalsEvaluated === true);
  const signalsAvailable = rawEntries.length > 0 ? evaluatedRaw.length > 0 : Boolean(storeDoc?.signalsEvaluated === true);
  const signalsBreakdown = {};

  for (const sig of SIGNAL_ORDER) {
    if (!signalsAvailable && !(sig === 'King' && independent.length)) {
      signalsBreakdown[sig] = {
        available: false,
        signal: sig,
        label: SIGNAL_TITLE[sig],
        summary: summarizeScorecard([]),
        hits: [],
        allResults: [],
      };
      continue;
    }
    const requiredMkt =
      sig === 'King' ? 'pts' : sig === 'Rebound' ? 'reb' : sig === 'Steal' ? 'stl' : sig === 'Block' ? 'blk' : null;
    const matchedElite = evaluatedRaw.filter(
      e =>
        Array.isArray(e.signals) &&
        e.signals.includes(sig) &&
        (sig !== 'King' || e.side === 'over') &&
        (!requiredMkt || normalizeCkMarket(e.market) === requiredMkt)
    );
    let matchedRaw = sig === 'King' ? combineKingProps(matchedElite, independent) : matchedElite;
    if (sig === 'Queen') {
      // Choose before grading so the final result never changes the selected offer.
      const keep = closestQueenRows(matchedRaw);
      matchedRaw = matchedRaw.filter(e => keep.has(e));
    }
    const gradedSig = sortScorecardEntries(
      matchedRaw.map(e => gradeOneScorecardEntry(e, finalsByGame, { useQueenAlt: sig === 'Queen' }))
    );
    // Both lines, per signal: Queen is graded on its alt line (the regular line is shown alongside);
    // every other signal is graded on the regular line, with the alt line alongside where a real one was saved.
    const hasAlt = e => Number.isFinite(e?.queenAltLine?.line);
    const regularSummary = sig === 'Queen' ? summarizeScorecard(matchedRaw.map(e => gradeOneScorecardEntry(e, finalsByGame, { useQueenAlt: false }))) : null;
    const altRaw = sig === 'Queen' ? [] : matchedRaw.filter(hasAlt);
    const altSummary = sig === 'Queen' ? null : { ...summarizeScorecard(altRaw.map(e => gradeOneScorecardEntry(e, finalsByGame, { useQueenAlt: true }))), unavailable: matchedRaw.length - altRaw.length };
    signalsBreakdown[sig] = {
      available: true,
      signal: sig,
      label: SIGNAL_TITLE[sig],
      summary: summarizeScorecard(gradedSig),
      ...(regularSummary ? { regularSummary } : {}),
      ...(altSummary ? { altSummary } : {}),
      hits: gradedSig.filter(e => e.grade === 'hit'),
      allResults: gradedSig,
    };
  }

  function independentResults(entries,stampField,label,market) {
    const allResults = sortScorecardEntries((entries || []).filter(r=>r[stampField]===label &&
      r.market===market && r.side==='over' && Date.parse(r.frozenAt)<Date.parse(r.tipISO))
      .map(e=>gradeOneScorecardEntry(e,finalsByGame,{useQueenAlt:false})));
    return allResults.length ? {label,allResults,hits:allResults.filter(r=>r.grade==='hit'),
      summary:summarizeScorecard(allResults)} : null;
  }
  const kingV3=independentResults(storeDoc?.kingV3Entries,'kingV3Stamp','King V3','pts');
  const king3PM=independentResults(storeDoc?.king3PMEntries,'king3PMStamp','King 3PM','fg3m');
  return {
    ...(kingV3 ? {kingV3} : {}),
    ...(king3PM ? {king3PM} : {}),
    slateDate: storeDoc?.slateDate || null,
    updatedAt: storeDoc?.updatedAt || null,
    missingSnapshotGames: Array.isArray(storeDoc?.missingSnapshotGames) ? storeDoc.missingSnapshotGames : [],
    signalsAvailable: signalsAvailable || independent.length > 0,
    signalsBreakdown,
    hits: hitsOnly,
    allResults: orderedAll,
    summary,
  };
}

export function summarizeScorecard(entries) {
  const list = Array.isArray(entries) ? entries : [];
  let hits = 0;
  let misses = 0;
  let pushes = 0;
  let voids = 0;
  let pending = 0;
  for (const e of list) {
    if (e.grade === 'hit') hits++;
    else if (e.grade === 'miss') misses++;
    else if (e.grade === 'push') pushes++;
    else if (e.grade === 'void') voids++;
    else pending++;
  }
  const decided = hits + misses;
  const hitRatePct = decided > 0 ? round1((hits / decided) * 100) : null;
  return {
    total: list.length,
    hits,
    misses,
    pushes,
    voids,
    pending,
    decided,
    hitRatePct,
  };
}
