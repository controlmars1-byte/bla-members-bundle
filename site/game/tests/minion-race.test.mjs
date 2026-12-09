import test from "node:test";
import assert from "node:assert/strict";
import { makePlayerState } from "../shared/sim.js";
import { minionCount, stepMinion, tryMinionBump, stepBumpedRacer } from "../tournament/minion-race.js";

test("bot fill follows the owner targets across race sizes without taking human seats", () => {
  assert.deepEqual([1,20,50,80,100].map(n=>minionCount(n)),[50,30,40,20,0]);
  assert.equal(minionCount(2,8),6);
  for(let i=1;i<=100;i++) assert.ok(i+minionCount(i)<=100);
  assert.throws(()=>minionCount(0),RangeError);
});

test("a minion can finish Level 1 with ordinary controls and no respawn", () => {
  const p=makePlayerState("bloop",0);
  for(let t=0;t<9000&&!p.finished;t++)stepMinion(p,t);
  assert.ok(p.finished,JSON.stringify({z:p.z,falls:p.falls,hits:p.hits}));
  assert.equal(p.falls,0);
  assert.ok(p.finishTime>=116&&p.finishTime<130);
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
