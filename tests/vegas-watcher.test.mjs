import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import {
  VEGAS_WATCHER_ENABLED_DEFAULT,
  VEGAS_WATCHER_HEADING,
  VEGAS_WATCHER_HYPOTHETICAL_LABEL,
  LEDGER_ENTRY_TYPES,
  WATCHER_STATES,
  CONFIRMATION_BASIS,
  createVegasWatcherStore,
  appendRawObservation,
  ingestPollBatch,
  evaluateVegasWatcherStore,
  renderVegasWatcherPrivateSection,
} from '../site/court-kings/vegas-watcher.mjs';
import {
  ARCHIVE_ROBOTS_DIRECTIVE,
  PUBLIC_ARCHIVE_ALLOWED_FIELDS,
  buildPublicArchiveRecords,
  renderPublicArchiveDayPage,
  renderPublicArchiveIndexPage,
} from '../site/court-kings/vegas-watcher-archive.mjs';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';

const BASE_OBS = {
  gameId: 'bdl-21718001',
  nbaScheduleDate: '2026-12-24',
  gameMatchup: 'BOS @ NYK',
  playerId: 'bdl-202',
  playerName: 'Josh Hart',
  team: 'NYK',
  source: 'balldontlie',
  endpoint: '/nba/v1/plays',
};

test('Scenario 1: 10->8 REB, event reassigned, final 8 => Confirmed -2; no stamp', () => {
  let store = createVegasWatcherStore();
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 10,
    period: 3,
    sourceVersion: 1,
    retrievedAtUtc: '2026-12-24T01:00:00Z',
  });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 8,
    period: 4,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [
      {
        entryType: LEDGER_ENTRY_TYPES.REVISION_DOWN,
        entryId: 'rev-1',
        eventId: 'play-304',
        amount: 2,
        reason: 'event_reassigned',
      },
    ],
  });

  const out = evaluateVegasWatcherStore(store);
  const reb = out.playerGames[0].stats.reb;
  assert.equal(reb.state, WATCHER_STATES.CONFIRMED);
  assert.equal(reb.netVerifiedRemoval, 2);
  assert.equal(reb.netChange, -2);
  assert.equal(reb.confirmationBasis, CONFIRMATION_BASIS.EVENT_LEDGER);
  assert.equal(reb.reconciliationMatches, true);
  assert.equal(out.playerGames[0].hasFourPlusStamp, false);
});

test('Scenario 2: 10->8->10, same event re-credited => Restored; net 0 (even after Confirmed)', () => {
  let store = createVegasWatcherStore();
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 10,
    sourceVersion: 1,
    retrievedAtUtc: '2026-12-24T01:00:00Z',
  });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 8,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-1', eventId: 'play-304', amount: 2, reason: 'reassigned' }],
  });
  // Later official revision re-credits the same event -> moves Confirmed to Restored
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 10,
    sourceVersion: 3,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T14:00:00Z',
    events: [{ entryType: 'RESTORATION', entryId: 'rest-1', linkedRevisionId: 'rev-1', eventId: 'play-304', amount: 2 }],
  });

  const out = evaluateVegasWatcherStore(store);
  const reb = out.playerGames[0].stats.reb;
  assert.equal(reb.state, WATCHER_STATES.RESTORED);
  assert.equal(reb.netVerifiedRemoval, 0);
  assert.deepEqual(
    reb.stateTransitions.map(t => t.toState),
    [WATCHER_STATES.CONFIRMED, WATCHER_STATES.RESTORED]
  );
  assert.equal(buildPublicArchiveRecords(out).length, 0, 'Restored items are excluded from Confirmed archive');
});

