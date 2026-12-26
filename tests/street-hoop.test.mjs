import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const js = readFileSync(new URL('../site/gemini/street-hoop.js', import.meta.url), 'utf8');
const win = {}; new Function('window', js)(win);
const H = win.CKStreetHoop;

test('the slingshot is only a toy: no requests, no storage, no coins, no dice roll', () => {
  assert.doesNotMatch(js, /fetch\(|localStorage|sessionStorage|XMLHttpRequest|Math\.random|header-balance|bankroll/);
});
test('pulling down and back sends the ball up and forward; a weak or upward pull never scores', () => {
  const s = H.shot(57.6, 25.5, [-1, 8.7]);
  assert.ok(s.vx > 0 && s.up > 0);
  for (const pull of [[0, 0], [0, -9], [2, 3]]) assert.equal(H.shot(57.6, 25.5, pull).call, 'miss');
  assert.ok(Math.hypot(...H.clampPull(50, 50)) <= H.MAX + 1e-9);
});
test('every court can score, but it stays rare', () => {
  for (const [x, y] of [[23.9, 45.6], [38, 37], [57.6, 25.5], [76, 16]]) {
    let hits = 0, all = 0;
    for (let a = 1; a < 14; a += 0.1) for (let b = -9; b < 9; b += 0.1) { if (Math.hypot(a, b) > 14) continue; all++; if (H.shot(x + b, y + a, [b, a]).call === 'in') hits++; }
    assert.ok(hits > 0, 'possible'); assert.ok(hits / all < 0.05, 'rare: ' + hits / all);
  }
});
test('a scoring shot really passes through the middle of the rim on the way down', () => {
  let s; for (let b = -3; b < 3 && s?.call !== 'in'; b += 0.02) s = H.shot(57.6 + b, 25.5 + 8.7, [b, 8.7]);
  assert.equal(s.call, 'in'); assert.ok(Math.abs(s.off) <= H.RIM.open); assert.ok(-s.up + H.G * s.land > 0);
});
