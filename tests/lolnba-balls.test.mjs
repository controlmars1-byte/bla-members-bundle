import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHeat } from '../lolnba-heat.mjs';
import { SIM } from '../site/game/shared/constants.js';
import { HIT_TICKS } from '../site/game/shared/item-impact.js';
import { ARM_TICKS, BALLS, FLY_TICKS, makeBallPlay, restingBall } from '../site/game/shared/loose-balls.js';
import { NETS, SEED, play } from './helpers-lolnba-phones.mjs';

const racer = (seat, x, z, more) => ({ seat, x, y: 0, z, vz: 31, can: true, hurt: false, ...more });
// Which ball, and where it lies at step n.
const ball = 5, lies = (n) => restingBall(BALLS[ball], n / 60, false);

// The first step from `n` on at which the ball is low enough to reach anybody.
const low = (balls, n) => { while (balls.at(ball, n).y > 2.2) n++; return n; };

test('whoever touches a loose ball first is fine, and it can then flip each of the others once', () => {
  const balls = makeBallPlay(), at = lies(300), first = balls.step(racer(1, at.x - 0.5, at.z), 300); assert.equal(first.hurt, false); assert.equal(first.flight.by, 1);
  for (let n = 301; n < 300 + ARM_TICKS; n++) { const now = balls.at(ball, n); assert.equal(balls.step(racer(2, now.x, now.z), n), null, 'harmless in its first moment'); }
  const n = low(balls, 320), now = balls.at(ball, n); assert.equal(balls.step(racer(1, now.x, now.z), n), null, 'never whoever knocked it away'); assert.equal(balls.step(racer(2, now.x, now.z, { hurt: true }), n), null, 'nor somebody who is flipping already'); assert.equal(balls.step(racer(2, now.x, now.z, { can: false }), n), null, 'nor somebody who has just come back');
  assert.equal(balls.step(racer(2, now.x + 0.4, now.z), n).hurt, true); assert.equal(balls.step(racer(3, now.x, now.z), n), null, 'and it needs a moment before it can hit the next');
  const m = low(balls, n + ARM_TICKS), then = balls.at(ball, m); for (const seat of [1, 2]) assert.equal(balls.step(racer(seat, then.x, then.z), m), null, 'nobody twice'); assert.equal(balls.step(racer(3, then.x, then.z), m).hurt, true, 'a third racer in its way');
  for (let k = m + 1; k < 300 + FLY_TICKS; k++) { const there = balls.at(ball, k); for (const seat of [1, 2, 3]) assert.ok(!balls.hits(balls.flights.at(-1), racer(seat, there.x, there.z), k), 'still nobody twice'); }
  assert.equal(balls.at(ball, 300 + FLY_TICKS), null, 'three seconds after the first touch it is back in its place'); const again = lies(500); assert.equal(balls.step(racer(3, again.x, again.z), 500).hurt, false);
});

// Racer 1 drives into a ball on a clear piece of court. Racer 2 is wherever `ahead` says, on the same step. `late` is how long racer 1's controls take.
const CLEAR = 19, START = 300;
function kick(ahead, late = 0, second = {}) {
  const h = makeHeat([1, 2, 3].map((seat) => ({ uid: 'm' + seat, seat, avatar: 'nix-orbit', live: true })), 0, SEED), [a, b, c] = h.racers, line = [], ball = BALLS[CLEAR], on = { y: 0, vx: 0, vz: 30.95, falling: false, grounded: true, section: 1, clearUntil: 0, stun: 0, dive: 0, courtLiftId: null, purpleFlight: null, springShortcut: null }; let seq = 0, row = null;
  while (h.tick < START) h.advance((h.tick + 1) * 1000 / 60 + 1);
  Object.assign(a.sim, on, { x: restingBall(ball, (START + 10) / 60, false).x - 0.5, z: ball.z - 6.6 }); Object.assign(b.sim, on, { x: a.sim.x + ahead.x, z: a.sim.z + ahead.z }); Object.assign(c.sim, on, { x: -11, z: 60 }); for (const r of h.racers) { r.tick = r.heard = h.tick; r.log = []; } Object.assign(b, second);
  const from = h.tick; for (let n = from; n < from + 70 + late; n++) { for (const uid of ['m2', 'm3']) h.control(uid, { t: 'input', seq: ++seq, tick: n, x: 0 }); line.push(n); if (line.length > late) h.control('m1', { t: 'input', seq, tick: line.shift(), x: 0 }); h.advance((n + 1) * 1000 / 60 + 1); if (!row) row = h.frame().balls[0]; }
  return { h, a, b, c, row };
}
const far = { x: -14, z: 0 }, { row } = kick(far), path = { n: row[1], at: (k) => { const p = makeBallPlay(); p.hear([row], row[1]); return p.at(CLEAR, row[1] + k); } };
const inFront = (k) => ({ x: path.at(k).x - (restingBall(BALLS[CLEAR], (START + 10) / 60, false).x - 0.5), z: path.at(k).z - (BALLS[CLEAR].z - 6.6) - (path.n + k - START) * SIM.dt * 30.95 });

