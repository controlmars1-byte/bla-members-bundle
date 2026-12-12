import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateKelly, decimalPropPrice, kellyHistoryRate, kellyRateForSamples } from '../site/kelly/calculator.mjs';

const input = { bankroll: 1000, odds: 2, winPercent: 55 };
function near(actual, expected) { assert.ok(Math.abs(actual - expected) < 1e-9, actual + ' ≈ ' + expected); }

test('verified $1,000 / 2.00 / 55% example; Half Kelly defaults', () => {
  const full = calculateKelly({ ...input, fraction: 1 });
  near(full.impliedPercent, 50); near(full.edgePercent, 5); near(full.fullPercent, 10);
  near(full.selectedPercent, 10); assert.equal(full.fullStake, 100); assert.equal(full.selectedStake, 100);
  assert.equal(full.capped, false); assert.equal(full.noBet, false);
  const half = calculateKelly(input);
  near(half.selectedPercent, 5); assert.equal(half.selectedStake, 50);
  const quarter = calculateKelly({ ...input, fraction: .25 });
  near(quarter.selectedPercent, 2.5); assert.equal(quarter.selectedStake, 25);
});

test('adjustable and default caps do not modify full Kelly; zero cap disables the selected stake', () => {
  const cap = calculateKelly({ ...input, capPercent: 2 });
  assert.equal(cap.fullStake, 100); assert.equal(cap.selectedPercent, 2); assert.equal(cap.selectedStake, 20); assert.equal(cap.capped, true);
  const automatic = calculateKelly({ ...input, winPercent: 75 });
  assert.equal(automatic.fullStake, 500); assert.equal(automatic.selectedPercent, 10); assert.equal(automatic.selectedStake, 100); assert.equal(automatic.capped, true);
  assert.equal(calculateKelly({ ...input, capPercent: 0 }).selectedStake, 0);
  const cents = calculateKelly({ ...input, bankroll: '99.99', capPercent: 2 });
  assert.equal(cents.selectedStake, 1.99);
});

test('break even and negative edge cannot produce a positive stake', () => {
  for (const winPercent of [50, 49, 1]) {
    const r = calculateKelly({ ...input, winPercent });
    assert.ok(r.edgePercent <= 0); assert.equal(r.noBet, true); assert.equal(r.fullStake, 0); assert.equal(r.selectedStake, 0);
  }
  const r = calculateKelly({ ...input, odds: 1.25, winPercent: 80 });
  assert.equal(r.noBet, true); assert.equal(r.selectedStake, 0);
  assert.equal(calculateKelly({ ...input, winPercent: 50.01 }).noBet, false);
});

test('does not calculate for omitted, mixed, invalid, or out-of-range inputs', () => {
  for (const changes of [{ winPercent: '' }, { winPercent: 0 }, { winPercent: 100 }, { odds: '1.00' },
    { odds: '-110' }, { odds: '+100' }, { bankroll: '$1000' }, { bankroll: 0 }, { bankroll: Infinity },
    { fraction: .75 }, { capPercent: -1 }, { capPercent: '101' }, { odds: '2.00 guess' }]) {
    assert.equal(calculateKelly({ ...input, ...changes }), null, JSON.stringify(changes));
  }
  assert.equal(decimalPropPrice('2.00'), 2);
  assert.equal(decimalPropPrice(undefined), null);
});

test('historical rate helpers preserve sample qualifiers but do not yield a win estimate', () => {
  assert.deepEqual(kellyHistoryRate({ hit: 4, of: 5, pct: 100 }, 5), { pct: 80, hit: 4, of: 5 });
  assert.equal(kellyHistoryRate({ hit: 6, of: 5 }, 5), null);
  assert.deepEqual(kellyHistoryRate({ pct: 73 }, 10), { pct: 73 });
  assert.deepEqual(kellyRateForSamples([2, 2, 3, 1, 2], 5, 2, 'at-least'), { pct: 80, hit: 4, of: 5 });
  assert.deepEqual(kellyRateForSamples([2, 2, 3, 1, 2], 5, 2, 'over'), { pct: 20, hit: 1, of: 5 });
  assert.equal(kellyRateForSamples([2, 2, 3, 1, 2], 5, 2, 'unknown'), null);
});
