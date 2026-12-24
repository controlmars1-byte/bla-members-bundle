import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOWOUT_MARGIN_THRESHOLD,
  BLOWOUT_ANALYTICS_CODE,
  GHOSTED_ANALYTICS_CODE,
  parseExactDurationSeconds,
  parseOfficialFinalMargin,
  classifyBlowoutAnalytics,
  classifyFourthQuarterGhosted,
  summarizeWithBlowoutExclusion,
} from '../site/court-kings/blowout-analytics.mjs';

test('parseOfficialFinalMargin reads explicit margin, scores, or finalScoreLabel and never coerces null/empty/boolean to 0', () => {
  assert.equal(parseOfficialFinalMargin({ grade: 'miss', finalMargin: 23 }), 23);
  assert.equal(parseOfficialFinalMargin({ grade: 'hit', awayScore: 98, homeScore: 121 }), 23);
  assert.equal(parseOfficialFinalMargin({ grade: 'miss', finalScoreLabel: 'Final: DEN 98 – LAL 121' }), 23);
  assert.equal(parseOfficialFinalMargin({ grade: 'hit', finalScoreLabel: 'BOS 114 - MIA 94' }), 20);
  // Regression: finalMargin: null must NOT coerce via Number(null) === 0; must fall through to 98–121 -> 23
  assert.equal(parseOfficialFinalMargin({ grade: 'miss', finalMargin: null, finalScoreLabel: '98–121' }), 23);
  assert.equal(parseOfficialFinalMargin({ grade: 'hit', finalMargin: null, awayScore: 98, homeScore: 121 }), 23);
  // Regression: one or both null/empty/boolean scores without valid label must return null (unknown), never 0 or 121
  assert.equal(parseOfficialFinalMargin({ grade: 'miss', awayScore: null, homeScore: 121 }), null);
  assert.equal(parseOfficialFinalMargin({ grade: 'miss', awayScore: 98, homeScore: null }), null);
  assert.equal(parseOfficialFinalMargin({ grade: 'miss', awayScore: null, homeScore: null }), null);
  assert.equal(parseOfficialFinalMargin({ grade: 'miss', finalMargin: '', awayScore: '', homeScore: '   ' }), null);
  assert.equal(parseOfficialFinalMargin({ grade: 'miss', finalMargin: false, awayScore: false, homeScore: 110 }), null);
  assert.equal(classifyBlowoutAnalytics({ grade: 'miss', awayScore: null, homeScore: 121 }).analyticsClass, 'included_margin_unavailable');
  assert.equal(parseOfficialFinalMargin({ grade: 'pending', awayScore: 98, homeScore: 121 }), null);
  assert.equal(parseOfficialFinalMargin({ grade: 'miss' }), null);
});

test('parseExactDurationSeconds parses seconds, minutes, and MM:SS and rejects missing/negative values', () => {
  assert.equal(parseExactDurationSeconds(0), 0);
  assert.equal(parseExactDurationSeconds('0:00'), 0);
  assert.equal(parseExactDurationSeconds('12:34'), 754);
  assert.equal(parseExactDurationSeconds(1.5, { isMinutes: true }), 90);
  assert.equal(parseExactDurationSeconds(null), null);
  assert.equal(parseExactDurationSeconds(-5), null);
  assert.equal(parseExactDurationSeconds('12:99'), null);
});

test('classifyBlowoutAnalytics applies symmetrically to HIT and MISS without mutating grades or using push/void codes', () => {
  assert.equal(BLOWOUT_MARGIN_THRESHOLD, 20);

  const hitInBlowout = { player: 'Player A', grade: 'hit', finalScoreLabel: 'DEN 95 - LAL 118' };
  const missInBlowout = { player: 'Player B', grade: 'miss', finalScoreLabel: 'DEN 95 - LAL 118' };
  const missIn19PtGame = { player: 'Player C', grade: 'miss', finalScoreLabel: 'BOS 100 - MIA 119' };

  const cHit = classifyBlowoutAnalytics(hitInBlowout);
  const cMiss = classifyBlowoutAnalytics(missInBlowout);
  const c19 = classifyBlowoutAnalytics(missIn19PtGame);

  assert.equal(cHit.isBlowout, true);
  assert.equal(cHit.analyticsClass, BLOWOUT_ANALYTICS_CODE);
  assert.equal(cHit.finalMargin, 23);
  assert.equal(cHit.label, 'Blowout game — final margin 23 points');
  assert.equal(hitInBlowout.grade, 'hit', 'raw HIT grade untouched');

  assert.equal(cMiss.isBlowout, true);
  assert.equal(cMiss.analyticsClass, BLOWOUT_ANALYTICS_CODE);
  assert.equal(cMiss.label, 'Blowout game — final margin 23 points');
  assert.equal(missInBlowout.grade, 'miss', 'raw MISS grade untouched');

  assert.equal(c19.isBlowout, false, '19-point margin stays included under 20+ rule');
  assert.equal(c19.analyticsClass, 'included_non_blowout');
  assert.notEqual(cHit.analyticsClass, 'push');
  assert.notEqual(cHit.analyticsClass, 'void');
});

