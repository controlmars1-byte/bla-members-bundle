import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const win = { addEventListener() {} };
for (const f of ['street-arena', 'ladder-hud']) new Function('window', read(`site/gemini/${f}.js`))(win);
const arena = win.CKStreetArena, hud = win.CKLadderHud;

test('courts are green only when won, orange when pending, and grey after that', () => {
  const s = { done: 6, level: 7, status: 'PENDING' };
  assert.deepEqual([1, 6, 7, 8, 10].map((n) => arena.courtState(n, s)), ['hit', 'hit', 'pending', 'future', 'future']);
  assert.equal(arena.courtState(7, { ...s, status: 'MISS' }), 'miss');
  assert.equal(arena.courtState(7, { ...s, status: 'REPLAY' }), 'pending');
  assert.equal(arena.courtState(1, { done: 0, level: 0 }), 'future');
  assert.deepEqual([5, 6, 7, 8].map((n) => arena.courtLabel(n, s)), ['L5', 'L6 • HIT', 'LEVEL 7 • PENDING', 'L8']);
  assert.match(arena.summary(s), /Levels 1 to 6 won\. Level 7 is pending/);
  assert.match(arena.summary({ done: 0, level: 0 }), /unavailable/);
});
test('ten courts climb the picture in order', () => {
  assert.equal(arena.COURTS.length, 10);
  const y = arena.COURTS.map((_, i) => arena.project(i + 1, 0.5, 0.5)[1]);
  for (let i = 1; i < 10; i++) assert.ok(y[i] < y[i - 1]);
});
test('the arena only displays: no requests, no storage, and the ball needs a won court', () => {
  const js = read('site/gemini/street-arena.js');
  assert.doesNotMatch(js, /fetch\(|localStorage|sessionStorage|XMLHttpRequest/);
  assert.match(js, /const seatOf = \(state\) => own \|\| state\.done;/, "the member's own ladder first, then the last won court");
  assert.match(js, /ball\.hidden = seat < 1/);
  assert.match(read('site/gemini/ladder-balls.js'), /CKStreetArena\?\.seat\?\.\(at && at\.level/);
  assert.match(read('site/gemini/street-arena.css'), /prefers-reduced-motion:reduce/);
  for (const f of ['street-steps-3.webp', 'hoop-back.webp', 'hoop-front.webp', 'ball-spin.webp', 'token-chest.webp', 'token-digits.webp', 'token-frame.webp', 'flame-red.webp', 'flame-gold.webp', 'net-sparks.webp', 'money-ball.webp', 'lit-square.webp', 'token-rank-1.webp', 'badge-10.webp']) assert.ok(statSync(new URL('../site/art/ladder/' + f, import.meta.url)).size < 400000);
});
test('settled balance is real or unavailable, and no projection is made up', () => {
  const m = hud.hudModel({ official: { level: 7, compound: { complete: true, multiplier: 2, startStake: 50, stakeNow: 100, missingDays: [] } } });
  assert.equal(m.balance, '100.00 coins');
  assert.equal(hud.hudModel({ official: { level: 7, compound: { complete: false, missingDays: [3], startStake: 50 } } }).balance, 'Unavailable');
  const html = read('site/challenge-center.html');
  assert.equal((html.match(/data-sa-projected>Unavailable</g) || []).length, 3);
  assert.doesNotMatch(read('site/gemini/street-arena.js') + html, /1,053\.17|1,579\.76/);
});

test('the token count is spelled out in painted digits, centred, and never shown for a missing value', () => {
  const d = arena.coinDigits('304');
  assert.deepEqual(d.map((x) => x.i), [3, 0, 4]);
  assert.ok(d[0].dx < 0 && d[0].dy > 0 && d.at(-1).dy < 0, 'climbs to the right');
  assert.equal(arena.coinDigits('12,346').length, 6);
  assert.ok(arena.coinDigits('1,234,567')[0].fit < 1, 'a very long balance shrinks to fit');
  for (const bad of ['—', '', 'abc']) assert.deepEqual(arena.coinDigits(bad), []);
});

test('the ball starts as black splatter, then orange, green from the middle and gold on the last level', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 9, 10].map(arena.skin), ['black', 'black', 'classic', 'classic', 'green', 'green', 'gold']);
});
