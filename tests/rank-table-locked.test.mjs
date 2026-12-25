import test from 'node:test';
import assert from 'node:assert/strict';
import { SEASON_RANK_PRESETS } from '../site/court-kings/player-stats.mjs';
import { QUEEN_MIN_MPG } from '../site/court-kings/queen-signal.mjs';

// LOCKED by the owner/admin on 25 Dec 2026. This test is the lock: do not edit it, or the numbers it guards,
// unless the owner has said "unlock" in so many words. A request to "change", "tweak" or "try" a number is not an unlock.
test('season rank table is locked', () => {
  assert.deepEqual(SEASON_RANK_PRESETS.map(p => [p.code, p.top, p.also || null]), [
    ['PRA', 50, null], ['PR', 50, null], ['PTS', 50, null], ['PA', 50, null],
    ['RA', 30, null], ['REB', 30, null], ['AST', 20, null], ['3PM', 20, null],
    ['STL', 10, null], ['BLK', 15, 'REB'],
  ]);
  assert.ok(Object.isFrozen(SEASON_RANK_PRESETS));
});
test('Queen minutes rule is locked at 28', () => { assert.equal(QUEEN_MIN_MPG, 28); });
