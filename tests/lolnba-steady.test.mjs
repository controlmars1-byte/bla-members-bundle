import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHeat } from '../lolnba-heat.mjs';
import { raceStep } from '../site/game/shared/race-step.js';
import { makePlayerState } from '../site/game/shared/sim.js';
import { SEED, rand } from './helpers-lolnba-phones.mjs';

// Racers whose controls come late, bunched up, and in turns. They all steer for the middle, so they drive into each other all the time.
function messy(n, seed, steps, look) {
  const r = rand(seed), h = makeHeat(Array.from({ length: n }, (_, i) => ({ uid: 'm' + i, seat: i + 1, avatar: 'nix-orbit', live: true })), 0, SEED), lines = h.racers.map((_, i) => ({ delay: 2 + (i * 7 + seed) % 15, stall: 0, line: [], seq: 0 }));
  for (let t = 1; t <= steps; t++) { lines.forEach((q, i) => { if (r() < 0.01) q.stall = t + 10 + Math.floor(r() * 25); if (t % (1 + i % 3) === 0) q.line.push({ at: t + q.delay, m: { t: 'input', seq: ++q.seq, tick: t, x: r() < 0.8 ? -Math.sign(h.racers[i].sim.x) : 0 } }); if (t > q.stall) while (q.line.length && q.line[0].at <= t) h.control('m' + i, q.line.shift().m); }); h.advance(t * 1000 / 60 + 1); look(h, t); }
  return h;
}

test('after every step each racer is as far as their controls allow, also one who was just taken back by a bump', () => {
  for (const n of [2, 3, 5]) for (const seed of [1, 2, 3, 4]) { const h = messy(n, seed, 420, (x, t) => { for (const p of x.racers) assert.ok(p.sim.finished || p.tick === p.goal, `${n} racers, seed ${seed}, step ${t}: seat ${p.seat} is at ${p.tick}, not ${p.goal}`); }); assert.ok(h.bumps.length > 2, 'bumps ' + h.bumps.length); }
});

test('the server remembers everything about a racer, so going back a moment loses nothing', () => {
  const plain = (s) => JSON.parse(JSON.stringify(s)), seen = new Set();
  messy(4, 9, 1500, (h) => { for (const p of h.racers) { const then = p.log[p.tick % 64]; if (then?.n !== p.tick || p.sim.falling && p.blastedAt === p.tick) continue; assert.deepEqual(plain(then.sim), plain(p.sim)); for (const [k, v] of Object.entries(p.sim)) if (v !== undefined) seen.add(k); } });
  for (const k of Object.keys(makePlayerState('nix-orbit', SEED))) assert.ok(seen.has(k), k); assert.ok(seen.has('clearUntil') && seen.has('section'));
});

test('a quiet step gives back a locked list, so nobody may write in it', () => {
  const events = raceStep(makePlayerState('nix-orbit', SEED), { x: 0, forward: 0, jump: false, dive: false }, 5, 0, 0); assert.equal(events.length, 0); assert.ok(Object.isFrozen(events));
});
