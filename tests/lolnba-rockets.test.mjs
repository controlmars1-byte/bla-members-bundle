import test from 'node:test';
import assert from 'node:assert/strict';
import { ROCKET_SECONDS, makeHeat, track } from '../lolnba-heat.mjs';
import { makeLeaderPickupRound } from '../site/game/tournament/leader-pickup.js';
import { playCoinSound } from '../site/game/graphics/coin-sound.js';
import { DISTRICT_LENGTH, isSafeRespawnPoint } from '../site/game/shared/course.js';
import { reaches } from '../site/game/shared/race-step.js';
import { FLIGHT_TICKS, rocketAt } from '../site/game/shared/rocket-flight.js';

const SOLID = 2572, make = (n = 2) => makeHeat(Array.from({ length: n }, (_, i) => ({ uid: 'm' + i, seat: i + 1, avatar: 'nix-orbit' })), 0, 7, { turtleRoll: () => 0 });
const until = (h, seconds) => { while (h.tick < Math.round(seconds * 60)) h.advance((h.tick + 1) * 1000 / 60 + 1); }, put = (p, more) => Object.assign(p.sim, { x: p.seat * 4 - 6, y: 0, vx: 0, vy: 0, vz: 0, grounded: true, falling: false, stun: 0, ...more });
// Nobody moves while the clock runs on.
const wait = (h, seconds, places) => { while (h.tick < Math.round(seconds * 60)) { h.racers.forEach((p, i) => put(p, { z: places[i] })); h.advance((h.tick + 1) * 1000 / 60 + 1); } };

test('three rockets a race, one at each minute, in front of whoever is behind', () => {
  assert.deepEqual([...ROCKET_SECONDS], [60, 120, 180]); const h = make(), seen = []; let last = 0;
  for (let s = 1; s < 240; s++) { wait(h, s, [100, 2000]); const out = h.frame().rockets; if (out.length !== last) { seen.push(s); last = out.length; } }
  assert.deepEqual(seen, [60, 120, 180]); const out = h.frame().rockets; assert.equal(new Set(out.map((r) => r[2])).size, 3); assert.ok(out[0][2] >= 165 && out[0][2] < 1000, 'near the one who is behind: ' + out[0][2]);
  const late = make(3); wait(late, 61, [900, 3700, 3750]); assert.deepEqual(late.frame().rockets.map((r) => r[2] > 965 && r[2] < 1500), [true], 'most are nearly there, so it goes in front of the last one');
  const alone = make(1); wait(alone, 61, [100]); assert.equal(alone.frame().rockets.length, 1, 'a solo racer gets one too, to launch into the air');
});

test('a rocket flies to whoever is in first and sends them back to the very start', () => {
  const h = make(3), [a, b, c] = h.racers; wait(h, 60.1, [100, SOLID, 1000]); const [[, x, z]] = h.frame().rockets;
  put(a, { x, z: z - 2, vz: 30.95 }); put(b, { z: SOLID, checkpointReached: true, rocketUsed: true, section: 6 }); h.advance((h.tick + 1) * 1000 / 60 + 1); assert.equal(h.self(a).held, 'rocket'); assert.equal(h.self(a).aim, true); assert.deepEqual(h.frame().rockets, []);
  put(a, { z: 100 }); put(b, { z: SOLID }); assert.ok(h.control('m0', { t: 'fire', seq: 1 })); assert.equal(h.self(a).held, null); const [shot] = h.frame().shots; assert.equal(shot[0], 1); assert.equal(shot[5], b.seat, 'everybody is told whom it is flying at'); const fired = h.tick;
  while (h.tick < fired + FLIGHT_TICKS - 1) { put(a, { z: 100 }); put(b, { z: SOLID }); put(c, { z: 1000 }); h.advance((h.tick + 1) * 1000 / 60 + 1); } assert.equal(b.blastedAt, 0); h.shaken(); h.advance((h.tick + 1) * 1000 / 60 + 1);
  assert.ok(b.blastedAt && b.sim.falling && b.sim.vy > 0, 'thrown up first'); assert.deepEqual(h.shaken(), ['m1'], 'their phone hears it at once'); assert.equal(a.hits, 1); assert.deepEqual(h.frame().shots, []); assert.ok(h.frame().pos[1][5] > h.tick, 'the others see the flip');
  const hit = h.tick; while (b.sim.falling) h.advance((h.tick + 1) * 1000 / 60 + 1); assert.ok(h.tick - hit < 75, 'back within a moment'); assert.equal(b.sim.z, 0); assert.equal(b.sim.checkpointReached, false); assert.equal(b.sim.rocketUsed, false); assert.ok(c.sim.z > 900 && !c.blastedAt);
});

