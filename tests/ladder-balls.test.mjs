import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const win = {}; new Function('window', read('site/gemini/ladder-balls.js'))(win);
const { entries, MAX } = win.CKLadderBalls;

test('one ball for each real entry, and none when the member is in no ladder', () => {
  assert.deepEqual(entries({}), []);
  assert.deepEqual(entries({ follow: { following: false }, own: null }), []);
  assert.deepEqual(entries({ own: { finished: true, level: 10 } }), []);
  const both = entries({
    follow: { following: true, target: 'tiffany_ai', followedLadder: { sourceLabel: 'Tiffany AI', level: 7, pendingBet: { odds: 1.55, legs: [{ player: 'A Guard', line: 'Over 9.5', market: 'Points' }] } } },
    own: { level: 2, finished: false, pick: { status: 'PENDING', odds: 1.8, legs: [{ player: 'B Center', side: 'over', lineNum: 8.5, market: 'REB' }] } },
  });
  assert.deepEqual(both.map(e => [e.name, e.level, e.picks, e.odds, e.status]), [
    ['Tiffany AI', 7, ['A Guard Over 9.5 Points'], 1.55, 'Pending'], ['My own ladder', 2, ['B Center Over 8.5 REB'], 1.8, 'Pending']]);
});
test('a ladder without a published pick says so and never invents one', () => {
  const [e] = entries({ follow: { following: true, target: 'x', targetName: 'Sam', currentLevel: 3, followedLadder: { pendingBet: { placeholder: true, legs: [] } } } });
  assert.deepEqual([e.name, e.level, e.picks, e.odds, e.status], ['Sam', 3, [], null, 'Next pick not published yet']);
});
test('every joined ladder is its own ball, with its own level, coins and swap', () => {
  const f = (target, o = {}) => ({ following: true, target, targetName: target, entryPaid: true, coins: 80, myLevel: 5, wins: 4, canCashOut: true, canSwap: true, followedLadder: { sourceLabel: target, level: 2, pendingBet: null }, ...o });
  const list = entries({ follow: { ...f('a'), ladders: [f('a'), f('b', { canCashOut: false, canSwap: false })] }, own: { level: 1, finished: false, paid: true, stake: 50 } });
  assert.deepEqual(list.map(e => [e.target, e.level, e.coins, e.canCashOut, e.canSwap]), [['a', 5, 80, true, true], ['b', 5, 80, false, false], ['own', 1, 50, false, true]]);
  assert.equal(entries({ follow: { ladders: Array.from({ length: 9 }, (_, i) => f('m' + i)) } }).length, 7);
});
test('there is artwork for every ball, the old 1 to 10 row is gone, and a ball can only cash out a ladder', () => {
  assert.equal(MAX, 7);
  for (let i = 1; i <= MAX; i++) assert.ok(statSync(new URL(`../site/art/ladder/balls/${i}.webp`, import.meta.url)).size < 60000);
  assert.doesNotMatch(read('site/gemini/street-arena.js') + read('site/gemini/street-arena.css'), /sa-strip/);
  assert.deepEqual([...read('site/gemini/ladder-balls.js').matchAll(/action: "([a-z-]+)"/g)].map(m => m[1]), ['cashout', 'cashout']);
  assert.equal((read('site/gemini/ladder-balls.js').match(/method:/g) || []).length, 1);
  assert.doesNotMatch(read('site/gemini/ladder-balls.js'), /Swap this ladder to|data-swap-to|data-swap-go/);
});
