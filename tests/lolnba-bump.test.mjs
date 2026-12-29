import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHeat } from '../lolnba-heat.mjs';
import { SIM } from '../site/game/shared/constants.js';
import { groundAt } from '../site/game/shared/course.js';
import { makePlayerState } from '../site/game/shared/sim.js';
import { KART, canTouch, coast, modeOf, raceStep, startPlace, touch } from '../site/game/shared/race-step.js';
import { NETS, SEED, play, rand } from './helpers-lolnba-phones.mjs';

const kart = (more) => ({ seat: 1, x: 0, y: 0, z: 100, vx: 0, vz: 30.95, grounded: true, hit: false, ...more });
// Steers at the other racer most of the time, and somewhere else now and then.
const chase = (side, seed) => { const r = rand(seed); let until = 0, x = 0; return (t) => { if (t >= until) { until = t + 10 + Math.floor(r() * 50); x = r() < 0.6 ? side : r() * 2 - 1; } return { x }; }; };
const overlap = (a, b) => Math.abs(a.y - b.y) >= KART.high ? 0 : Math.max(0, Math.min(KART.wide - Math.abs(a.x - b.x), KART.long - Math.abs(a.z - b.z)));

test('two karts that touch are pushed apart, the same way whoever is asked first', () => {
  const [a, b] = [kart({ x: -1, vx: 9 }), kart({ seat: 2, x: 1, vx: -9 })], [p, q] = touch(a, b, 0), [q2, p2] = touch(b, a, 0);
  assert.deepEqual([p, q], [p2, q2]); assert.ok(p.vx < -6 && q.vx > 6); assert.equal(p.vz, 30.95); assert.equal(q.vz, 30.95);
  assert.equal(touch(kart(), kart({ seat: 2, x: KART.wide }), 0), null, 'side by side'); assert.equal(touch(kart(), kart({ seat: 2, z: 100 + KART.long }), 0), null, 'one behind the other'); assert.equal(touch(kart(), kart({ seat: 2, y: KART.high }), 0), null, 'jumping over');
  assert.equal(touch(kart({ x: -1, vx: -5 }), kart({ seat: 2, x: 1, vx: 5 }), 0), null, 'already moving apart');
  const [c, d] = touch(kart(), kart({ seat: 2 }), 0); assert.ok(c.vx < 0 && d.vx > 0, 'in the very same place, the seat decides'); assert.deepEqual(touch(kart({ seat: 2 }), kart(), 0), [d, c]);
});

test('nobody drives through a slower racer in front, and nobody is pushed forward', () => {
  for (const [front, name] of [[{ vz: 30.95, hit: true }, 'hit by a turtle'], [{ vz: 17.3 }, 'slowed by a laser'], [{ vz: 0 }, 'standing after a crash']]) { const [rear, ahead] = touch(kart({ x: 0.3 }), kart({ seat: 2, z: 102.6, ...front }), 0);
    assert.ok(rear.vz <= front.vz * (front.hit ? 0.25 : 1) + 0.01, name); assert.equal(ahead.vz, front.vz, name); assert.ok(rear.vx > 0 && ahead.vx < 0, name + ': they go round each other'); }
  const [rear] = touch(kart({ x: -0.5 }), kart({ seat: 2, z: 102.6 }), 0); assert.equal(rear.vz, 30.95, 'level speeds only push sideways');
});

test('a bump never pushes anybody into the wall or off the track', () => {
  const [p, q] = touch(kart({ x: 11, vx: 5 }), kart({ seat: 2, x: 12, vx: 0 }), 0); assert.ok(q.vx <= 0.61, 'no room at the wall: ' + q.vx); assert.ok(p.vx < -10, 'so the other one gives way');
  // Beside every hole in the first kilometre: a racer who would have stayed on solid ground is never sent over a gap.
  let looked = 0; for (let z = 60; z < 1000; z += 1.5) for (let x = -11; x <= 11; x += 0.5) for (const t of [0, 90]) { if (!groundAt(x, z, t * SIM.dt)) continue; for (const way of [-1, 1]) { const both = touch(kart({ x, z }), kart({ seat: 2, x: x - way * 1.9, z }), t); if (!both || Math.abs(both[0].vx) < 0.1) continue; looked++;
    const g = { x, y: 0, z, vx: both[0].vx, vy: 0, vz: 30.95 }; for (let k = 1; k <= 15; k++) { coast(g, 0, 0, false); const then = (t + k) * SIM.dt; if (k % 3 === 0) assert.ok(groundAt(g.x, g.z, then) || !groundAt(x, g.z, then), `x ${x} z ${z} pushed ${way} after ${k} steps`); } } }
  assert.ok(looked > 20000);
});

