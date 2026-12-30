import test from 'node:test';
import assert from 'node:assert/strict';
import { COUNTDOWN_MS, LOUNGE_MS, SOLO_LOUNGE_MS, createRace } from '../lolnba-race.mjs';
import { HEAT_MS } from '../lolnba-heat.mjs';

// The real race with a clock the test moves. `finish` puts everyone over the line in seat order.
function room() {
  let at = 1e6; const race = createRace({ now: () => at }), starts = []; race.clock.onStart((e) => starts.push(e.uid));
  return { race, starts, join: (...ids) => ids.forEach((id) => race.join(id, 'nix-orbit')), step(ms) { at += ms; race.advance(at); }, state: (id) => race.clock.forMember(id).state,
    finish() { for (const r of race.heat.racers) Object.assign(r.sim, { finished: true, finishTime: 100 + r.seat }); this.step(1); return race.drain(); } };
}

test('one member can start the race alone, and goes on to the next round after a short break', () => {
  const r = room(); r.join('ana'); assert.equal(r.race.clock.forMember('ana').msToRace, COUNTDOWN_MS); assert.equal(r.race.view('ana').phase, 'countdown');
  r.step(COUNTDOWN_MS); assert.equal(r.race.heat.racers.length, 1); const [mine] = r.finish();
  assert.deepEqual([mine.place, mine.advanced, mine.field], [1, true, 1]); assert.equal(r.race.clock.forMember('ana').msToRace, SOLO_LOUNGE_MS);
  r.step(SOLO_LOUNGE_MS); assert.equal(r.race.view('ana').level, 2); assert.deepEqual(r.starts, ['ana', 'ana']);
});

test('others can join during the countdown and race in the same field', () => {
  const r = room(); r.join('ana'); r.step(9000); r.join('ben', 'cat'); assert.equal(r.race.clock.forMember('ben').msToRace, COUNTDOWN_MS - 9000);
  r.step(COUNTDOWN_MS - 9000); assert.deepEqual(r.race.heat.racers.map((x) => [x.uid, x.seat]), [['ana', 1], ['ben', 2], ['cat', 3]]);
});

test('a member who arrives mid-round comes in at the next round, with a seat of their own', () => {
  const r = room(); r.join('ana', 'ben'); r.step(COUNTDOWN_MS); r.step(5000); r.join('cat');
  assert.equal(r.state('cat'), 'queued'); assert.equal(r.race.view('cat').joinsNext, true); assert.equal(r.race.heat.racers.length, 2);
  r.finish(); assert.equal(r.state('cat'), 'racing'); r.race.leave('ana'); r.join('dee'); assert.equal(r.state('dee'), 'racing', 'straight in between rounds');
  r.step(LOUNGE_MS); assert.deepEqual(r.race.heat.racers.map((x) => [x.uid, x.seat]), [['ben', 2], ['cat', 3], ['dee', 4]]); assert.equal(r.race.view('dee').level, 2);
});

test('someone joining a lone racer between rounds gets time to get ready', () => {
  const r = room(); r.join('ana'); r.step(COUNTDOWN_MS); r.finish(); r.step(SOLO_LOUNGE_MS - 2000); r.join('ben');
  assert.equal(r.race.clock.forMember('ben').msToRace, COUNTDOWN_MS); assert.equal(r.race.clock.forMember('ana').msToRace, COUNTDOWN_MS);
});

test('once somebody has been knocked out, the field is closed until the next race', () => {
  const r = room(); r.join(...Array.from({ length: 52 }, (_, i) => `m${i}`)); r.step(COUNTDOWN_MS); r.join('late'); r.finish();
  assert.equal(r.state('late'), 'queued'); assert.equal(r.race.view('late').joinsNext, false); assert.equal(r.race.view('m0').active, 50);
  r.step(LOUNGE_MS); assert.ok(!r.race.heat.seats.has('late'));
});

test('nobody can slip into the final once it is being raced, and running out of time still gives a place', () => {
  const r = room(); r.join('ana'); r.step(COUNTDOWN_MS); for (let level = 1; level < 4; level++) { r.finish(); r.step(SOLO_LOUNGE_MS); }
  assert.equal(r.race.view('ana').level, 4); r.join('ben'); assert.equal(r.race.view('ben').joinsNext, false);
  const [last] = r.finish(); assert.deepEqual([last.place, last.advanced, last.podium], [1, false, [1]]); assert.equal(r.state('ana'), 'idle'); assert.equal(r.race.clock.forMember('ben').msToRace, COUNTDOWN_MS);
  r.step(COUNTDOWN_MS); r.step(HEAT_MS); const [out] = r.race.drain(); assert.deepEqual([out.uid, out.place, out.time, out.advanced], ['ben', 1, null, true]); assert.equal(r.state('ben'), 'racing');
});

test('nobody walks straight into the final: newcomers can join rounds two and three only', () => {
  const r = room(); r.join('ana'); r.step(COUNTDOWN_MS); r.finish(); r.join('two'); assert.equal(r.state('two'), 'racing', 'before round two'); r.step(LOUNGE_MS);
  r.join('three'); assert.equal(r.race.view('three').joinsNext, true); r.finish(); assert.equal(r.state('three'), 'racing'); r.step(LOUNGE_MS); assert.equal(r.race.view('ana').level, 3);
  r.join('late'); assert.equal(r.race.view('late').joinsNext, false); r.finish(); assert.deepEqual([r.race.view('ana').level, r.state('late')], [4, 'queued']); r.join('later'); assert.equal(r.state('later'), 'queued');
  r.step(LOUNGE_MS); assert.deepEqual(r.race.heat.racers.map((x) => x.uid), ['ana', 'two', 'three']); r.finish(); assert.equal(r.race.clock.forMember('late').msToRace, COUNTDOWN_MS, 'first in line for the next race');
});
