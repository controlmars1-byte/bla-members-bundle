import test from "node:test";
import assert from "node:assert/strict";
import { createPilot } from "../tournament/pilot.js";
import { AVATAR_WINDOW_MS } from "../tournament/rooms.js";
import { makePlayerState } from "../shared/sim.js";
import { minionCount, stepMinion, tryMinionBump, stepBumpedRacer } from "../tournament/minion-race.js";

test("bot fill follows the owner targets across race sizes without taking human seats", () => {
  assert.deepEqual([1,20,50,80,100].map(n=>minionCount(n)),[50,30,40,20,0]);
  assert.equal(minionCount(2,8),6);
  for(let i=1;i<=100;i++) assert.ok(i+minionCount(i)<=100);
  assert.throws(()=>minionCount(0),RangeError);
});

test("mid-pack and slower Minions finish Level 1 with ordinary controls and no respawn", () => {
  const regular = makePlayerState("bloop");
  const slower = makePlayerState("bloop");
  for (let tick = 0; tick < 9000 && !slower.finished; tick++) {
    stepMinion(regular, tick);
    stepMinion(slower, tick, { slower: true });
  }
  assert.ok(regular.finished && slower.finished);
  assert.equal(regular.falls, 0);
  assert.equal(slower.falls, 0);
  assert.ok(regular.finishTime >= 120 && regular.finishTime < 135);
  assert.ok(slower.finishTime > regular.finishTime && slower.finishTime < 145);
});

test("the private pilot fills a solo room and keeps simultaneous races isolated", () => {
  let now = 0;
  const pilot = createPilot({ now: () => now, minionsEnabled: true, disconnectMs: 30_000 });
  const first = pilot.join("First");
  const second = pilot.join("Second");
  assert.equal(first.state.room.id, second.state.room.id);
  now = AVATAR_WINDOW_MS;
  const solo = pilot.join("Solo");
  assert.notEqual(solo.state.room.id, first.state.room.id);
  assert.equal(pilot.state(first.token).room.racers.filter(r => r.minion).length, minionCount(2));

  now += AVATAR_WINDOW_MS;
  const soloStart = pilot.state(solo.token).room;
  assert.equal(soloStart.racers.filter(r => r.minion).length, 50);
  assert.equal(soloStart.roster.length, 1);
  now += 1000;
  const soloRacing = pilot.state(solo.token).room;
  assert.ok(soloRacing.racers.filter(r => r.minion).every(r => r.z > 0));
  assert.ok(pilot.state(second.token).room.racers.every(r => !soloRacing.racers.some(s => s.id === r.id)));
});

test("the default pilot still waits for a second human and keeps Minions disabled", () => {
  let now = 0;
  const pilot = createPilot({ now: () => now, disconnectMs: 30_000 });
  const first = pilot.join("One");
  assert.equal(first.state.room, null);
  pilot.join("Two");
  now = AVATAR_WINDOW_MS;
  const room = pilot.state(first.token).room;
  assert.equal(room.racers.length, 2);
  assert.ok(room.racers.every(r => !r.minion));
});

test("a server-validated Minion bump slows a human without forcing a fall or locking controls", () => {
  const bot={sim:makePlayerState("bloop",0)}, human={sim:makePlayerState("bloop",0)};
  Object.assign(bot.sim,{x:1,z:12,grounded:true});Object.assign(human.sim,{x:0,z:12,grounded:true,vz:30.95});
  assert.ok(tryMinionBump(bot,human,10));assert.equal(human.sim.z,12);
  assert.equal(tryMinionBump(bot,human,11),false);
  stepBumpedRacer(human,{x:-1,jump:false,dive:false},11);
  assert.ok(human.sim.vz>0&&human.sim.vz<24&&human.sim.x<0);
  assert.equal(human.sim.falls,0);assert.equal(human.sim.hits,0);assert.equal(human.sim.falling,false);
  bot.sim.z=100;
  assert.equal(tryMinionBump(bot,human,200),false);
});
