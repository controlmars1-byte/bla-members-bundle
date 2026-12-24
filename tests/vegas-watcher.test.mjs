import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VEGAS_WATCHER_TITLE,
  VEGAS_WATCHER_STATES,
  appendObservation,
  reconcileStatSeries,
  summarizeVegasWatcher,
  buildOptInAlerts,
} from '../site/court-kings/vegas-watcher.mjs';

test('appendObservation is append-only/immutable and restricts supported stats to REB and AST', () => {
  let log = [];
  const log1 = appendObservation(log, {
    gameId: 'g-1',
    gameDate: '2026-12-24',
    playerId: 'p-1',
    playerName: 'Player A',
    stat: 'REB',
    value: 10,
    source: 'balldontlie_live_box',
    sourceTimestamp: '2026-12-24T01:00:00Z',
    quarter: 3,
    sequenceVersion: 1,
    propLine: 9.5,
  });
  assert.equal(log.length, 0, 'original array untouched');
  assert.equal(log1.length, 1);
  assert.equal(Object.isFrozen(log1), true);
  assert.equal(Object.isFrozen(log1[0]), true);
  assert.equal(log1[0].stat, 'reb');

  const log2 = appendObservation(log1, {
    gameId: 'g-1',
    gameDate: '2026-12-24',
    playerId: 'p-1',
    stat: 'PTS',
    value: 22,
    source: 'balldontlie_live_box',
    sequenceVersion: 2,
  });
  assert.equal(log2[1].stat, null, 'PTS must not be tracked');

  const summary = summarizeVegasWatcher(log2);
  assert.equal(summary.seriesResults.length, 1);
  assert.equal(summary.seriesResults[0].stat, 'reb');
});

test('reconcileStatSeries handles provisional decrease, stale/out-of-order, duplicates, and conflicting sources', () => {
  let log = [];
  log = appendObservation(log, {
    gameId: 'g-10',
    playerId: 'p-10',
    stat: 'reb',
    value: 10,
    source: 'balldontlie_live_box',
    sourceTimestamp: '2026-12-24T01:10:00Z',
    quarter: 3,
    sequenceVersion: 1,
    propLine: 9.5,
  });
  // Exact duplicate snapshot
  log = appendObservation(log, {
    gameId: 'g-10',
    playerId: 'p-10',
    stat: 'reb',
    value: 10,
    source: 'balldontlie_live_box',
    sourceTimestamp: '2026-12-24T01:10:00Z',
    quarter: 3,
    sequenceVersion: 1,
    propLine: 9.5,
  });
  // Valid live decrease 10 -> 8
  log = appendObservation(log, {
    gameId: 'g-10',
    playerId: 'p-10',
    stat: 'reb',
    value: 8,
    source: 'balldontlie_live_box',
    sourceTimestamp: '2026-12-24T01:12:00Z',
    quarter: 4,
    sequenceVersion: 2,
    propLine: 9.5,
  });
  // Stale / out-of-order snapshot (seq 1 arriving after seq 2)
  log = appendObservation(log, {
    gameId: 'g-10',
    playerId: 'p-10',
    stat: 'reb',
    value: 10,
    source: 'balldontlie_live_box',
    sourceTimestamp: '2026-12-24T01:09:00Z',
    quarter: 3,
    sequenceVersion: 1,
  });

  const res = reconcileStatSeries(log);
  assert.equal(res.state, VEGAS_WATCHER_STATES.PENDING_WATCH);
  assert.equal(res.netRemoved, 0, 'provisional watch must not count as confirmed net removal');
  assert.equal(res.duplicateCount, 1);
  assert.equal(res.staleOrOutOfOrderCount, 1);
  assert.equal(res.watchEvents.length, 1);
  assert.equal(res.watchEvents[0].delta, -2);
  assert.equal(res.watchEvents[0].label, 'PROVISIONAL / UNDER REVIEW');

  // Conflicting source at same revision -> unverified_conflict
  const conflictLog = appendObservation(log, {
    gameId: 'g-10',
    playerId: 'p-10',
    stat: 'reb',
    value: 10,
    source: 'nba_official_pbp',
    sourceTimestamp: '2026-12-24T01:12:00Z',
    quarter: 4,
    sequenceVersion: 2,
  });
  const conflictRes = reconcileStatSeries(conflictLog);
  assert.equal(conflictRes.state, VEGAS_WATCHER_STATES.UNVERIFIED_CONFLICT);
  assert.equal(conflictRes.netRemoved, 0);
});