test('on the server two racers bump at the same step however late one of them is, and never swap sides while level', () => {
  for (const late of [0, 6, 14, 28]) { const h = makeHeat([1, 2].map((seat) => ({ uid: 'm' + seat, seat, avatar: 'nix-orbit', live: true })), 0, SEED), [a, b] = h.racers, line = []; let seq = 0;
    for (let n = 0; n < 62; n++) { h.control('m1', { t: 'input', seq: ++seq, tick: n, x: 1 }); line.push(n); if (line.length > late) h.control('m2', { t: 'input', seq, tick: line.shift(), x: -1 }); h.advance((n + 1) * 1000 / 60 + 1); assert.ok(a.tick <= h.tick && b.tick <= h.tick); }
    while (line.length) { const n = line.shift(); h.control('m2', { t: 'input', seq: ++seq, tick: n, x: -1 }); h.advance((62 + late - line.length) * 1000 / 60 + 1); }
    const at = [a, b].map((p) => new Map(p.log.filter(Boolean).map((g) => [g.n, g.sim]))); let checked = 0; for (const [n, p] of at[0]) { const q = at[1].get(n); if (!q || n > 60) continue; checked++; assert.ok(p.x < q.x, `late ${late}: still on their own sides at step ${n}`); assert.ok(overlap(p, q) < 0.45, `late ${late} step ${n}: ${overlap(p, q).toFixed(2)}`); }
    assert.ok(checked > 40); const steps = [...new Set(h.bumps.map((x) => x.n))].filter((n) => n < 60); if (late === 0) assert.deepEqual(steps, [7, 21, 34, 47]); else assert.deepEqual(steps, [7, 21, 34, 47], 'the same bumps as without a delay: late ' + late); }
});

test('both phones show every bump, close to the moment it happened, and never one kart passing through the other', () => {
  for (const [a, b, most] of [[NETS[0], NETS[0], 0.05], [{ delay: 50, uneven: 20 }, { delay: 50, uneven: 20 }, 0.1], [NETS[1], NETS[1], 0.2]]) { let bumps = 0, missed = 0, off = 0, frames = 0, deep = 0;
    for (let seed = 1; seed <= 8; seed++) { const { heat, phones } = play({ drivers: [{ net: a, steer: chase(1, seed) }, { net: b, steer: chase(-1, seed + 99) }], seconds: 3.2, seed }); bumps += heat.bumps.length;
      for (const q of phones) { let side = 0; for (const r of q.rows) { const [t] = r.them; if (!t || r.tick < 20) continue; const now = Math.sign(t.x - r.x); frames++; if (overlap(t, r) > 0.6) deep++; if (side && now !== side) assert.ok(Math.abs(t.z - r.z) > 2.2, `seed ${seed} seat ${q.seat} step ${r.tick}: through each other`); side = now; }
        for (const hit of heat.bumps.filter((x) => x.n > 12)) { const near = Math.min(...q.bumps.map((x) => Math.abs(x.n - hit.n)), 99); if (near > 5) missed++; else off += near; } } }
    assert.ok(bumps > 30); assert.ok(missed / (bumps * 2) < most, `shown late or not at all: ${missed} of ${bumps * 2}`); assert.ok(off / (bumps * 2) < 2, 'steps apart on average: ' + (off / (bumps * 2)).toFixed(2)); assert.ok(deep / frames < 0.02, `inside each other in ${deep} of ${frames} pictures`); }
});

