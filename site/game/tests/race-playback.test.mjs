import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { makeRacePlayback } from "../shared/race-playback.js";

const STEP = 1000 / 60;
const frame = (tick, {round=1, id="a", phase="race", held=[], z=tick/2}={}) => ({
  self:{id:"me"},
  avatars:[{id:"bloop",colour:"#ffbf20"}],
  room:{id,phase,tick,round:{number:round},
    roster:[{id:"me",avatar:"bloop"}], racers:[{id:"me",z,armed:held}], rockets:[]},
});
test("one outstanding state poll retains a bounded start-relative cadence",()=>{
  const client=readFileSync(new URL("../tournament/pilot-client.js",import.meta.url),"utf8");
  const [anchor]=client.match(/^const remainingPollDelay = .*;$/gm)??[];
  assert.ok(anchor);
  const remainingPollDelay=runInNewContext(`${anchor}
remainingPollDelay`);
  assert.equal(remainingPollDelay(0),75);
  assert.equal(remainingPollDelay(30),45);
  assert.equal(remainingPollDelay(60),16);
  assert.equal(remainingPollDelay(150),16);
  assert.equal(remainingPollDelay(NaN),75);
  assert.equal(remainingPollDelay(-1),75);
});
test("known jitter stays on a monotonic, bounded server timeline and avoids the old 75ms hold",()=>{
  const arrivals=[0,132,242,380,520,619,795,926,1034,1190,1324,1416,1562,1710,1820,1940,2080,2220];
  const playback=makeRacePlayback(STEP);
  let i=0, newest=0, current=-1, oldCurrent=-1, stale=0, oldStale=0, real=0;
  for(let now=0;now<=2200;now+=STEP){
    while(i<arrivals.length && arrivals[i]<=now) {
      newest=Math.round(arrivals[i]/STEP);
      playback.push(frame(newest),arrivals[i++]);
    }
    const [previousArrival,lastArrival]=[arrivals[Math.max(0,i-2)],arrivals[i-1]];
    const lastTick=Math.round(lastArrival/STEP), prevTick=Math.round(previousArrival/STEP);
    const old=prevTick+(lastTick-prevTick)*Math.min(1,Math.max(0,now-lastArrival)/75);
    const sample=playback.sample(now);
    assert.ok(sample.k>=0&&sample.k<=1);
    assert.ok(sample.ms>=current-1e-6);
    assert.ok(sample.ms<=newest*STEP+1e-6,'never invent future movement');
    if(now>=350){
      stale+=Number(Math.abs(sample.ms-current)<1e-6);
      oldStale+=Number(Math.abs(old-oldCurrent)<1e-6);
      real++;
    }
    current=sample.ms; oldCurrent=old;
  }
  assert.ok(oldStale/real > .28, oldStale/real);
  assert.ok(stale/real < .12, stale/real);
});
test("long network gaps stop at last authoritative state; reconnect and new room/round reset safely",()=>{
  const p=makeRacePlayback(STEP);
  p.push(frame(0),0);p.push(frame(7),132);
  const held=p.sample(550);
  assert.equal(held.ms,7*STEP);
  assert.equal(p.sample(800).ms,held.ms);
  p.push(frame(70),1000);
  assert.ok(p.sample(1030).ms>=held.ms);
  p.push(frame(0,{id:"b",round:2}),1050);
  assert.equal(p.sample(1060).current.view.room.id,"b");
  assert.equal(p.sample(1060).ms,0);
  assert.equal(p.sample(1060).prior,null);
  p.push(frame(0,{phase:"complete"}),1100);
  assert.equal(p.sample(1100),null);
});
test("stale ticks cannot rewind, same-tick metadata updates, and reduced motion selects the raw latest pose",()=>{
  const p=makeRacePlayback(STEP);
  assert.equal(p.push(frame(5),100),true);
  assert.equal(p.push(frame(9),191),true);
  assert.equal(p.push(frame(8),225),false);
  const next=frame(9,{held:["rocket"]});
  assert.equal(p.push(next,228),true);
  const sample=p.sample(233,true);
  assert.equal(sample.prior,null);
  assert.equal(sample.current.view,next);
  assert.equal(sample.current.receivedAt,191);
  assert.deepEqual(sample.current.racers.get("me").armed,["rocket"]);
  assert.equal(sample.current.colours.get("bloop"),"#ffbf20");
  assert.equal(sample.current.avatarIds.get("me"),"bloop");
});