test('oscillation/restoration resolves to 0 net removals and repeated dips count UNIQUE net removal only', () => {
  // 10 -> 8 -> 10 => RESOLVED_RESTORED
  let restored = [];
  restored = appendObservation(restored, { gameId: 'g-2', playerId: 'p-2', stat: 'reb', value: 10, source: 'balldontlie_live_box', sourceTimestamp: '2026-12-24T02:00:00Z', sequenceVersion: 1 });
  restored = appendObservation(restored, { gameId: 'g-2', playerId: 'p-2', stat: 'reb', value: 8, source: 'balldontlie_live_box', sourceTimestamp: '2026-12-24T02:01:00Z', sequenceVersion: 2 });
  restored = appendObservation(restored, { gameId: 'g-2', playerId: 'p-2', stat: 'reb', value: 10, source: 'nba_official_final_box', nbaOfficialFinal: true, sourceTimestamp: '2026-12-24T02:30:00Z', sequenceVersion: 3, finalOutcome: 'hit', propLine: 9.5 });

  const r1 = reconcileStatSeries(restored);
  assert.equal(r1.state, VEGAS_WATCHER_STATES.RESOLVED_RESTORED);
  assert.equal(r1.netRemoved, 0);

  // 10 -> 8 -> 10 -> 8 (official final) => UNIQUE net removal is 2, NOT 4!
  let repeated = [];
  repeated = appendObservation(repeated, { gameId: 'g-3', playerId: 'p-3', stat: 'reb', value: 10, source: 'balldontlie_live_box', sourceTimestamp: '2026-12-24T02:00:00Z', sequenceVersion: 1, propLine: 9.5 });
  repeated = appendObservation(repeated, { gameId: 'g-3', playerId: 'p-3', stat: 'reb', value: 8, source: 'balldontlie_live_box', sourceTimestamp: '2026-12-24T02:01:00Z', sequenceVersion: 2, propLine: 9.5 });
  repeated = appendObservation(repeated, { gameId: 'g-3', playerId: 'p-3', stat: 'reb', value: 10, source: 'balldontlie_live_box', sourceTimestamp: '2026-12-24T02:02:00Z', sequenceVersion: 3, propLine: 9.5 });
  repeated = appendObservation(repeated, { gameId: 'g-3', playerId: 'p-3', stat: 'reb', value: 8, source: 'nba_official_final_box', nbaOfficialFinal: true, sourceTimestamp: '2026-12-24T02:30:00Z', sequenceVersion: 4, propLine: 9.5, finalOutcome: 'miss' });

  const r2 = reconcileStatSeries(repeated);
  assert.equal(r2.state, VEGAS_WATCHER_STATES.CONFIRMED_CORRECTION);
  assert.equal(r2.netRemoved, 2, 'must count unique net removal (10->8=2), not sum of repeated dips (2+2=4)');
  assert.equal(r2.counterfactual.counterfactual, true);
  assert.equal(r2.counterfactual.valueIfRemovedRemained, 10);
  assert.equal(r2.counterfactual.wouldHaveClearedIfRemovedRemained, true);
});

test('summarizeVegasWatcher flags 4+ combined net removals (−2 REB / −2 AST) for both HIT and MISS, filters by date, and deduplicates opt-in alerts', () => {
  let log = [];
  // Player 1 on 2026-12-24: -2 REB (MISS) and -2 AST (HIT) -> combined 4 => STAMPED!
  log = appendObservation(log, { gameId: 'g-100', gameDate: '2026-12-24', playerId: 'p-100', playerName: 'Test Star', stat: 'reb', value: 10, source: 'balldontlie_live_box', sourceTimestamp: '2026-12-24T03:00:00Z', sequenceVersion: 1, propLine: 9.5 });
  log = appendObservation(log, { gameId: 'g-100', gameDate: '2026-12-24', playerId: 'p-100', playerName: 'Test Star', stat: 'reb', value: 8, source: 'nba_official_final_box', nbaOfficialFinal: true, sourceTimestamp: '2026-12-24T03:30:00Z', sequenceVersion: 2, propLine: 9.5, finalOutcome: 'miss' });

  log = appendObservation(log, { gameId: 'g-100', gameDate: '2026-12-24', playerId: 'p-100', playerName: 'Test Star', stat: 'ast', value: 8, source: 'balldontlie_live_box', sourceTimestamp: '2026-12-24T03:00:00Z', sequenceVersion: 1, propLine: 5.5 });
  log = appendObservation(log, { gameId: 'g-100', gameDate: '2026-12-24', playerId: 'p-100', playerName: 'Test Star', stat: 'ast', value: 6, source: 'nba_official_final_box', nbaOfficialFinal: true, sourceTimestamp: '2026-12-24T03:30:00Z', sequenceVersion: 2, propLine: 5.5, finalOutcome: 'hit' });

  // Different date row excluded by dateFilter
  log = appendObservation(log, { gameId: 'g-999', gameDate: '2026-12-23', playerId: 'p-999', stat: 'reb', value: 5, source: 'balldontlie_live_box', sourceTimestamp: '2026-12-23T03:00:00Z', sequenceVersion: 1 });

  const summary = summarizeVegasWatcher(log, { dateFilter: '2026-12-24' });
  assert.equal(summary.title, VEGAS_WATCHER_TITLE);
  assert.match(summary.disclaimer, /not proof of betting-market/i);
  assert.equal(summary.counts.confirmedCount, 2);
  assert.equal(summary.counts.flaggedThresholdCount, 1);

  const pg = summary.byPlayerGame[0];
  assert.equal(pg.netRebRemoved, 2);
  assert.equal(pg.netAstRemoved, 2);
  assert.equal(pg.totalConfirmedNetRemoved, 4);
  assert.equal(pg.breakdownLabel, '−2 REB / −2 AST');
  assert.equal(pg.verifiedCorrectionStamp, true);
  assert.equal(pg.finalOutcomes.reb, 'miss');
  assert.equal(pg.finalOutcomes.ast, 'hit');

  // Opt-in alerts
  assert.deepEqual(buildOptInAlerts(summary, { optIn: false }), []);
  const alerts1 = buildOptInAlerts(summary, { optIn: true });
  assert.equal(alerts1.length, 2);
  assert.equal(alerts1[0].autoBetPlaced, false);

  const alreadySent = new Set(alerts1.map(a => a.alertKey));
  const alerts2 = buildOptInAlerts(summary, { optIn: true, alreadySentKeys: alreadySent });
  assert.equal(alerts2.length, 0, 'duplicate alerts must be suppressed');
});