test('after a bump both phones and the server have both racers in the same places', () => {
  const hold = (side) => (t) => ({ x: t < 24 ? side : 0 }), { heat, phones } = play({ drivers: [{ net: NETS[1], steer: hold(1) }, { net: NETS[1], steer: hold(-1) }], seconds: 1.1 }); assert.ok(heat.bumps.length >= 2);
  const [a, b] = heat.racers; for (const q of phones) { const r = q.rows.at(-1), me = q.seat === 1 ? a : b, other = me === a ? b : a, words = `seat ${q.seat}: ${[q.p.x, r.x, me.sim.x, r.them[0].x, other.sim.x].map((n) => n.toFixed(2))}`;
    assert.ok(Math.abs(q.p.x - me.sim.x) < 0.02, words); assert.ok(Math.abs(r.x - me.sim.x) < 0.2 && Math.abs(r.them[0].x - other.sim.x) < 0.2, words); assert.ok(Math.abs(r.them[0].z - r.z - (other.sim.z - me.sim.z) - (me.tick - other.tick) * 0.516) < 0.3); }
});

test('everybody has a place of their own on the start line, and a racer who has just come back cannot be bumped', () => {
  for (const n of [1, 2, 3, 7, 8, 11, 12, 50, 100]) { const at = Array.from({ length: n }, (_, i) => startPlace(i, n)); for (const p of at) assert.ok(Math.abs(p.x) <= 12 && p.z >= 0 && p.z < 30 && groundAt(p.x, p.z, 0)); for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) assert.ok(Math.abs(at[i].x - at[j].x) >= KART.wide || Math.abs(at[i].z - at[j].z) >= KART.long, `${n}: ${i} and ${j}`); if (n <= 11) assert.ok(at.every((p) => p.z === 0), 'one line, so nobody starts ahead'); }
  assert.deepEqual(startPlace(0, 1), { x: 0, z: 0 });
  const h = makeHeat([1, 2].map((seat) => ({ uid: 'm' + seat, seat, avatar: 'nix-orbit' })), 0, SEED), [a, b] = h.racers; Object.assign(a.sim, { z: 100, y: -5.9, falling: true, grounded: false, vy: -10 }); let back = 0;
  while (!back) { h.advance((h.tick + 1) * 1000 / 60 + 1); if (!a.sim.falling) back = h.tick; } Object.assign(b.sim, { x: 0, y: 0, z: a.sim.z, vz: 0 }); assert.equal(canTouch(a.sim, back), false); assert.ok(modeOf(a.sim, back) & 8); h.advance((back + 40) * 1000 / 60 + 1); assert.equal(h.bumps.length, 0); assert.equal(canTouch(a.sim, back + 91), true);
});

test('a hundred racers packed together: the server keeps up, and everybody stays on the track', () => {
  const r = rand(5), h = makeHeat(Array.from({ length: 100 }, (_, i) => ({ uid: 'm' + i, seat: i + 1, avatar: 'nix-orbit', live: true })), 0, SEED), late = h.racers.map((_, i) => Math.floor(r() * (i % 9 ? 8 : 28))), press = h.racers.map(() => 0); let seq = 0, longest = 0; const began = performance.now();
  for (let n = 1; n <= 240; n++) { seq++; h.racers.forEach((p, i) => { if (n % 12 === i % 12) press[i] = r() * 2 - 1; if (n > late[i]) h.control(p.uid, { t: 'input', seq, tick: n - late[i], x: press[i] }); }); const t = performance.now(); h.advance(n * 1000 / 60 + 1); h.shaken(); if (n % 6 === 0) h.frame(); longest = Math.max(longest, performance.now() - t); }
  // A slow computer is not a slow server: the same hundred racers driven without each other are the measure of the machine this runs on.
  const each = (performance.now() - began) / 240, bare = performance.now(); for (const p of h.racers) { const s = makePlayerState('nix-orbit', SEED); for (let n = 0; n < 240; n++) raceStep(s, { x: Math.sin(n / 9 + p.seat), forward: 0, jump: false, dive: false }, n, 0, 0); } const alone = (performance.now() - bare) / 240;
  assert.ok(h.bumps.length > 100, 'bumps ' + h.bumps.length); assert.ok(each < Math.max(14, alone * 25), `${each.toFixed(2)} ms for every 16.7 ms step, longest ${longest.toFixed(1)}, driving alone ${alone.toFixed(2)}`); if (process.env.SAY) console.log(each.toFixed(2), alone.toFixed(3), (each / alone).toFixed(1)); assert.ok(h.racers.every((p) => Number.isFinite(p.sim.x + p.sim.z) && Math.abs(p.sim.x) <= 12 && p.tick <= h.tick));
});
