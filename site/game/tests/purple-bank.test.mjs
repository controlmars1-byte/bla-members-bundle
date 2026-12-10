import test from "node:test";
import assert from "node:assert/strict";
import { COURSE } from "../shared/course.js";
import { PLAYER, SIM } from "../shared/constants.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";
import { PURPLE_PAD_Z, PURPLE_DASH_TICKS, PURPLE_DASH_SPEED } from "../shared/purple-bank.js";
const idle={x:0,forward:0,jump:false,dive:false};
const deck=COURSE.find(x=>x.id==="d4-o8");
function setup(x=0){return Object.assign(makePlayerState("bloop"),{x,z:PURPLE_PAD_Z-.59,vz:PLAYER.baseSpeed});}
test("purple pad triggers a bank and hoop score only if the kart aims inside",()=>{
 const p=setup(),events=[];
 for(let i=0;i<51;i++)events.push(...stepPlayer(p,idle,i*SIM.dt));
 assert.deepEqual(events,["purple-launch","purple-bank","purple-score"]);
 assert.ok(p.purpleDashTicks>0&&p.purpleDashTicks<=PURPLE_DASH_TICKS);
 assert.equal(p.vz,PURPLE_DASH_SPEED);assert.equal(p.rocketTicks,0);assert.equal(p.rocketUsed,false);
 const bad=setup();let e=[];
 for(let i=0;i<51;i++) e.push(...stepPlayer(bad,{...idle,x:i?1:0},i*SIM.dt));
 assert.ok(e.includes("purple-launch")&&e.includes("purple-miss"));assert.ok(!e.includes("purple-score"));
 assert.equal(bad.purpleDashTicks,0);
});
test("side bridges and a dropped deck cannot trigger the purple pad",()=>{
 const p=setup(10.8);
 assert.ok(!stepPlayer(p,idle,0).includes("purple-launch"));
 const dropped=setup();
 assert.ok(!stepPlayer(dropped,idle,deck.cycle-deck.dropFor+.1).includes("purple-launch"));
 assert.equal(dropped.falling,false);
 assert.equal(dropped.courtLiftId,deck.id);
});

test("a timed Jump makes the scored shot green without changing its speed or duration",()=>{
 const a=setup(),b=setup();
 for(let i=0;i<50;i++){
  const t=i*SIM.dt;
  stepPlayer(a,{...idle,jump:a.purpleFlight?.tick===35},t);
  stepPlayer(b,idle,t);
 }
 assert.equal(a.purplePerfect,true);assert.equal(b.purplePerfect,false);
 assert.equal(a.purpleDashTicks,b.purpleDashTicks);
 assert.equal(a.vz,b.vz);assert.equal(a.z,b.z);
});
test("an early press or a miss earns no Perfect Release",()=>{
 const early=setup(),miss=setup();
 for(let i=0;i<50;i++){
   const t=i*SIM.dt;
   stepPlayer(early,{...idle,jump:early.purpleFlight?.tick===4||early.purpleFlight?.tick===35},t);
   stepPlayer(miss,{...idle,jump:miss.purpleFlight?.tick===35,x:miss.purpleFlight?.banked?1:0},t);
 }
 assert.equal(early.purplePerfect,false);
 assert.equal(miss.purplePerfect,false);
});