test('the leader can fire backwards at second and the launch lock survives a change of position or a fall', () => {
  const h = make(), [a, b] = h.racers; wait(h, 60.1, [100, 90]); const [[, x, z]] = h.frame().rockets; put(a, { x, z: z - 2, vz: 30.95 }); put(b, { z: 90 }); h.advance((h.tick + 1) * 1000 / 60 + 1);
  assert.equal(h.self(a).held, 'rocket'); assert.equal(h.self(a).aim, true);
  assert.ok(h.control('m0', {t:'fire',seq:1}));
  assert.equal(h.frame().shots[0][5], b.seat);
  assert.equal(h.self(a).held, null);
  put(a, { z: 100 }); put(b, { z: SOLID, checkpointReached: true }); const fired = h.tick; while (h.tick < fired + FLIGHT_TICKS) { put(a, { z: 100 }); if (h.tick < fired + 30) put(b, { z: SOLID }); else if (h.tick === fired + 30) Object.assign(b.sim, { falling: true, grounded: false }); h.advance((h.tick + 1) * 1000 / 60 + 1); }
  while (b.sim.falling) h.advance((h.tick + 1) * 1000 / 60 + 1); assert.equal(b.sim.z, 0, 'the start, not halfway');
});

test('the flight goes up, across and down onto the racer, wherever they have got to', () => {
  const from = { x: 3, z: 100 }, at = { x: -5, y: 0, z: 400 }, way = Array.from({ length: 51 }, (_, i) => rocketAt(from, 1, at, i / 50)); assert.deepEqual([way[0].x, way[0].y, way[0].z, way[0].pitch], [3, 1, 100, 0]); assert.deepEqual([way[50].x, way[50].y, way[50].z], [-5, 1, 400]); assert.equal(way[50].pitch, Math.PI);
  assert.ok(way[25].y >= 10 && way[20].z > 150); for (let i = 1; i < way.length; i++) assert.ok(way[i].z >= way[i - 1].z && way[i].pitch >= way[i - 1].pitch && Math.abs(way[i].y - way[i - 1].y) < 1.2, 'no jumps');
});

test('a turtle targets the nearest rival despite steering, and a hit only slows', () => {
  for (const x of [0,1,-0.5]) { const h = make(), [a, b] = h.racers, pad = track.items.find((i) => i.kind === 'turtle' && i.z > SOLID - 400 && i.z < SOLID); put(a, { x: pad.x, z: pad.z - 2, vz: 30 }); put(b, { z: 100 }); h.advance(17); assert.equal(h.self(a).held, 'turtle'); h.control('m0', { t: 'input', seq: 1, x }); assert.ok(h.control('m0', { t: 'fire', seq: 2 })); const [shot] = h.frame().shots; assert.equal(Math.sign(shot[3]), Math.sign(b.sim.x - a.sim.x)); assert.ok(shot[4] < 0, 'nearest racer is behind'); }
  const h = make(), [a, b] = h.racers; put(b, { x: 0, z: SOLID, checkpointReached: true }); put(a, { x: 0, z: SOLID - 14 }); const pad = track.items.find((i) => i.kind === 'turtle' && i.z < SOLID && i.z > SOLID - 400); put(a, { x: pad.x, z: pad.z - 2, vz: 30 }); h.advance(17); put(a, { x: 0, z: SOLID - 14 }); put(b, { x: 0, z: SOLID }); assert.ok(h.control('m0', { t: 'fire', seq: 1 }));
  for (let i = 0; i < 40 && !b.impactUntil; i++) { put(b, { x: 0, z: SOLID }); h.advance((h.tick + 1) * 1000 / 60 + 1); } assert.ok(b.impactUntil > b.tick && !b.sim.falling && b.sim.z >= SOLID, 'slowed where they are'); assert.equal(a.hits, 1);
});

