import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const js = readFileSync(new URL('../site/gemini/street-hoop.js', import.meta.url), 'utf8');
const win = {}; new Function('window', js)(win);
const H = win.CKStreetHoop;

test('the slingshot is only a toy: no requests, no storage, no coins', () => {
  assert.doesNotMatch(js, /fetch\(|localStorage|sessionStorage|XMLHttpRequest|header-balance|bankroll/);
});
test('pulling down and back sends the ball up and forward; a weak or upward pull never scores', () => {
  const s = H.shot(57.6, 25.5, [-1, 8.7]);
  assert.ok(s.vx > 0 && s.up > 0);
  for (const pull of [[0, 0], [0, -9], [2, 3]]) assert.equal(H.shot(57.6, 25.5, pull).call, 'miss');
  assert.ok(Math.hypot(...H.clampPull(50, 50)) <= H.MAX + 1e-9);
});
test('wind bends a shot the way the compass points, and is the only random part', () => {
  assert.equal(js.split('Math.random').length - 1, 1, 'used once, to pick the next wind');
  const pull = [-1, 8.7], off = (wind) => H.shot(57.6, 25.5, pull, 1, wind).off;
  assert.ok(off({ deg: 0, speed: 12 }) > off(null) + 1, 'blows right');
  assert.ok(off({ deg: 180, speed: 12 }) < off(null) - 1, 'blows left');
  assert.ok(off({ deg: 0, speed: 20 }) > off({ deg: 0, speed: 5 }), 'stronger wind pushes further');
  for (let i = 0; i < 200; i++) { const w = H.newWind(); assert.ok(w.speed >= 3 && w.speed <= 20 && w.deg >= 0 && w.deg < 360); }
  assert.doesNotMatch(js, /createElementNS\(NS, "circle"\)/, 'no aiming dots');
});
test('Level 1 is very hard, and every level up makes the hoop easier', () => {
  const share = (level) => {
    let hits = 0, all = 0;
    for (let a = 5; a < 14; a += 0.1) for (let b = -6; b < 6; b += 0.1) { all++; if (H.shot(57.6 + b, 25.5 + a, [b, a], level).call === 'in') hits++; }
    return hits / all;
  };
  const all = Array.from({ length: 10 }, (_, i) => share(i + 1));
  assert.ok(all[0] > 0 && all[0] < 0.06, 'rare at Level 1: ' + all[0]);
  for (let i = 1; i < 10; i++) assert.ok(all[i] > all[i - 1], `Level ${i + 1} is easier than Level ${i}`);
  assert.ok(all[9] > all[0] * 5, 'much easier at Level 10');
  assert.equal(H.help(0), 0); assert.equal(H.help(99), H.help(10));
});
test('a scoring shot really passes through the middle of the rim on the way down', () => {
  let s; for (let b = -3; b < 3 && s?.call !== 'in'; b += 0.02) s = H.shot(57.6 + b, 25.5 + 8.7, [b, 8.7]);
  assert.equal(s.call, 'in'); assert.ok(Math.abs(s.off) <= H.RIM.open); assert.ok(-s.up + H.G * s.land > 0);
});
