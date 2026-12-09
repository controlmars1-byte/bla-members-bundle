import assert from "node:assert/strict";
import test from "node:test";
import { makeLeaderPickupRound } from "../tournament/leader-pickup.js";
import { humanStandings } from "../tournament/race-ranking.js";
const racer = (i,bot=false) => ({id:"r"+i,alias:"Racer "+i,seat:i,bot,sim:{z:i*2}});

test("ten unique single-use pickups, including no firing without an item",()=>{
  const round=makeLeaderPickupRound({bench(){}});
  const leader=racer(100,true);
  for(let i=1;i<=10;i++){
    const p=racer(i);
    assert.equal(round.fire(p,[p,leader],0),null);
    assert.equal(round.collect(p,i),true);
    assert.equal(round.collect(racer(20),i),false);
    assert.equal(round.fire(p,[p,leader],0)?.target,leader.id);
    assert.equal(round.fire(p,[p,leader],0),null);
    round.resolve([p,leader],99);
  }
  assert.equal(round.remaining(),0);
  assert.equal(round.collect(racer(20),11),false);
});
test("keeps the target selected at fire time and uses the shared bench action",()=>{
  const p=racer(1),a=racer(2,true),b=racer(3), log=[];
  const round=makeLeaderPickupRound({bench:(r,reason)=>log.push([r.id,reason])});
  assert.equal(round.collect(a,1),false);
  round.collect(p,1);a.sim.z=9;
  const hit=round.fire(p,[p,a,b],10);assert.equal(hit.target,a.id);
  b.sim.z=20;
  round.resolve([p,a,b],hit.at-1);assert.deepEqual(log,[]);
  round.resolve([p,a,b],hit.at);round.resolve([p,a,b],hit.at+1);
  assert.deepEqual(log,[[a.id,"leader-rocket"]]);
});
test("human standings number only the podium, with disjoint bands",()=>{
  const racers=Array.from({length:25},(_,i)=>racer(i)).concat(racer(99,true));
  const list=humanStandings(racers);
  assert.equal(list[0].alias,"Racer 24");assert.equal(list.length,25);
  assert.deepEqual(list.map(r=>r.place).filter(Boolean),[1,2,3]);
  assert.deepEqual(list.map(r=>r.band),[...Array(10).fill("top"),...Array(5).fill("middle"),...Array(10).fill("bottom")]);
  assert.deepEqual(humanStandings(racers.slice(0,11)).map(r=>r.band),[...Array(10).fill("top"),"bottom"]);
});
