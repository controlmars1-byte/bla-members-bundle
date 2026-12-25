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
test('there is artwork for every ball, the old 1 to 10 row is gone, and the only thing a ball can change is the member\'s own cash out', () => {
  assert.equal(MAX, 7);
  for (let i = 1; i <= MAX; i++) assert.ok(statSync(new URL(`../site/art/ladder/balls/${i}.webp`, import.meta.url)).size < 60000);
  assert.doesNotMatch(read('site/gemini/street-arena.js') + read('site/gemini/street-arena.css'), /sa-strip/);
  assert.deepEqual([...read('site/gemini/ladder-balls.js').matchAll(/action: "([a-z-]+)"/g)].map(m => m[1]), ['cashout']);
  assert.equal((read('site/gemini/ladder-balls.js').match(/method:/g) || []).length, 1);
});