test('Scenario 3: 10->8->9->10, two new rebound events => Confirmed -2 with final 10 (accrual never offsets removal)', () => {
  let store = createVegasWatcherStore();
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'reb', observedTotal: 10, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 8,
    sourceVersion: 2,
    retrievedAtUtc: '2026-12-24T01:15:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-1', eventId: 'play-210', amount: 2, reason: 'removed' }],
  });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 9,
    sourceVersion: 3,
    retrievedAtUtc: '2026-12-24T01:25:00Z',
    events: [{ entryType: 'ACCRUAL', entryId: 'acc-11', eventId: 'play-411', amount: 1 }],
  });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 10,
    sourceVersion: 4,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [{ entryType: 'ACCRUAL', entryId: 'acc-12', eventId: 'play-455', amount: 1 }],
  });

  const out = evaluateVegasWatcherStore(store);
  const reb = out.playerGames[0].stats.reb;
  assert.equal(reb.state, WATCHER_STATES.CONFIRMED);
  assert.equal(reb.totalAccruals, 12);
  assert.equal(reb.netVerifiedRemoval, 2);
  assert.equal(reb.netChange, -2);
  assert.equal(reb.officialFinalValue, 10);
  assert.equal(reb.reconciliationMatches, true, '12 accruals - 2 removals === 10 official final');
});

test('Scenario 4: 10->8->7, two revisions => Confirmed -3, not -5', () => {
  let store = createVegasWatcherStore();
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'reb', observedTotal: 10, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 8,
    sourceVersion: 2,
    retrievedAtUtc: '2026-12-24T01:10:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-1', eventId: 'play-101', amount: 2, reason: 'reassigned' }],
  });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 7,
    sourceVersion: 3,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-2', eventId: 'play-155', amount: 1, reason: 'reassigned' }],
  });

  const out = evaluateVegasWatcherStore(store);
  const reb = out.playerGames[0].stats.reb;
  assert.equal(reb.state, WATCHER_STATES.CONFIRMED);
  assert.equal(reb.netVerifiedRemoval, 3);
  assert.equal(reb.netChange, -3);
  assert.equal(reb.officialFinalValue, 7);
});

test('Scenario 5: 10->8->9, no event evidence => Unknown (and totals-only fallback strictly off unless approved)', () => {
  let store = createVegasWatcherStore();
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'reb', observedTotal: 10, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'reb', observedTotal: 8, sourceVersion: 2, retrievedAtUtc: '2026-12-24T01:10:00Z' });
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'reb', observedTotal: 9, sourceVersion: 3, isOfficialFinal: true, retrievedAtUtc: '2026-12-24T02:30:00Z' });

  const outStrict = evaluateVegasWatcherStore(store);
  assert.equal(outStrict.playerGames[0].stats.reb.state, WATCHER_STATES.UNKNOWN);
  assert.equal(outStrict.playerGames[0].stats.reb.netVerifiedRemoval, 0);

  // Even when allowTotalsOnlyFallback is true, any post-drop rise (8->9) forces Unknown
  const outFallback = evaluateVegasWatcherStore(store, { allowTotalsOnlyFallback: true });
  assert.equal(outFallback.playerGames[0].stats.reb.state, WATCHER_STATES.UNKNOWN);

  // Monotonic 10->8 without event evidence stays Unknown by default, confirms as TOTALS_ONLY only if explicitly approved
  let monotonic = createVegasWatcherStore();
  monotonic = appendRawObservation(monotonic, { ...BASE_OBS, stat: 'reb', observedTotal: 10, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  monotonic = appendRawObservation(monotonic, { ...BASE_OBS, stat: 'reb', observedTotal: 8, sourceVersion: 2, isOfficialFinal: true, retrievedAtUtc: '2026-12-24T02:30:00Z' });
  assert.equal(evaluateVegasWatcherStore(monotonic).playerGames[0].stats.reb.state, WATCHER_STATES.UNKNOWN);
  const approvedTotals = evaluateVegasWatcherStore(monotonic, { allowTotalsOnlyFallback: true }).playerGames[0].stats.reb;
  assert.equal(approvedTotals.state, WATCHER_STATES.CONFIRMED);
  assert.equal(approvedTotals.confirmationBasis, CONFIRMATION_BASIS.TOTALS_ONLY);
});

