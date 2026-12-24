import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOWOUT_MARGIN_THRESHOLD,
  BLOWOUT_ANALYTICS_CODE,
  parseOfficialFinalMargin,
  classifyBlowoutAnalytics,
  summarizeWithBlowoutExclusion,
} from '../site/court-kings/blowout-analytics.mjs';

test('parseOfficialFinalMargin reads explicit margin, scores, or finalScoreLabel and returns null when unavailable or pending', () => {
  assert.equal(parseOfficialFinalMargin({ grade: 'miss', finalMargin: 23 }), 23);
  assert.equal(parseOfficialFinalMargin({ grade: 'hit', awayScore: 98, homeScore: 121 }), 23);
  assert.equal(parseOfficialFinalMargin({ grade: 'miss', finalScoreLabel: 'Final: DEN 98 – LAL 121' }), 23);
  assert.equal(parseOfficialFinalMargin({ grade: 'hit', finalScoreLabel: 'BOS 114 - MIA 94' }), 20);
  assert.equal(parseOfficialFinalMargin({ grade: 'pending', awayScore: 98, homeScore: 121 }), null);
  assert.equal(parseOfficialFinalMargin({ grade: 'miss' }), null);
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

test('summarizeWithBlowoutExclusion keeps raw unfiltered hit rate separate from analytic non-blowout view and discloses missing margins', () => {
  const entries = [
    // 23-pt blowout game -> BOTH hit and miss symmetrically excluded!
    { player: 'Hit Blowout', grade: 'hit', finalScoreLabel: 'DEN 95 - LAL 118' },
    { player: 'Miss Blowout', grade: 'miss', finalScoreLabel: 'DEN 95 - LAL 118' },
    // Close games -> kept
    { player: 'Hit Close 1', grade: 'hit', finalScoreLabel: 'BOS 110 - NYK 104' },
    { player: 'Hit Close 2', grade: 'hit', finalScoreLabel: 'OKC 108 - MIN 103' },
    { player: 'Miss Close 1', grade: 'miss', finalScoreLabel: 'OKC 108 - MIN 103' },
    // Missing final score -> kept and counted in missingMarginCount (never guessed!)
    { player: 'Miss No Margin', grade: 'miss' },
    // Real void & pending -> untouched
    { player: 'Void Row', grade: 'void' },
    { player: 'Pending Row', grade: 'pending' },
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

  // Analytic non-blowout: 2 hits / 4 decided = 50.0%
  assert.equal(out.analyticNonBlowout.hits, 2);
  assert.equal(out.analyticNonBlowout.misses, 2);
  assert.equal(out.analyticNonBlowout.decided, 4);
  assert.equal(out.analyticNonBlowout.hitRatePct, 50.0);

  // Discloses missing margin row
  assert.equal(out.missingMarginCount, 1);
  assert.match(out.methodology, /both hits and misses/i);
  assert.match(out.methodology, /final margin >= 20 points/i);
});
