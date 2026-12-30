import test from 'node:test';
import assert from 'node:assert/strict';
import { makeGlide, makePacer, makeSharpness, trail, writer } from '../smooth.js';

// The times between pictures on a 120-a-second phone that could not keep up, taken from a real screen recording (milliseconds).
const REAL = [16, 9, 16, 9, 18, 29, 6, 22, 16, 8, 17, 9, 19, 6, 17, 9, 27, 24, 24, 8, 8, 18, 26, 25, 6, 17, 8, 16, 9, 17, 9, 16, 9, 17, 8, 16, 25, 25, 16, 17];
const STEP = 1 / 60, SPEED = 30.95;
const spread = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length * 0.95)] / Math.max(1e-9, s[Math.floor(s.length * 0.05)]); };

test('however unevenly pictures arrive, the racer and the camera move by the time that passed', () => {
  const p = { x: 0, y: 0.9, z: 0, facing: 0 }, glide = makeGlide(), rig = { x: 0, y: 9, z: -14 }; glide.reset(p); let bank = 0, was = { ...rig }, at = 0, old = 0, cam = rig.z; const racer = [], camera = [], stepped = [];
  for (let i = 0; i < 400; i++) { const dt = REAL[i % REAL.length] / 1000; bank += dt; const z0 = p.z; while (bank >= STEP) { glide.before(p); p.z += SPEED * STEP; bank -= STEP; } const s = glide.at(p, bank / STEP, dt), to = { x: 0, y: 9, z: s.z - 14 }; trail(rig, was, to, dt); was = to;
    if (i > 60) { racer.push((s.z - at) / dt); camera.push((rig.z - cam) / dt); stepped.push((p.z - old) / dt); } at = s.z; cam = rig.z; old = z0 === p.z ? old : p.z; }
  assert.ok(spread(racer) < 1.001, 'racer ' + spread(racer)); assert.ok(spread(camera) < 1.01, 'camera ' + spread(camera)); assert.ok(spread(stepped) > 3, 'showing the latest step would judder');
});

test('the camera trails by the same distance at 30, 60 and 120 pictures a second', () => {
  const lags = [30, 60, 120].map((fps) => { const rig = { x: 0, y: 0, z: 0 }; let from = { x: 0, y: 0, z: 0 }; for (let i = 1; i <= fps * 4; i++) { const to = { x: 0, y: 0, z: SPEED * i / fps }; trail(rig, from, to, 1 / fps); from = to; } return from.z - rig.z; });
  assert.ok(Math.max(...lags) - Math.min(...lags) < 1e-6); assert.ok(Math.abs(lags[0] - 4.228) < 0.01, 'the same distance as before at 60: ' + lags[0]);
});

test('a reset is a cut, a small server correction is eased, and a big one is a cut', () => {
  const g = makeGlide(), p = { x: 0, y: 1, z: 100, facing: 0 }; g.reset(p); g.before(p); p.z = 60; assert.equal(g.at(p, 0.5).z, 60, 'back to the checkpoint, not a flight there');
  g.reset(p); g.at(p, 1); const q = { ...p, x: 2 }; g.correct(q); const first = g.at(q, 1, 1 / 60).x; assert.ok(first > 0 && first < 0.5, 'eases over: ' + first); for (let i = 0; i < 90; i++) g.at(q, 1, 1 / 60); assert.equal(g.shown.x, 2);
  g.correct({ ...q, z: 200 }); assert.equal(g.at({ ...q, z: 200 }, 1, 1 / 60).z, 200);
});

test('a phone that cannot fill a 120 screen settles on every second refresh, evenly; others are left alone', () => {
  const run = (gaps, n = 600) => { const pace = makePacer(), drawn = []; let now = 0; for (let i = 0; i < n; i++) { now += gaps[i % gaps.length]; if (pace.due(now)) drawn.push(now); } return { pace, drawn }; };
  const T = 1000 / 120, busy = run([T, 2 * T, T, 2 * T, 3 * T]); assert.equal(busy.pace.half, true);
  const pace = busy.pace; let now = busy.drawn.at(-1) + T * 40, at = []; for (let i = 0; i < 200; i++) { now += T; if (pace.due(now)) at.push(now); } const steps = at.slice(5).map((t, i) => t - at[i + 4]); assert.ok(steps.every((s) => Math.abs(s - 2 * T) < 0.01), 'every second refresh');
  assert.equal(run([T]).drawn.length, 600, 'a fast phone keeps all 120'); assert.equal(run([1000 / 60, 1000 / 30]).pace.half, false, 'never halves a 60 screen'); assert.equal(run([1000 / 90, 2000 / 90]).pace.half, false, 'or a 90 screen');
  const lobby = makePacer(); let shown = 0, t = 0; for (let i = 0; i < 600; i++) { t += T; if (lobby.due(t, false)) shown++; } assert.ok(shown > 300 && shown < 380, 'the lobby draws 60: ' + shown);
});

test('sharpness steps down only while pictures are late, and stops at the floor', () => {
  const seen = [], s = makeSharpness({ top: 1.5, floor: 1, apply: (v) => seen.push(v) }); for (let i = 0; i < 300; i++) s.sample(16.7, 16.7); assert.deepEqual(seen, [1.5]);
  for (let i = 0; i < 400; i++) s.sample(i % 3 ? 16.7 : 33.4, 16.7); assert.deepEqual(seen, [1.5, 1.3, 1.1, 1]); s.set(0.75); assert.equal(seen.at(-1), 0.75);
});

test('text is written only when it changes', () => { let writes = 0; const el = { set textContent(v) { writes++; } }, put = writer(); for (const v of ['a', 'a', 'b', 'b', 'b', 'a']) put(el, v); assert.equal(writes, 3); });
