import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeSlipItem,
  applySlipSelectionRule,
  computeSlipReviewSummary,
  computeSimulatedKellyStake,
} from '../site/court-kings/slip-drawer.js';

const lukaReg = normalizeSlipItem({
  id: 'luka-reg',
  player: 'Luka Doncic',
  gameKey: 'DEN-LAL',
  market: 'pts',
  side: 'over',
  line: 34.5,
  decimalOdds: 1.91,
  americanOdds: '-109',
  bookmaker: 'DraftKings',
  source: 'DraftKings Live Slate',
  quotedAt: '2026-12-23T19:01Z',
  isQueenAltLine: false,
});

const lukaAlt = normalizeSlipItem({
  id: 'luka-alt',
  player: 'Luka Doncic',
  gameKey: 'DEN-LAL',
  market: 'pts',
  side: 'over',
  line: 24.5,
  decimalOdds: 1.15,
  americanOdds: '-660',
  bookmaker: 'DraftKings',
  source: 'DraftKings Live Slate',
  quotedAt: '2026-12-23T06:07Z',
  isQueenAltLine: true,
});

const reavesReg = normalizeSlipItem({
  id: 'reaves-reg',
  player: 'Austin Reaves',
  gameKey: 'DEN-LAL',
  market: 'pts',
  side: 'over',
  line: 23.5,
  decimalOdds: 1.9,
  americanOdds: '-111',
  bookmaker: 'DraftKings',
  isQueenAltLine: false,
});

const reavesAlt = normalizeSlipItem({
  id: 'reaves-alt',
  player: 'Austin Reaves',
  gameKey: 'DEN-LAL',
  market: 'pts',
  side: 'over',
  line: 17.5,
  decimalOdds: 1.24,
  americanOdds: '-411',
  bookmaker: 'DraftKings',
  source: 'DraftKings Live Slate',
  quotedAt: '2026-12-23T06:07Z',
  isQueenAltLine: true,
});

const thirdAlt = normalizeSlipItem({
  id: 'jokic-alt',
  player: 'Nikola Jokic',
  gameKey: 'DEN-LAL',
  market: 'pts',
  side: 'over',
  line: 19.5,
  decimalOdds: 1.2,
  bookmaker: 'DraftKings',
  isQueenAltLine: true,
});

test('regular-line slip holds max 1 selection and never mixes with alternate', () => {
  const s1 = applySlipSelectionRule([], lukaReg);
  assert.equal(s1.added, true);
  assert.equal(s1.items.length, 1);

  // Adding a second regular line replaces the first (no 2 regular lines)
  const s2 = applySlipSelectionRule(s1.items, reavesReg);
  assert.equal(s2.items.length, 1);
  assert.equal(s2.items[0].id, 'reaves-reg');

  // An alternate line on top of a regular line is refused, and the regular line stays
  const s3 = applySlipSelectionRule(s1.items, reavesAlt);
  assert.equal(s3.added, false);
  assert.match(s3.reason, /needs another ALT line/);
  assert.deepEqual(s3.items.map(i => i.id), ['luka-reg']);
  // The same player and stat may still switch between the two lines
  assert.equal(applySlipSelectionRule(s1.items, lukaAlt).items[0].isQueenAltLine, true);
});

test('alternate-only slip allows up to 2 distinct alternates, blocks 3rd leg, and replaces same player/event/market', () => {
  const s1 = applySlipSelectionRule([], lukaAlt);
  assert.equal(s1.items.length, 1);

  const s2 = applySlipSelectionRule(s1.items, reavesAlt);
  assert.equal(s2.added, true);
  assert.equal(s2.items.length, 2);

  // 3rd alternate leg is rejected
  const s3 = applySlipSelectionRule(s2.items, thirdAlt);
  assert.equal(s3.added, false);
  assert.equal(s3.items.length, 2);

  // A regular line can't push its way into a pair of alternates
  const blocked = applySlipSelectionRule(s2.items, lukaReg);
  assert.equal(blocked.added, false);
  assert.equal(blocked.items.length, 2);
  // On its own, the same player and stat can switch back to the regular line
  const s4 = applySlipSelectionRule(s1.items, lukaReg);
  assert.equal(s4.items.length, 1);
  assert.equal(s4.items[0].id, 'luka-reg');
  assert.equal(s4.items[0].isQueenAltLine, false);

  // Source identity, line, odds, and timestamp are preserved separately
  assert.equal(lukaAlt.source, 'DraftKings Live Slate');
  assert.equal(lukaAlt.quotedAt, '2026-12-23T06:07Z');
  assert.equal(reavesAlt.line, 17.5);
  assert.equal(reavesAlt.decimalOdds, 1.24);
});

test('combined multi odds stay unavailable without verifiedCombinedQuote (never multiplied)', () => {
  const single = computeSlipReviewSummary([lukaAlt], 10);
  assert.equal(single.combinedDecimalOdds, 1.15);
  assert.equal(single.combinedQuoteUnavailable, false);

  const multiNoQuote = computeSlipReviewSummary([lukaAlt, reavesAlt], 10);
  assert.equal(multiNoQuote.combinedDecimalOdds, null);
  assert.equal(multiNoQuote.combinedQuoteUnavailable, true);
  assert.equal(multiNoQuote.estimatedReturn, null);

  const multiWithQuote = computeSlipReviewSummary([lukaAlt, reavesAlt], 10, { verifiedCombinedQuote: 1.38 });
  assert.equal(multiWithQuote.combinedDecimalOdds, 1.38);
  assert.equal(multiWithQuote.combinedQuoteUnavailable, false);
  assert.equal(multiWithQuote.estimatedReturn, 13.8);
});

test('simulated Full/Half Kelly requires validated calibrated probability and positive edge', () => {
  // Unverified probability (e.g., raw L10 hit rate) rejected
  const unverified = computeSimulatedKellyStake({
    calibratedProb: 0.89,
    calibratedProbVerified: false,
    decimalOdds: 1.15,
    bankroll: 100,
    mode: 'half',
  });
  assert.equal(unverified.available, false);

  // Non-positive edge rejected
  const negEdge = computeSimulatedKellyStake({
    calibratedProb: 0.5,
    calibratedProbVerified: true,
    decimalOdds: 1.8,
    bankroll: 100,
    mode: 'full',
  });
  assert.equal(negEdge.available, false);

  // Valid calibrated positive edge computes Full & Half Kelly within balance
  const full = computeSimulatedKellyStake({
    calibratedProb: 0.6,
    calibratedProbVerified: true,
    decimalOdds: 2.0,
    bankroll: 100,
    mode: 'full',
  });
  const half = computeSimulatedKellyStake({
    calibratedProb: 0.6,
    calibratedProbVerified: true,
    decimalOdds: 2.0,
    bankroll: 100,
    mode: 'half',
  });
  assert.equal(full.available, true);
  assert.equal(full.stake, 20);
  assert.equal(half.available, true);
  assert.equal(half.stake, 10);
});
