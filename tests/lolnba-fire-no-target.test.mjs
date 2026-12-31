// The item button must always spend what it holds. With nobody to aim at, a rocket goes up into the air and a
// turtle rolls ahead: spent once, no hit, no token, no refund. With rivals, the existing lock rules stay as they were.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeHeat, track } from '../lolnba-heat.mjs';
import { makeLeaderPickupRound, WILD_TARGET } from '../site/game/tournament/leader-pickup.js';
import { makeRaceItems } from '../site/game/tournament/race-items.js';
import { FLIGHT_TICKS } from '../site/game/shared/rocket-flight.js';

const make = (n) => makeHeat(Array.from({ length: n }, (_, i) => ({ uid: 'm' + i, seat: i + 1, avatar: 'nix-orbit' })), 0, 7,
  { turtleRoll: () => 0, wildRoll: () => 0.75 });
const put = (p, more) => Object.assign(p.sim, { x: p.seat * 4 - 6, y: 0, vx: 0, vy: 0, vz: 0, grounded: true, falling: false, stun: 0, ...more });
const step = (h) => h.advance((h.tick + 1) * 1000 / 60 + 1);
const wait = (h, seconds, places) => { while (h.tick < Math.round(seconds * 60)) { h.racers.forEach((p, i) => put(p, { z: places[i] })); step(h); } };

function takeRocket(n) {
  const h = make(n), places = Array.from({ length: n }, (_, i) => 100 + 25 * i);
  wait(h, 60.1, places);
  const [[, x, z]] = h.frame().rockets, [a] = h.racers;
  put(a, { x, z: z - 2, vz: 30.95 });
  for (let i = 0; i < 30 && h.self(a).held !== 'rocket'; i++) step(h);
  assert.equal(h.self(a).held, 'rocket');
  return h;
}

test('solo: pressing fire launches the rocket into the air once, with no hit, token or refund', () => {
  const h = takeRocket(1), [a] = h.racers, tokens = h.self(a).tokens;
  assert.equal(h.self(a).aim, false, 'nobody to lock on to');
  put(a, { x: 0, z: 100 });
  assert.equal(h.control('m0', { t: 'fire', seq: 1 }), true, 'the press is accepted');
  assert.equal(h.self(a).held, null, 'spent at once');
  assert.equal(h.control('m0', { t: 'fire', seq: 2 }), false, 'nothing left to fire');
  assert.equal(h.control('m0', { t: 'fire', seq: 2 }), false, 'a repeated step is ignored');
  const [shot] = h.frame().shots;
  assert.equal(shot[0], 1); assert.equal(shot[5], WILD_TARGET); assert.equal(shot[6], a.seat);
  assert.equal(shot.length, 9, 'everybody is told where it comes down');
  assert.ok(shot[8] / 100 > 100 + 17, 'it comes down ahead of the kart');
  let seen = 0;
  for (let i = 0; i < FLIGHT_TICKS + 2; i++) { put(a, { x: 0, z: 100 }); step(h); seen += h.frame().shots.filter((s) => s[0] === 1).length ? 1 : 0; }
  assert.ok(seen >= FLIGHT_TICKS - 2, 'visible for the whole flight');
  assert.equal(h.frame().shots.length, 0, 'then it is gone');
  assert.equal(a.hits, 0); assert.equal(a.blastedAt, 0); assert.equal(h.self(a).tokens, tokens); assert.equal(h.self(a).held, null);
});

test('solo: the automatic launch at the end of the window also goes up into the air, once', () => {
  const h = takeRocket(1), [a] = h.racers;
  for (let i = 0; i < 200 && h.self(a).held === 'rocket'; i++) { put(a, { x: 0, z: 100 }); step(h); }
  assert.equal(h.self(a).held, null);
  assert.equal(h.frame().shots.filter((s) => s[0] === 1 && s[5] === WILD_TARGET).length, 1);
  for (let i = 0; i < FLIGHT_TICKS + 2; i++) { put(a, { x: 0, z: 100 }); step(h); }
  assert.equal(a.hits, 0); assert.equal(a.blastedAt, 0);
});

