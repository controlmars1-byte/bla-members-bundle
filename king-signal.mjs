// Private evaluator. No rule details or contributing signal names travel to the browser.
import { selectStatLeaderSignal } from './site/court-kings/scorecard-signals.mjs';
import { normalizeCkMarket, rankCourtKingsBoard, scorePropRow } from './site/court-kings/scoring.mjs';
import {
  DEFAULT_PLAYER_STATS_FILTERS,
  buildPlayerStatsFilterContext,
  topPerGameScorerIds,
} from './site/court-kings/player-stats.mjs';
import {
  formatEtSlateDate,
  partitionPregameTopGroup,
  compareKing, evaluateTopGroupQualification,
  buildScorecardSnapshotKey,
} from './site/court-kings/top-group.mjs';
import { queenPicks, queenLeaders, QUEEN_RULE_VERSION } from './site/court-kings/queen-signal.mjs';

import { regularPoints } from './site/court-kings/king-props.mjs';

export function crownPointsKings(rows, nowMs, env = process.env) {
  const minimum = Number(env.CK_KP_CROWN_MIN ?? 75);
  if (!Number.isFinite(minimum) || minimum <= 0 || minimum > 100) return [];
  return rows.filter(row => regularPoints(row, nowMs) && scorePropRow(row).score >= minimum);
}

const kingScore = r => Number.isFinite(r.rawScore) ? r.rawScore : r.score;
export function selectKingSignal(rows, { scorerIds = new Set(), includePace = true, slateStale = false, nowMs = Date.now() } = {}) {
  if (!includePace || slateStale || !scorerIds.size) return [];
  const best = new Map();
  for (const row of rows || []) {
    if (!row?.id || (row.gameState && row.gameState !== 'pre') || row.market !== 'pts' || row.side !== 'over' || !Number.isFinite(row.line)
      || !Number.isFinite(kingScore(row)) || row.oddsStale === true) continue;
    const id = row.nbaStats?.nbaPlayerId;
    const tip = Date.parse(row.tipISO);
    if (!Number.isFinite(tip) || tip <= nowMs || !scorerIds.has(id)
      || !Number.isFinite(row.nbaStats?.seasonMpg) || row.nbaStats.seasonMpg < 28) continue;
    const q = evaluateTopGroupQualification(row, { includePace, slateStale });
    if (!q.qualifies || !q.matchupGreen || !q.shotZonesGreen || !q.paceGreen) continue;
    const key = id + ':' + formatEtSlateDate(tip);
    if (!best.has(key) || compareKing(row, best.get(key)) < 0) best.set(key, row);
  }
  return [...best.values()].sort(compareKing);
}
/**
 * Evaluates pre-tip membership across all 5 Signals on a slate using verified NBA season stats.
 * Returns `{ evaluated: false }` when official NBA player stats are missing/stale so missing
 * evidence never masquerades as zero picks.
 */
export function evaluatePreTipSignalSets({
  env = process.env,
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
      .filter(r => r?.market === 'pts' && r.side === 'over' && Number.isFinite(r.line))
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
    ['King', keySet([...kings, ...crownPointsKings(activeProps, nowMs, env)])],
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
