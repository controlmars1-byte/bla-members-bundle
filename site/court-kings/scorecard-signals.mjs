// COURT KINGZ — Shared Pre-Tip 5-Signal Evaluator for Board & Postgame Top Prop Results
// Pairs Elite Props exclusively with one Signal at a time:
// King Signal, Queen Alt Lines, Rebound Signal, Steal Signal, Block Signal.

import { normalizeCkMarket, rankCourtKingsBoard, scorePropRow } from './scoring.mjs';
import {
  DEFAULT_PLAYER_STATS_FILTERS,
  buildPlayerStatsFilterContext,
  topPerGameScorerIds,
} from './player-stats.mjs';
import {
  formatEtSlateDate,
  partitionPregameTopGroup,
  selectKingSignal,
  buildScorecardSnapshotKey,
} from './top-group.mjs';
import { queenPicks, queenLeaders, QUEEN_RULE_VERSION } from './queen-signal.mjs';

export const SCORECARD_SIGNALS = Object.freeze(['King', 'Queen', 'Rebound', 'Steal', 'Block']);

export const SCORECARD_SIGNAL_LABELS = Object.freeze({
  King: 'King Signal',
  Queen: 'Queen Alt Lines',
  Rebound: 'Rebound Signal',
  Steal: 'Steal Signal',
  Block: 'Block Signal',
});

const SIGNAL_MARKET_BY_STAT = Object.freeze({
  REB: 'reb',
  STL: 'stl',
  BLK: 'blk',
});

export function selectStatLeaderSignal(rows, players, options, market) {
  const statCode = String(market || '').toUpperCase();
  const requiredMarket = SIGNAL_MARKET_BY_STAT[statCode];
  if (!requiredMarket) return [];
  const elite = partitionPregameTopGroup(rows, { ...options, pinByDefault: false }).pinned;
  // Per-game season rank, from the shared season lists: rebounds top 30, steals top 10, blocks top 15 who are also top 30 rebounders.
  const leaders = queenLeaders({ status: 'fresh', players }).get(requiredMarket) || new Set();
  const best = new Map();
  for (const row of elite) {
    if (normalizeCkMarket(row?.market) !== requiredMarket) continue;
    const ns = row.nbaStats;
    const tg = row.topGroup;
    if (
      !tg?.qualifies ||
      !tg.matchupGreen ||
      !tg.rankGreen ||
      (requiredMarket === 'reb' && !tg.paceGreen) ||
      !leaders.has(ns?.nbaPlayerId) ||
      !Number.isFinite(ns?.seasonMpg) ||
      ns.seasonMpg < 28
    ) {
      continue;
    }
    const tip = Date.parse(row.tipISO);
    if (!Number.isFinite(tip)) continue;
    const key = ns.nbaPlayerId + '/' + formatEtSlateDate(tip);
    const prior = best.get(key);
    if (
      !prior ||
      row.rawScore > prior.rawScore ||
      (row.rawScore === prior.rawScore && String(row.id) < String(prior.id))
    ) {
      best.set(key, row);
    }
  }
  const ids = new Set([...best.values()].map(row => row.id));
  return (Array.isArray(rows) ? rows : []).filter(row => ids.has(row.id));
}

/**
 * Evaluates pre-tip membership across all 5 Signals on a slate using verified NBA season stats.
 * Returns `{ evaluated: false }` when official NBA player stats are missing/stale so missing
 * evidence never masquerades as zero picks.
 */
export function evaluatePreTipSignalSets({
  slate = null,
  statsData = null,
  includePace = true,
  nowMs = Date.now(),
} = {}) {
  const slateProps = Array.isArray(slate?.props) ? slate.props : [];
  const slateStale = Boolean(slate?.stale);
  if (
    !includePace ||
    slateStale ||
    statsData?.status !== 'fresh' ||
    !Array.isArray(statsData.players) ||
    !statsData.players.length
  ) {
    return { evaluated: false, idsBySignal: null, queenAltByPropId: null };
  }

  const now = new Date(nowMs);
  const psContext = buildPlayerStatsFilterContext({
    statsData,
    slate,
    filters: { ...DEFAULT_PLAYER_STATS_FILTERS },
    now,
  });
  if (!psContext.statsAvailable) {
    return { evaluated: false, idsBySignal: null, queenAltByPropId: null };
  }

  const activeProps = slateProps.filter(r => r && r.status !== 'Out');
  const preScored = activeProps.map(r =>
    psContext.enrichRow(scorePropRow(r, { paceWindow: 10, includePace: true }))
  );
  const byId = new Map(preScored.map(r => [r.id, r]));

  const validPtsIds = new Set(
    activeProps
      .filter(r => normalizeCkMarket(r?.market) === 'pts' && r.side === 'over' && Number.isFinite(Number(r.line)))
      .map(r => r.id)
  );
  const kings = selectKingSignal(
    preScored.filter(r => validPtsIds.has(r.id)),
    {
      scorerIds: topPerGameScorerIds(statsData.players, 40),
      includePace: true,
      slateStale: false,
      nowMs,
    }
  );

  const overRanked = rankCourtKingsBoard(activeProps, {
    includePace: true,
    paceWindow: 10,
    side: 'Over',
    market: 'all',
  }).map(r => {
    const rich = byId.get(r.id);
    return rich
      ? { ...r, nbaStats: rich.nbaStats, toughEval: rich.toughEval, queenAltLine: r.queenAltLine || rich.queenAltLine || null }
      : r;
  });

  const hasVerifiedAltLines = overRanked.some(r => r?.queenAltLine && Number.isFinite(r.queenAltLine.line));
  const queens = queenPicks(overRanked, {
    postedRows: activeProps,
    includePace: true,
    slateStale: false,
    nowMs,
    leaders: queenLeaders({ status: 'fresh', players: statsData.players }),
  });

  const rebounds = selectStatLeaderSignal(overRanked, statsData.players, { includePace: true, slateStale: false }, 'REB');
  const steals = selectStatLeaderSignal(overRanked, statsData.players, { includePace: true, slateStale: false }, 'STL');
  const blocks = selectStatLeaderSignal(overRanked, statsData.players, { includePace: true, slateStale: false }, 'BLK');

  const queenAltByPropId = new Map();
  for (const r of overRanked) {
    if (r?.queenAltLine && Number.isFinite(r.queenAltLine.line)) {
      if (r.id) queenAltByPropId.set(r.id, r.queenAltLine);
      queenAltByPropId.set(buildScorecardSnapshotKey(r), r.queenAltLine);
    }
  }

  const keySet = list => {
    const out = new Set();
    for (const r of list) {
      if (r?.id) out.add(r.id);
      out.add(buildScorecardSnapshotKey(r));
    }
    return out;
  };

  const idsBySignal = new Map([
    ['King', keySet(kings)],
    ['Queen', keySet(queens)],
    ['Rebound', keySet(rebounds)],
    ['Steal', keySet(steals)],
    ['Block', keySet(blocks)],
  ]);

  return {
    evaluated: true,
    hasVerifiedAltLines,
    idsBySignal,
    queenAltByPropId,
    queenRule: QUEEN_RULE_VERSION,
    mpgById: new Map(preScored.filter(r => Number.isFinite(r.nbaStats?.seasonMpg)).map(r => [r.id, r.nbaStats.seasonMpg])),
  };
}