test('classifyFourthQuarterGhosted verifies exact Q4 zero minutes, positive/partial Q4, DNP, pending, identity, and source', () => {
  const ghostedMiss = {
    gameId: 'g-101',
    playerId: 'p-201',
    grade: 'miss',
    quarterMinutes: {
      gameId: 'g-101',
      playerId: 'p-201',
      source: 'balldontlie_pbp',
      nbaOfficialVerified: true,
      q1ToQ3Seconds: 1620,
      q4Seconds: 0,
    },
  };
  const g1 = classifyFourthQuarterGhosted(ghostedMiss);
  assert.equal(g1.isGhosted, true);
  assert.equal(g1.verified, true);
  assert.equal(g1.analyticsClass, GHOSTED_ANALYTICS_CODE);
  assert.equal(g1.contextualOnly, true);
  assert.equal(g1.excludesFromHitRate, false);
  assert.equal(g1.label, 'Fourth-quarter ghosted — appeared in Q1–Q3 (27:00), played 0:00 in Q4');

  const partialQ4 = classifyFourthQuarterGhosted({
    gameId: 'g-102',
    playerId: 'p-202',
    grade: 'hit',
    quarterMinutes: {
      gameId: 'g-102',
      playerId: 'p-202',
      source: 'nba_official_box_quarter',
      nbaOfficialVerified: true,
      q1ToQ3Seconds: 1500,
      q4Seconds: 12,
    },
  });
  assert.equal(partialQ4.isGhosted, false);
  assert.equal(partialQ4.analyticsClass, 'played_q4');
  assert.equal(partialQ4.partialQ4, true);

  const positiveQ4 = classifyFourthQuarterGhosted({
    gameId: 'g-103',
    playerId: 'p-203',
    grade: 'miss',
    quarterMinutes: {
      gameId: 'g-103',
      playerId: 'p-203',
      source: 'balldontlie_box_quarter',
      q1ToQ3Seconds: 1440,
      q4Seconds: 480,
    },
  });
  assert.equal(positiveQ4.isGhosted, false);
  assert.equal(positiveQ4.analyticsClass, 'played_q4');
  assert.equal(positiveQ4.partialQ4, false);

  // Aggregate minutes only -> MUST remain unknown_unclassified (never infer!)
  const aggOnly = classifyFourthQuarterGhosted({
    gameId: 'g-104',
    playerId: 'p-204',
    grade: 'miss',
    minutes: 28,
  });
  assert.equal(aggOnly.isGhosted, false);
  assert.equal(aggOnly.analyticsClass, 'unknown_unclassified');
  assert.equal(aggOnly.reason, 'missing_quarter_level_data');

  // Missing or mismatched exact identity -> fail closed
  const missingId = classifyFourthQuarterGhosted({
    grade: 'miss',
    quarterMinutes: { source: 'balldontlie_pbp', q1ToQ3Seconds: 1200, q4Seconds: 0 },
  });
  assert.equal(missingId.analyticsClass, 'unknown_unclassified');
  assert.equal(missingId.reason, 'missing_exact_identity');

  const mismatchId = classifyFourthQuarterGhosted({
    gameId: 'g-105',
    playerId: 'p-205',
    grade: 'miss',
    quarterMinutes: {
      gameId: 'g-105',
      playerId: 'p-999',
      source: 'balldontlie_pbp',
      q1ToQ3Seconds: 1200,
      q4Seconds: 0,
    },
  });
  assert.equal(mismatchId.analyticsClass, 'unknown_unclassified');
  assert.equal(mismatchId.reason, 'identity_mismatch');

  // Unverified source -> fail closed
  const unverifiedSource = classifyFourthQuarterGhosted({
    gameId: 'g-106',
    playerId: 'p-206',
    grade: 'miss',
    quarterMinutes: {
      gameId: 'g-106',
      playerId: 'p-206',
      source: 'unverified_scrape',
      q1ToQ3Seconds: 1200,
      q4Seconds: 0,
    },
  });
  assert.equal(unverifiedSource.analyticsClass, 'unknown_unclassified');
  assert.equal(unverifiedSource.reason, 'unverified_source');

  // DNP / injury / zero Q1-Q3 appearance / pending
  const dnp = classifyFourthQuarterGhosted({ gameId: 'g-107', playerId: 'p-207', grade: 'miss', dnp: true });
  assert.equal(dnp.isGhosted, false);
  assert.equal(dnp.analyticsClass, 'dnp_or_no_q1_q3_appearance');

  const zeroQ1Q3 = classifyFourthQuarterGhosted({
    gameId: 'g-108',
    playerId: 'p-208',
    grade: 'miss',
    quarterMinutes: {
      gameId: 'g-108',
      playerId: 'p-208',
      source: 'nba_official_box_quarter',
      q1ToQ3Seconds: 0,
      q4Seconds: 180,
    },
  });
  assert.equal(zeroQ1Q3.isGhosted, false);
  assert.equal(zeroQ1Q3.analyticsClass, 'dnp_or_no_q1_q3_appearance');

  const pending = classifyFourthQuarterGhosted({
    gameId: 'g-109',
    playerId: 'p-209',
    grade: 'pending',
    quarterMinutes: {
      gameId: 'g-109',
      playerId: 'p-209',
      source: 'balldontlie_pbp',
      q1ToQ3Seconds: 1200,
      q4Seconds: 0,
    },
  });
  assert.equal(pending.isGhosted, false);
  assert.equal(pending.analyticsClass, 'unknown_unclassified');
  assert.equal(pending.reason, 'game_pending');
});