test('on the server the hit comes at the same step however late the news of the first touch is', () => {
  const first = kick(inFront(40)), [hit] = first.h.ballHits; assert.equal(first.h.ballHits.length, 1); assert.equal(hit.seat, 2); assert.ok(hit.n > path.n + ARM_TICKS && hit.n <= path.n + 40, `${hit.n - path.n} steps after the first touch`);
  assert.equal(first.a.impactUntil, 0, 'the one who touched it first is not slowed'); assert.equal(first.b.impactUntil, hit.n + HIT_TICKS); assert.equal(first.b.blastedAt, 0, 'and nobody goes back to the start'); const plain = kick(far); assert.equal(first.h.self(first.a).tokens, plain.h.self(plain.a).tokens, 'no tokens for it');
  for (const late of [4, 9, 16, 28]) { const { h, b } = kick(inFront(40), late); assert.deepEqual(h.ballHits, first.h.ballHits, 'late ' + late); const n = START + 60, at = (r) => r.log.find((g) => g?.n === n)?.sim; assert.ok(Math.abs(at(b).z - at(first.b).z) < 1e-9 && Math.abs(at(b).x - at(first.b).x) < 1e-9, 'and in the same place afterwards'); }
});

test('a racer who is flipping already, or has just come back, is left alone', () => {
  assert.equal(kick(inFront(40), 0, { impactUntil: START + 90 }).h.ballHits.length, 0); const { h } = kick(inFront(40), 0, {}); assert.equal(h.ballHits.length, 1); assert.equal(kick(far).h.ballHits.length, 0);
});

test('phones show every flip at the step the server says, the ball in one place for everybody, and never a flip that did not happen', () => {
  // Racer 1 knocks the ball away, and racers 2 and 3 are further on, where it hits one after the other.
  const ball = BALLS[CLEAR], on = { y: 0, vx: 0, vz: 30.95, falling: false, grounded: true, section: 1 }, x = restingBall(ball, 10 / 60, false).x - 0.5, nets = [NETS[0], { delay: 50, uneven: 20 }, NETS[1], { delay: 90, uneven: 90 }];
  const race = (net, seed, third) => play({ drivers: [0, 1, 2].map(() => ({ net, steer: () => ({ x: 0 }) })), seconds: 2.3, seed, set: (heat) => [{ x, z: ball.z - 6.6 }, { x: x + 2, z: ball.z + 7 }, third].forEach((at, i) => Object.assign(heat.racers[i].sim, on, at)) });
  let third = null; for (let dz = 8; dz <= 26 && !third; dz += 2) for (let dx = -2; dx <= 6 && !third; dx += 1) { const at = { x: x + dx, z: ball.z + 7 + dz }; if (race(nets[0], 1, at).heat.ballHits.length === 2) third = at; } assert.ok(third, 'the ball reaches a third racer');
  let same = 0, close = 0, all = 0; for (const net of nets) for (let seed = 1; seed <= 5; seed++) {
    const { heat, phones } = race(net, seed, third); assert.deepEqual(heat.ballHits.map((h) => h.seat).sort(), [2, 3]); assert.deepEqual(phones[0].hurts, [], 'not whoever knocked it away'); assert.equal(phones[0].kicks.length, 1); assert.deepEqual(heat.racers.map((r) => r.hits), [0, 0, 0], 'no tokens for it');
    for (const hit of heat.ballHits) { const { hurts } = phones[hit.seat - 1], [mine] = hurts; all++; assert.equal(hurts.length, 1, `shown once: ${hurts}`); if (mine === hit.n) same++; else if (Math.abs(Math.abs(mine) - (mine < 0 ? HIT_TICKS : 0) - hit.n) <= 4) close++; const at = phones.map((q) => q.balls.at(CLEAR, hit.n - 2)); for (const g of at) assert.ok(g && Math.hypot(g.x - at[0].x, g.y - at[0].y, g.z - at[0].z) < 1e-6, 'the ball is in the same place on all three'); }
  }
  assert.ok(same / all > 0.75, `at the very step ${same} of ${all}, close ${close}`); assert.equal(same + close, all);
});