test('Scenario 6: Same player -2 REB and -2 AST => Stamp with "−2 REB / −2 AST"', () => {
  let store = createVegasWatcherStore();
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'reb', observedTotal: 10, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 8,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-reb', eventId: 'play-10', amount: 2, reason: 'removed' }],
  });
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'ast', observedTotal: 7, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'ast',
    observedTotal: 5,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:31:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-ast', eventId: 'play-20', amount: 2, reason: 'removed' }],
  });

  const out = evaluateVegasWatcherStore(store);
  const pg = out.playerGames[0];
  assert.equal(pg.hasFourPlusStamp, true);
  assert.equal(pg.combinedNetVerifiedRemoval, 4);
  assert.equal(pg.stampBreakdown, '−2 REB / −2 AST');
});

test('Scenario 7: Player A -2 REB, Player B -2 AST in same game => No stamp; both in archive', () => {
  let store = createVegasWatcherStore();
  const playerA = { ...BASE_OBS, playerId: 'bdl-101', playerName: 'Player A' };
  const playerB = { ...BASE_OBS, playerId: 'bdl-102', playerName: 'Player B' };

  store = appendRawObservation(store, { ...playerA, stat: 'reb', observedTotal: 9, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  store = appendRawObservation(store, {
    ...playerA,
    stat: 'reb',
    observedTotal: 7,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-a', eventId: 'play-a1', amount: 2, reason: 'removed' }],
  });

  store = appendRawObservation(store, { ...playerB, stat: 'ast', observedTotal: 6, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  store = appendRawObservation(store, {
    ...playerB,
    stat: 'ast',
    observedTotal: 4,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-b', eventId: 'play-b1', amount: 2, reason: 'removed' }],
  });

  const out = evaluateVegasWatcherStore(store);
  assert.equal(out.stateCounts.fourPlusStamps, 0);
  assert.equal(out.playerGames.every(pg => pg.hasFourPlusStamp === false), true);

  const archive = buildPublicArchiveRecords(out);
  assert.equal(archive.length, 2);
  assert.deepEqual(archive.map(r => r.playerName).sort(), ['Player A', 'Player B']);
});

test('Scenario 8: -3 REB / -2 AST, then 2 REB restored => Net 3; stamp removed, audit logged', () => {
  let store = createVegasWatcherStore();
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'reb', observedTotal: 10, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 7,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-reb-3', eventId: 'play-r3', amount: 3, reason: 'removed' }],
  });
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'ast', observedTotal: 6, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'ast',
    observedTotal: 4,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:31:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-ast-2', eventId: 'play-a2', amount: 2, reason: 'removed' }],
  });
  // Later official revision restores 2 of the 3 removed rebounds
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 9,
    sourceVersion: 3,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T15:00:00Z',
    events: [{ entryType: 'RESTORATION', entryId: 'rest-reb-2', linkedRevisionId: 'rev-reb-3', amount: 2 }],
  });

  const out = evaluateVegasWatcherStore(store);
  const pg = out.playerGames[0];
  assert.equal(pg.netRebRemoved, 1);
  assert.equal(pg.netAstRemoved, 2);
  assert.equal(pg.combinedNetVerifiedRemoval, 3);
  assert.equal(pg.hasFourPlusStamp, false);
  assert.equal(pg.stampAuditLog.length, 2);
  assert.equal(pg.stampAuditLog[0].action, 'STAMP_ISSUED');
  assert.equal(pg.stampAuditLog[0].newNet, 5);
  assert.equal(pg.stampAuditLog[1].action, 'STAMP_REMOVED');
  assert.equal(pg.stampAuditLog[1].previousNet, 5);
  assert.equal(pg.stampAuditLog[1].newNet, 3);
});