test('a token is taken the moment the kart reaches it, once, and the phone uses the same rule', () => {
  const h = make(), [a, b] = h.racers, mark = track.marks.find((m) => m.z > 200); put(b, { z: SOLID }); put(a, { x: mark.x + 1.7, z: mark.z - 4, vz: 30.95 }); let at = null;
  while (a.sim.z < mark.z + 4) { const z0 = a.sim.z; h.advance((h.tick + 1) * 1000 / 60 + 1); const mine = reaches(mark, z0, a.sim); if (a.collected.size && at === null) { at = a.sim.z; assert.ok(mine, 'the phone sees it in the same step'); } } assert.ok(at < mark.z - 1.2, 'as the nose of the kart touches it: ' + (at - mark.z).toFixed(2)); assert.equal(h.self(a).tokens, 1);
  assert.equal(reaches(mark, mark.z - 1, { x: mark.x + 2, y: 0, z: mark.z }), false, 'not when driving past'); assert.equal(reaches(mark, mark.z - 1, { x: mark.x, y: 2, z: mark.z }), false, 'not when jumping over'); assert.equal(reaches(mark, mark.z + 2, { x: mark.x, y: 0, z: mark.z + 2.5 }), false, 'not behind');
});

test('the coin sound is two short clinks, and silent when it should be', () => {
  const stops = [], all = [], param = { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, node = () => { const n = { connect() {}, disconnect() { this.done = true; } }; all.push(n); return n; };
  const ctx = { state: 'running', currentTime: 3, createOscillator: () => Object.assign(node(), { frequency: param, start() {}, stop(t) { stops.push(t); this.onended(); } }), createGain: () => Object.assign(node(), { gain: param }) };
  playCoinSound(ctx, {}, 0); playCoinSound({ ...ctx, state: 'suspended' }, {}, 0.1); assert.equal(all.length, 0); playCoinSound(ctx, {}, 0.1); assert.equal(stops.length, 6); assert.ok(Math.max(...stops) - 3 < 0.3); assert.ok(all.every((n) => n.done));
});

test('a fall brings a racer back at the start of the section they had reached, and a rocket at the very start', () => {
  const h = make(), [a, b] = h.racers, fall = (p) => { Object.assign(p.sim, { falling: true, grounded: false, vy: -5, y: -1 }); while (p.sim.falling) h.advance((h.tick + 1) * 1000 / 60 + 1); };
  put(b, { z: 3500 }); put(a, { z: 30, vz: 30 }); fall(a); assert.equal(a.sim.z, 0, 'the first section starts at the start line');
  put(a, { x: 0, z: DISTRICT_LENGTH * 2 - 0.2, vz: 30 }); h.advance((h.tick + 1) * 1000 / 60 + 1); assert.equal(a.sim.section, 2); put(a, { x: 0, z: 960 }); fall(a); assert.equal(a.sim.z, 768); assert.equal(a.sim.checkpointReached, false);
  put(a, { x: 0, z: DISTRICT_LENGTH * 9 + 5, vz: 30 }); h.advance((h.tick + 1) * 1000 / 60 + 1); put(a, { x: 0, z: DISTRICT_LENGTH * 9 + 8 }); fall(a); assert.equal(a.sim.z, 3456);
  for (let k = 0; k < 10; k++) assert.ok(isSafeRespawnPoint({ x: 0, z: k * DISTRICT_LENGTH }), 'solid ground, away from every hazard: section ' + (k + 1));
});

test('when the clock runs out, finishers come first and the rest are placed by how far along they are', () => {
  const h = make(5), [a, b, c, d, e] = h.racers; put(a, { z: 900 }); put(b, { z: 2310 }); Object.assign(c.sim, { z: 3840, finished: true, finishTime: 200 }); Object.assign(d.sim, { z: 3840, finished: true, finishTime: 190 }); put(e, { z: 3000 }); e.dnf = true;
  assert.deepEqual(h.ranked().map((p) => p.seat), [d.seat, c.seat, b.seat, a.seat], 'somebody who left has no place');
});

const step = h => h.advance((h.tick + 1) * 1000 / 60 + 1);

function takeRocket(count) {
  const h = make(count);
  const places = Array.from({length:count}, (_,i) => 100 + 25*i);
  wait(h, 60.1, places);
  const [[,x,z]] = h.frame().rockets;
  const [a] = h.racers;
  put(a,{x,z:z-2,vz:30.95});
  step(h);
  assert.equal(h.self(a).held,'rocket');
  assert.equal(h.self(a).rocketSeconds,3);
  return h;
}

test('a ten-racer heat counts 3, 2, 1 on the server and launches once at the current leader, including from first', () => {
  for (const leads of [false,true]) {
    const h = takeRocket(10), [shooter] = h.racers;
    const start = h.tick;
    const positions = h.racers.map((_,i)=>100+25*i);
    const hold = () => {
      h.racers.forEach((p,i) => put(p,{x:0,z:positions[i]}));
      step(h);
    };
    // Swap the lead near launch. The target is chosen at the moment of firing.
    for (let i=0;i<180;i++) {
      assert.equal(h.self(shooter).rocketSeconds,3-Math.floor(i/60));
      assert.equal(h.frame().shots.length,0);
      if (i===171) positions[0]=leads?390:200;
      if (i===177) positions[5]=350;
      hold();
    }
    const target=h.racers[5];
    assert.equal(h.tick,start+180);
    assert.equal(h.self(shooter).held,null);
    const [shot]=h.frame().shots;
    assert.equal(shot[0],1);
    assert.equal(shot[4],h.tick);
    assert.equal(shot[5],target.seat);
    assert.equal(shot[6],shooter.seat);
    assert.equal(h.control('m0',{t:'fire',seq:1}),false);
    for(let i=0;i<FLIGHT_TICKS;i++) hold();
    assert.equal(target.blastedAt,h.tick);
    assert.deepEqual(h.racers.filter(p=>p.blastedAt),[target]);
    assert.equal(shooter.hits,1);
    assert.equal(h.frame().shots.length,0);
  }
});

test('an early tap one step before timeout spends the rocket exactly once', () => {
  const h=takeRocket(2), [a,b]=h.racers;
  const drive=()=>{put(a,{x:0,z:100});put(b,{x:0,z:150});step(h);};
  for(let i=0;i<179;i++)drive();
  assert.equal(h.self(a).rocketSeconds,1);
  assert.equal(h.control('m0',{t:'fire',seq:1}),true);
  assert.equal(h.control('m0',{t:'fire',seq:2}),false);
  drive();
  assert.equal(h.frame().shots.length,1);
  assert.equal(h.self(a).held,null);
  for(let i=0;i<FLIGHT_TICKS;i++)drive();
  assert.equal(a.hits,1);
  assert.equal(h.frame().shots.length,0);
});

test('if the only opponent leaves, the timeout launches the rocket into the air without a self-hit',()=>{
  const h=takeRocket(2), [a,b]=h.racers;
  b.dnf=true;
  assert.equal(h.self(a).aim,false);
  for(let i=0;i<181;i++){put(a,{x:0,z:100});step(h);}
  assert.equal(h.self(a).held,null);
  const [shot]=h.frame().shots;
  assert.equal(shot[0],1); assert.equal(shot[5],-1, 'aimed at nobody'); assert.equal(shot.length,9);
  for(let i=0;i<FLIGHT_TICKS;i++){put(a,{x:0,z:100});step(h);}
  assert.equal(h.frame().shots.length,0);
  assert.equal(a.hits,0);
  assert.equal(a.blastedAt,0);
  assert.equal(b.blastedAt,0);
});

test('two rockets locked on the same leader have distinct flights and never switch to a passing racer', () => {
  const racers=make(4).racers;
  racers.forEach((p,i)=>put(p,{x:0,z:100-i*10}));
  const log=[];
  const launchers=makeLeaderPickupRound({always:true,bench:(p,kind,from)=>log.push([p.seat,kind,from])});
  for(const i of [2,3]) {
    assert.ok(launchers.collect(racers[i],i,180));
    assert.equal(launchers.fire(racers[i],racers,0).target,racers[0].id);
  }
  assert.equal(launchers.flying().length,2);
  racers[1].sim.z=130;
  for(const s of launchers.visible(racers,FLIGHT_TICKS/2)) assert.ok(s.y>8);
  launchers.resolve(racers,FLIGHT_TICKS);
  assert.deepEqual(log,[2,3].map(i=>[racers[0].seat,'leader-rocket',racers[i].id]));
  assert.deepEqual(launchers.flying(),[]);
});