test('classifyFourthQuarterGhosted collapses identical duplicate records and fails closed on conflicting duplicates', () => {
  const identicalDup = classifyFourthQuarterGhosted({
    gameId: 'g-200',
    playerId: 'p-300',
    grade: 'miss',
    quarterRecords: [
      { gameId: 'g-200', playerId: 'p-300', source: 'balldontlie_pbp', nbaOfficialVerified: true, q1ToQ3Seconds: 1500, q4Seconds: 0 },
      { gameId: 'g-200', playerId: 'p-300', source: 'balldontlie_pbp', nbaOfficialVerified: true, q1ToQ3Seconds: 1500, q4Seconds: 0 },
    ],
  });
  assert.equal(identicalDup.isGhosted, true);
  assert.equal(identicalDup.dedupedCount, 1);

  const conflictingDup = classifyFourthQuarterGhosted({
    gameId: 'g-201',
    playerId: 'p-301',
    grade: 'miss',
    quarterRecords: [
      { gameId: 'g-201', playerId: 'p-301', source: 'balldontlie_pbp', q1ToQ3Seconds: 1500, q4Seconds: 0 },
      { gameId: 'g-201', playerId: 'p-301', source: 'nba_official_box_quarter', q1ToQ3Seconds: 1500, q4Seconds: 45 },
    ],
  });
  assert.equal(conflictingDup.isGhosted, false);
  assert.equal(conflictingDup.analyticsClass, 'unknown_unclassified');
  assert.equal(conflictingDup.reason, 'conflicting_duplicate_quarter_records');
});