test('Scenario 9: Duplicate or late out-of-order responses => One ledger entry; no false restoration', () => {
  let store = createVegasWatcherStore();
  store = appendRawObservation(store, {
    ...BASE_OBS,
    idempotencyKey: 'idem-1',
    stat: 'reb',
    observedTotal: 10,
    sourceVersion: 1,
    retrievedAtUtc: '2026-12-24T01:00:00Z',
  });
  const revObs = {
    ...BASE_OBS,
    idempotencyKey: 'idem-2',
    stat: 'reb',
    observedTotal: 8,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-1', eventId: 'play-99', amount: 2, reason: 'removed' }],
  };
  store = appendRawObservation(store, revObs);
  // Exact duplicate appended to raw log (never deleted from raw log, collapsed at ledger layer)
  store = appendRawObservation(store, revObs);
  // Late out-of-order response from version 1 carrying old total 10
  store = appendRawObservation(store, {
    ...BASE_OBS,
    idempotencyKey: 'idem-late-v1',
    stat: 'reb',
    observedTotal: 10,
    sourceVersion: 1,
    retrievedAtUtc: '2026-12-24T02:31:00Z',
  });

  assert.equal(store.rawObservations.length, 4, 'raw observations remain append-only without deletion');
  const out = evaluateVegasWatcherStore(store);
  const reb = out.playerGames[0].stats.reb;
  assert.equal(reb.collapsedDuplicates, 1);
  assert.equal(reb.ignoredOutOfOrder, 1);
  assert.equal(reb.state, WATCHER_STATES.CONFIRMED, 'late out-of-order v1 response must not cause false restoration');
  assert.equal(reb.netVerifiedRemoval, 2);
  assert.equal(
    reb.ledgerEntries.filter(e => e.entryType === LEDGER_ENTRY_TYPES.REVISION_DOWN).length,
    1,
    'only one REVISION_DOWN ledger entry created'
  );
});