test('multiplayer: a rocket still locks on to the leading rival and lands on them', () => {
  const h = takeRocket(2), [a, b] = h.racers;
  put(a, { x: 0, z: 100 }); put(b, { x: 0, z: 300 });
  assert.equal(h.self(a).aim, true);
  assert.ok(h.control('m0', { t: 'fire', seq: 1 }));
  const [shot] = h.frame().shots;
  assert.equal(shot[5], b.seat); assert.equal(shot.length, 7, 'no wild landing spot when there is a target');
  for (let i = 0; i < FLIGHT_TICKS + 1; i++) { put(a, { x: 0, z: 100 }); put(b, { x: 0, z: 300 }); step(h); }
  assert.equal(a.hits, 1); assert.ok(b.blastedAt > 0);
});

test('the pickup round keeps its old refusal when the wild launch is not switched on', () => {
  const a = { id: 'a', sim: { x: 0, y: 0, z: 10, finished: false, falling: false } };
  const plain = makeLeaderPickupRound({ bench: () => assert.fail('no hit'), always: true });
  assert.ok(plain.collect(a, 1));
  assert.equal(plain.fire(a, [a], 0), null); assert.equal(plain.has('a'), true);
  const wild = makeLeaderPickupRound({ bench: () => assert.fail('no hit'), always: true, wild: true, wildRoll: () => 0 });
  assert.ok(wild.collect(a, 1));
  const hit = wild.fire(a, [a], 0);
  assert.equal(hit.target, WILD_TARGET); assert.equal(wild.has('a'), false);
  assert.equal(wild.fire(a, [a], 1), null, 'one charge, one launch');
  const mid = wild.visible([a], FLIGHT_TICKS / 2)[0];
  assert.ok(mid.y > 8, 'up in the air');
  wild.resolve([a], FLIGHT_TICKS); assert.deepEqual(wild.flying(), []);
});

test('solo: a turtle leaves the kart, rolls ahead and hits nobody; the press is never refused', () => {
  const h = make(1), [a] = h.racers, pad = track.items.find((p) => p.kind === 'turtle');
  Object.assign(a.sim, { x: pad.x, z: pad.z - 0.02, vz: 13 });
  h.advance(17);
  assert.equal(h.self(a).held, 'turtle');
  const tokens = h.self(a).tokens;
  assert.ok(h.control('m0', { t: 'fire', seq: 1 }));
  assert.equal(h.self(a).held, null);
  assert.equal(h.control('m0', { t: 'fire', seq: 2 }), false);
  let first = null, last = null;
  for (let t = 2; t < 80; t++) { h.advance(t * 1000 / 60 + 1); const s = h.frame().shots.find((x) => x[0] === 0); if (s) { first ??= s; last = s; } }
  assert.ok(first && last[2] > first[2], 'visible and moving ahead');
  assert.equal(h.frame().shots.filter((x) => x[0] === 0).length, 0, 'then gone');
  assert.equal(a.hits, 0); assert.equal(h.self(a).tokens, tokens);
});

test('laser: alone it fires a harmless beam; with a rival out of line the old lane rule still holds', () => {
  const kart = (id, z, x = 0) => ({ id, input: { x: 0 }, sim: { x, y: 0, z, grounded: true, finished: false, falling: false } });
  const room = () => makeRaceItems({ finishZ: 200, aimed: true, sites: [{ x: 0, z: 10, kind: 'laser' }],
    bench: () => assert.fail('no impact'), slow: () => assert.fail('no slow') });
  const solo = room(), me = kart('me', 10.5);
  assert.ok(solo.collect(me, 9, 0));
  assert.equal(solo.fire(me, [me], 'laser', 1), true);
  assert.equal(solo.held('me'), null);
  assert.equal(solo.visible(2).beams.length, 1);
  const field = room(), shooter = kart('me', 10.5), aside = kart('aside', 15, 8);
  assert.ok(field.collect(shooter, 9, 0));
  assert.equal(field.fire(shooter, [shooter, aside], 'laser', 1), false, 'a rival exists: keep the charge until lined up');
  assert.equal(field.held('me'), 'laser');
});