test('summarizeWithBlowoutExclusion handles both BLOWOUT+GHOSTED flags, keeps Ghosted non-excluding, and leaves entries immutable', () => {
  const entries = [
    // 23-pt blowout game -> BOTH hit and miss symmetrically excluded; miss is also GHOSTED!
    Object.freeze({
      gameId: 'g-1',
      playerId: 'p-1',
      player: 'Hit Blowout',
      grade: 'hit',
      finalScoreLabel: 'DEN 95 - LAL 118',
      quarterMinutes: { gameId: 'g-1', playerId: 'p-1', source: 'balldontlie_pbp', q1ToQ3Seconds: 1560, q4Seconds: 0 },
    }),
    Object.freeze({
      gameId: 'g-1',
      playerId: 'p-2',
      player: 'Miss Blowout',
      grade: 'miss',
      finalScoreLabel: 'DEN 95 - LAL 118',
      quarterMinutes: { gameId: 'g-1', playerId: 'p-2', source: 'balldontlie_pbp', q1ToQ3Seconds: 1620, q4Seconds: 0 },
    }),
    // Close game, GHOSTED miss -> MUST remain included in analyticNonBlowout hit rate!
    Object.freeze({
      gameId: 'g-2',
      playerId: 'p-3',
      player: 'Miss Close Ghosted',
      grade: 'miss',
      finalScoreLabel: 'OKC 108 - MIN 103',
      quarterMinutes: { gameId: 'g-2', playerId: 'p-3', source: 'nba_official_box_quarter', nbaOfficialVerified: true, q1ToQ3Seconds: 1320, q4Seconds: 0 },
    }),
    // Close games, played Q4
    Object.freeze({
      gameId: 'g-3',
      playerId: 'p-4',
      player: 'Hit Close 1',
      grade: 'hit',
      finalScoreLabel: 'BOS 110 - NYK 104',
      quarterMinutes: { gameId: 'g-3', playerId: 'p-4', source: 'nba_official_box_quarter', nbaOfficialVerified: true, q1ToQ3Seconds: 1500, q4Seconds: 540 },
    }),
    Object.freeze({
      gameId: 'g-3',
      playerId: 'p-5',
      player: 'Hit Close 2',
      grade: 'hit',
      finalScoreLabel: 'BOS 110 - NYK 104',
      quarterMinutes: { gameId: 'g-3', playerId: 'p-5', source: 'nba_official_box_quarter', nbaOfficialVerified: true, q1ToQ3Seconds: 1400, q4Seconds: 600 },
    }),
    // Missing final score & missing Q4 -> kept and disclosed
    Object.freeze({ player: 'Miss No Margin', grade: 'miss' }),
    // Real void & pending -> untouched
    Object.freeze({ player: 'Void Row', grade: 'void' }),
    Object.freeze({ player: 'Pending Row', grade: 'pending' }),
  ];

  const out = summarizeWithBlowoutExclusion(entries);

  // Raw all-props: 3 hits / 6 decided = 50.0%
  assert.equal(out.raw.hits, 3);
  assert.equal(out.raw.misses, 3);
  assert.equal(out.raw.decided, 6);
  assert.equal(out.raw.hitRatePct, 50.0);
  assert.equal(out.raw.voids, 1);
  assert.equal(out.raw.pending, 1);

  // Excluded blowout: 2 rows (1 hit, 1 miss)
  assert.equal(out.excluded.total, 2);
  assert.equal(out.excluded.hits, 1);
  assert.equal(out.excluded.misses, 1);

  // Analytic non-blowout: 2 hits / 4 decided = 50.0% (close GHOSTED miss stays INCLUDED!)
  assert.equal(out.analyticNonBlowout.hits, 2);
  assert.equal(out.analyticNonBlowout.misses, 2);
  assert.equal(out.analyticNonBlowout.decided, 4);
  assert.equal(out.analyticNonBlowout.hitRatePct, 50.0);

  // Ghosted contextual summary
  assert.equal(out.ghostedSummary.ghostedCount, 3);
  assert.equal(out.ghostedSummary.bothBlowoutAndGhostedCount, 2);
  assert.equal(out.ghostedSummary.playedQ4Count, 2);
  assert.equal(out.ghostedSummary.dnpOrNoQ1Q3Count, 1);
  assert.equal(out.ghostedSummary.unknownCount, 2);
  assert.equal(out.ghostedSummary.excludesFromHitRate, false);

  // Row 1 has both flags simultaneously
  assert.equal(out.annotated[1].blowoutAnalytics.isBlowout, true);
  assert.equal(out.annotated[1].ghostedAnalytics.isGhosted, true);

  // Discloses missing margin row and methodology
  assert.equal(out.missingMarginCount, 1);
  assert.match(out.methodology, /both hits and misses/i);
  assert.match(out.methodology, /final margin >= 20 points/i);
  assert.match(out.methodology, /contextual only/i);
});