test('Scenario 10: Null value, unmapped player, conflicting feeds => Watch or Unknown; never zero or Confirmed', () => {
  // 10a: Null value after live Watch drop -> stays Watch while live, Unknown on null final; never 0 or Confirmed
  let nullStore = createVegasWatcherStore();
  nullStore = appendRawObservation(nullStore, { ...BASE_OBS, stat: 'reb', observedTotal: 10, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  nullStore = appendRawObservation(nullStore, { ...BASE_OBS, stat: 'reb', observedTotal: 8, sourceVersion: 2, retrievedAtUtc: '2026-12-24T01:05:00Z' });
  nullStore = appendRawObservation(nullStore, { ...BASE_OBS, stat: 'reb', observedTotal: null, sourceVersion: 3, retrievedAtUtc: '2026-12-24T01:06:00Z' });
  assert.equal(nullStore.rawObservations[2].observedTotal, null, 'null is never coerced to 0');
  const liveNullState = evaluateVegasWatcherStore(nullStore).playerGames[0].stats.reb;
  assert.equal(liveNullState.state, WATCHER_STATES.WATCH);
  assert.equal(liveNullState.netVerifiedRemoval, 0);

  nullStore = appendRawObservation(nullStore, { ...BASE_OBS, stat: 'reb', observedTotal: null, sourceVersion: 4, isOfficialFinal: true, retrievedAtUtc: '2026-12-24T02:30:00Z' });
  assert.equal(evaluateVegasWatcherStore(nullStore).playerGames[0].stats.reb.state, WATCHER_STATES.UNKNOWN);

  // 10b: Unmapped player -> Unknown, never Confirmed
  let unmappedStore = createVegasWatcherStore();
  unmappedStore = appendRawObservation(unmappedStore, {
    ...BASE_OBS,
    playerId: null,
    playerMapped: false,
    stat: 'reb',
    observedTotal: 8,
    isOfficialFinal: true,
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-u', eventId: 'play-u', amount: 2 }],
  });
  const unmappedLedger = evaluateVegasWatcherStore(unmappedStore).seriesLedgers[0];
  assert.equal(unmappedLedger.state, WATCHER_STATES.UNKNOWN);
  assert.equal(unmappedLedger.netVerifiedRemoval, 0);

  // 10c: Conflicting feeds at final -> Unknown, never Confirmed
  let conflictStore = createVegasWatcherStore();
  conflictStore = appendRawObservation(conflictStore, { ...BASE_OBS, stat: 'reb', observedTotal: 10, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  conflictStore = appendRawObservation(conflictStore, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 8,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-c', eventId: 'play-c', amount: 2, reason: 'removed' }],
  });
  conflictStore = appendRawObservation(conflictStore, {
    ...BASE_OBS,
    source: 'secondary_feed',
    stat: 'reb',
    observedTotal: 10,
    sourceVersion: 1,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:31:00Z',
  });
  const conflictLedger = evaluateVegasWatcherStore(conflictStore).playerGames[0].stats.reb;
  assert.equal(conflictLedger.state, WATCHER_STATES.UNKNOWN);
  assert.equal(conflictLedger.netVerifiedRemoval, 0);
});

test('Scenario 11: Over 9.5 REB, final 8, net -2 => Hypothetical 10 "would have cleared"; grade unchanged; exclusions enforced', () => {
  let store = createVegasWatcherStore();
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'reb', observedTotal: 10, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 8,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-11', eventId: 'play-11', amount: 2, reason: 'reassigned' }],
  });

  const missedRebProp = Object.freeze({
    id: 'prop-reb-1',
    gameId: BASE_OBS.gameId,
    playerId: BASE_OBS.playerId,
    market: 'REB',
    side: 'over',
    line: 9.5,
    grade: 'miss',
  });
  const excludedPraProp = Object.freeze({
    id: 'prop-pra-1',
    gameId: BASE_OBS.gameId,
    playerId: BASE_OBS.playerId,
    market: 'PRA',
    side: 'over',
    line: 29.5,
    grade: 'miss',
  });
  const excludedPushProp = Object.freeze({
    id: 'prop-push-1',
    gameId: BASE_OBS.gameId,
    playerId: BASE_OBS.playerId,
    market: 'REB',
    side: 'over',
    line: 8,
    grade: 'push',
  });

  const out = evaluateVegasWatcherStore(store, {
    linkedProps: [missedRebProp, excludedPraProp, excludedPushProp],
  });
  const evals = out.playerGames[0].propEvaluations;
  assert.equal(evals[0].officialGrade, 'miss');
  assert.equal(missedRebProp.grade, 'miss', 'stored prop outcome unchanged');
  assert.equal(evals[0].hypothetical.hypotheticalTotal, 10);
  assert.equal(evals[0].hypothetical.wouldHaveCleared, true);
  assert.equal(evals[0].hypothetical.comparisonOutcome, 'would have cleared');
  assert.equal(evals[0].hypothetical.label, VEGAS_WATCHER_HYPOTHETICAL_LABEL);

  assert.equal(evals[1].hypothetical, null, 'PRA (untracked PTS component) must be excluded');
  assert.equal(evals[2].hypothetical, null, 'push/void/non-miss grades must be excluded');
});

test('Scenario 12: Verified -1 on a player with no prop => Appears in noindex public archive; zero prop/member fields', () => {
  let store = createVegasWatcherStore();
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'ast',
    observedTotal: 6,
    sourceTimestamp: '2026-12-24T01:30:00Z',
    sourceVersion: 1,
    retrievedAtUtc: '2026-12-24T01:30:05Z',
  });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'ast',
    observedTotal: 5,
    sourceTimestamp: '2026-12-24T02:40:00Z',
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:40:05Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-12', eventId: 'play-12', amount: 1, reason: 'removed' }],
  });

  // Also pass a private missed prop on the same player to prove archive strips ALL prop/hypothetical data!
  const secretMemberProp = Object.freeze({
    id: 'secret-prop-999',
    memberId: 'member-secret-42',
    gameId: BASE_OBS.gameId,
    playerId: BASE_OBS.playerId,
    market: 'AST',
    side: 'over',
    line: 5.5,
    grade: 'miss',
  });

  const out = evaluateVegasWatcherStore(store, { linkedProps: [secretMemberProp] });
  const records = buildPublicArchiveRecords(out);
  assert.equal(records.length, 1);
  assert.equal(records[0].netChange, -1);
  assert.equal(records[0].beforeValue, 6);
  assert.equal(records[0].afterValue, 5);
  assert.equal(records[0].state, 'Confirmed');
  assert.equal(records[0].confirmationBasis, 'EVENT_LEDGER');
  assert.deepEqual(Object.keys(records[0]), [...PUBLIC_ARCHIVE_ALLOWED_FIELDS]);

  const dayPage = renderPublicArchiveDayPage(out, { nbaScheduleDate: '2026-12-24' });
  const indexPage = renderPublicArchiveIndexPage(out);
  assert.equal(dayPage.path, '/nba-stat-corrections/2026-12-24/');
  assert.equal(dayPage.robots, ARCHIVE_ROBOTS_DIRECTIVE);
  assert.match(dayPage.html, /<meta name="robots" content="noindex,nofollow">/);
  assert.equal(dayPage.headers['X-Robots-Tag'], 'noindex, nofollow');
  assert.match(dayPage.html, /Frequently Asked Questions/);
  assert.match(indexPage.html, /<meta name="robots" content="noindex,nofollow">/);

  // Verify ZERO prop lines, grades, hypotheticals, or member IDs leak into public HTML
  for (const forbidden of ['5.5', 'secret-prop-999', 'member-secret-42', 'Hypothetical:', 'would have cleared']) {
    assert.equal(dayPage.html.includes(forbidden), false, `Forbidden leak in day archive HTML: ${forbidden}`);
    assert.equal(indexPage.html.includes(forbidden), false, `Forbidden leak in index archive HTML: ${forbidden}`);
  }

  // Empty day explicitly states "no verified correction recorded" + coverage status
  const emptyDay = renderPublicArchiveDayPage(out, {
    nbaScheduleDate: '2026-12-25',
    coverageStatus: 'Shadow polling inactive (0 games monitored)',
  });
  assert.equal(emptyDay.recordCount, 0);
  assert.match(emptyDay.html, /No verified correction recorded/i);
  assert.match(emptyDay.html, /Coverage status: Shadow polling inactive \(0 games monitored\)/);
  assert.match(emptyDay.html, /does not imply no correction occurred/i);
});

