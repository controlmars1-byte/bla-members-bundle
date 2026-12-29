import test from 'node:test';
import assert from 'node:assert/strict';
import { LATE, makeHeat } from '../lolnba-heat.mjs';
import { raceStep, startPlace } from '../site/game/shared/race-step.js';
import { makePlayerState, sanitiseInput } from '../site/game/shared/sim.js';
import { NETS, SEED, play, rand } from './helpers-lolnba-phones.mjs';

// One way through the first stretch without a fall or a hit, found by trying: hold a lane, and jump where the course needs it.
function clean(from, low, high) {
  for (let n = 0; n < 6000; n++) { const r = rand(n + 1), lane = low + r() * (high - low), hops = [r() * 300 + 60, r() * 300 + 260].map(Math.floor), go = (t, x) => ({ x: Math.max(-1, Math.min(1, (lane - x) / 2)), jump: t >= hops[0] && t < hops[0] + 5 || t >= hops[1] && t < hops[1] + 5 }); const p = Object.assign(makePlayerState('nix-orbit', SEED), from), at = []; let ok = true;
    for (let t = 0; t < 620 && ok; t++) { const i = go(t, p.x); at.push(i); raceStep(p, sanitiseInput(i), t); ok = !p.falling && !(p.stun > 0) && p.z > t * 0.42 - 12; } if (ok) return (t) => at[Math.min(Math.max(t, 0), at.length - 1)]; }
  throw new Error('no clean way found');
}
const alone = clean(startPlace(0, 1), -10, 10), left = clean(startPlace(0, 2), -10, -3), right = clean(startPlace(1, 2), 3, 10);
// How much the speed on screen changes from picture to picture, in metres a second. Driving is 31.
const jerk = (rows, z, from = 60) => { let most = 0; for (let i = from + 1; i < rows.length; i++) { const v = (a, b) => (z(b) - z(a)) / b.dt * 1000, [a, b, c] = [rows[i - 2], rows[i - 1], rows[i]]; if (b.dt > 40 || c.dt > 40) continue; most = Math.max(most, Math.abs(v(b, c) - v(a, b))); } return most; };

test('steering and jumping answer at once and the server agrees, step for step, on good and bad connections', () => {
  for (const net of NETS) { const { heat, phones: [me] } = play({ drivers: [{ net, steer: alone }] }), [seat] = heat.racers, row = me.rows.at(-1);
    assert.equal(me.fixes.length, 0, JSON.stringify(net) + ' nothing had to be put right'); assert.equal(seat.sim.falling, false); assert.ok(seat.sim.z > 230, 'no jump was missed because the news was late: ' + seat.sim.z.toFixed(0));
    const most = jerk(me.rows, (r) => r.z); assert.ok(most < 1, JSON.stringify(net) + ' ' + most.toFixed(2)); assert.ok(row.tick - seat.tick <= LATE + 2); }
});

test('the other racer moves evenly, and level looks level on both phones', () => {
  for (const [net, far] of [[NETS[0], NETS[0]], [NETS[1], NETS[1]], [NETS[0], { delay: 90, uneven: 50 }]]) { const { phones } = play({ drivers: [{ net, steer: left }, { net: far, steer: right }] });
    for (const q of phones) { assert.equal(q.fixes.length, 0, 'driving side by side changes nothing'); const rows = q.rows.slice(120).filter((r) => r.them[0]), most = jerk(rows, (r) => r.them[0].z, 2); assert.ok(most < 6, JSON.stringify([net, far]) + ' ' + most.toFixed(1));
      const gap = rows.map((r) => Math.abs(r.them[0].z - r.z)).sort((a, b) => a - b), near = gap[Math.floor(gap.length * 0.95)]; assert.ok(near < 1, 'they drive at the same speed, so side by side: ' + near.toFixed(2)); } }
});

test('a hit this phone could not know about is taken from the server and eased in', () => {
  let done = false; const { heat, phones: [me] } = play({ drivers: [{ net: NETS[1], steer: alone }], seconds: 7, act(h, now) { if (!done && now > 4000) { done = true; const [s] = h.racers; s.impactUntil = s.tick + 120; } } }), [seat] = heat.racers;
  assert.ok(done && me.fixes.length >= 1 && me.fixes.length <= 3, 'put right ' + me.fixes.length); assert.ok(Math.abs(me.steps.get(seat.tick).z - seat.sim.z) < 0.01, 'the same place at the same step again: ' + [me.steps.get(seat.tick).z, seat.sim.z]); const near = me.rows.filter((r) => r.now > 3900 && r.now < 4900 && !r.falling), back = Math.min(...near.slice(1).map((r, i) => (r.z - near[i].z) / r.dt * 16.7)); assert.ok(back > -0.6, 'eased, not thrown back: ' + back.toFixed(2));
});

test('a phone that slept comes back level with the race', () => {
  const { heat, phones: [me] } = play({ drivers: [{ net: NETS[1], steer: alone, nap: [3000, 4800] }], seconds: 8 }), [seat] = heat.racers, last = me.rows.at(-1); assert.ok(heat.tick - last.tick < 14, 'level again: ' + (heat.tick - last.tick)); assert.ok(Math.abs(last.z - (seat.sim.z + (last.tick - seat.tick) * 0.5158)) < 6 || seat.sim.falling || me.p.falling, 'and in the same place');
});

test('nobody can run ahead of the server, go back in time or hold the race up', () => {
  const h = makeHeat([{ uid: 'a', seat: 1, avatar: 'nix-orbit', live: true }, { uid: 'b', seat: 2, avatar: 'nix-orbit' }], 0, SEED), [a, b] = h.racers;
  h.control('a', { t: 'input', seq: 1, tick: 5000, x: 0 }); h.advance(200); assert.ok(a.tick <= h.tick && a.heard <= h.tick + 2, 'not ahead'); assert.equal(b.tick, h.tick, 'a racer without step numbers keeps the server\'s time');
  h.advance(700); h.advance(1200); assert.ok(h.tick - a.tick <= LATE, 'a silent racer is driven on: ' + (h.tick - a.tick)); const at = a.tick; h.control('a', { t: 'input', seq: 2, tick: 3, x: -1 }); assert.equal(a.tick, at); h.advance(1300); assert.ok(a.tick >= at); assert.equal(h.self(a).tick, a.tick); assert.equal(h.frame().pos[0][6], h.tick - a.tick, 'the packet says how far behind they are');
});