test('Scenario 13: 429, timeout or outage => Fail closed; no state invented', () => {
  let store = createVegasWatcherStore();
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'reb', observedTotal: 10, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });

  store = ingestPollBatch(store, { ok: false, status: 429, source: 'balldontlie', endpoint: '/nba/v1/box_scores/live', retrievedAtUtc: '2026-12-24T01:01:00Z' });
  store = ingestPollBatch(store, { ok: false, timeout: true, error: 'AbortError', source: 'balldontlie', endpoint: '/nba/v1/plays', retrievedAtUtc: '2026-12-24T01:02:00Z' });
  store = ingestPollBatch(store, { ok: false, status: 503, source: 'balldontlie', endpoint: '/nba/v1/plays', retrievedAtUtc: '2026-12-24T01:03:00Z' });

  assert.equal(store.rawObservations.length, 1, 'no synthetic observations created on outage');
  assert.equal(store.pollFailures.length, 3);
  assert.equal(store.pollFailures.every(f => f.failClosed === true), true);

  const out = evaluateVegasWatcherStore(store);
  assert.equal(out.playerGames[0].stats.reb.state, WATCHER_STATES.NONE, 'no Watch/Confirmed state invented');
});

test('Scenario 14: Regression => Top Prop Results output identical, off by default, #527 untouched, zero side-effect writes', () => {
  assert.equal(VEGAS_WATCHER_ENABLED_DEFAULT, false);

  const sampleFixture = Object.freeze({
    slateDate: '2026-12-24',
    availableDates: ['2026-12-24'],
    allResults: [
      Object.freeze({
        rank: 1,
        player: 'Josh Hart',
        team: 'NYK',
        game: 'SAS @ NYK',
        market: 'REB',
        side: 'over',
        line: 9.5,
        finalStat: 8,
        grade: 'miss',
        score: 88,
        signals: ['Rebound'],
      }),
    ],
  });

  const beforeHtml = renderPropScorecardHtml({ scorecardData: sampleFixture, tab: 'all' });

  let store = createVegasWatcherStore();
  store = appendRawObservation(store, { ...BASE_OBS, stat: 'reb', observedTotal: 10, sourceVersion: 1, retrievedAtUtc: '2026-12-24T01:00:00Z' });
  store = appendRawObservation(store, {
    ...BASE_OBS,
    stat: 'reb',
    observedTotal: 6,
    sourceVersion: 2,
    isOfficialFinal: true,
    retrievedAtUtc: '2026-12-24T02:30:00Z',
    events: [{ entryType: 'REVISION_DOWN', entryId: 'rev-14', eventId: 'play-14', amount: 4, reason: 'removed' }],
  });
  const evaluation = evaluateVegasWatcherStore(store, { linkedProps: sampleFixture.allResults });

  // Off by default -> renders empty string
  assert.equal(renderVegasWatcherPrivateSection(evaluation), '');

  // When explicitly enabled in staging preview -> renders bottom section with heading and Gemini Neon art slot
  const stagingHtml = renderVegasWatcherPrivateSection(evaluation, { enabled: true });
  assert.match(stagingHtml, new RegExp(VEGAS_WATCHER_HEADING));
  assert.match(stagingHtml, /data-art-slot="gemini-neon-vegas-watcher-banner"/);
  assert.match(stagingHtml, /data-art-slot="gemini-neon-4plus-stamp"/);

  const afterHtml = renderPropScorecardHtml({ scorecardData: sampleFixture, tab: 'all' });
  assert.equal(afterHtml, beforeHtml, 'Top Prop Results output is byte-for-byte identical');

  // Verify scorecard.js and server.mjs have zero coupling/mounts to vegas-watcher, and check git diff when origin/main ref is present
  const scorecardSrc = readFileSync(new URL('../site/court-kings/scorecard.js', import.meta.url), 'utf8');
  const serverSrc = readFileSync(new URL('../server.mjs', import.meta.url), 'utf8');
  assert.equal(scorecardSrc.includes('vegas-watcher'), false, 'scorecard.js must remain untouched');
  assert.equal(serverSrc.includes('vegas-watcher'), false, 'server.mjs must not mount vegas-watcher routes');
  assert.equal(serverSrc.includes('/nba-stat-corrections'), false, 'server.mjs must not mount archive routes');

  let hasOriginMain = false;
  try {
    execFileSync('git', ['rev-parse', '--verify', 'origin/main'], { stdio: 'ignore' });
    hasOriginMain = true;
  } catch {
    hasOriginMain = false;
  }
  if (hasOriginMain) {
    const touchedProtected = execFileSync(
      'git',
      ['diff', '--name-only', 'origin/main', '--', 'site/court-kings/scorecard.js', 'site/court-kings/blowout-analytics.mjs', 'server.mjs'],
      { encoding: 'utf8' }
    ).trim();
    assert.equal(touchedProtected, '', 'scorecard.js, #527 blowout-analytics.mjs, and server.mjs must remain completely untouched');
  }
});
