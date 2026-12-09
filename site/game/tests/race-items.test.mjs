import assert from "node:assert/strict";
import test from "node:test";
import { makeRaceItems } from "../tournament/race-items.js";

const racer=(id,x,z,bot=false) => ({id,bot,input:{x:1},sim:{ x,z,y:0,grounded:true }});

test("laser charges once, slows only the nearest valid human or bot, and retains a missed shot", () => {
  const slow=[], benches=[];
  const room=makeRaceItems({finishZ:100,sites:[{x:0,z:10,kind:"laser"}],
    slow:(p,until)=>slow.push([p.id,until]),bench:p=>benches.push(p.id)});
  const a=racer("you",0,10);
  assert.ok(room.collect(a,9,0));
  assert.equal(room.fire(a, [a], "laser",0),false);
  assert.equal(room.held(a.id),"laser");
  const minion=racer("bot",0,14,true), human=racer("racer",0,17);
  assert.ok(room.fire(a,[a,human,minion],"laser",1));
  assert.deepEqual(slow,[["bot",73]]);
  assert.deepEqual(benches,[]);
  assert.equal(room.held(a.id),null);
  assert.equal(room.visible(1).beams.length,1);
  room.advance([a,minion,human],8);
  assert.equal(room.visible(8).beams.length,0);
  assert.equal(room.collect(a,9,299),false);
  assert.equal(room.collect(minion,9,300),false);
  assert.equal(room.collect(a,9,300),true);
  assert.ok(room.fire(a,[a,human],"laser",301));
  assert.deepEqual(slow,[["bot",73],["racer",373]]);
});

test("a turtle visibly ricochets, can bench a minion or human only once, and can be farmed again", () => {
  for (const bot of [false, true]) {
    const benches=[];
    const room=makeRaceItems({finishZ:90,sites:[{x:11,z:10,kind:"turtle"}],
      bench:(p,why)=>benches.push([p.id,why]),slow:()=>assert.fail("turtle did not slow")});
    const a=racer("human",11,10), target=racer("target",9.2,14.1,bot);
    assert.ok(room.collect(a,9,0));
    assert.ok(room.fire(a,[a,target],"turtle",0));
    assert.equal(room.fire(a,[a,target],"turtle",0),false);
    room.advance([a,target],1);
    room.advance([a,target],2);
    assert.equal(room.visible(2).turtles[0].bounces,1);
    assert.deepEqual(benches,[]);
    for (let i=3;i<12;i++) room.advance([a,target],i);
    assert.deepEqual(benches,[["target","turtle"]]);
    assert.deepEqual(room.visible(12).turtles,[]);
    assert.equal(room.collect(a,9,200),false);
    assert.ok(room.collect(a,9,300));
  }
});

test("bots cannot collect or fire, picking requires passing the box on the ground", () => {
  const room=makeRaceItems({finishZ:100,sites:[{x:0,z:10,kind:"turtle"}],bench(){},slow(){}});
  const bot=racer("bot",0,10,true), human=racer("human",0,10);
  assert.equal(room.collect(bot,9,0),false);
  assert.equal(room.fire(bot,[bot,human],"turtle",0),false);
  human.sim.grounded=false;
  assert.equal(room.collect(human,9,0),false);
  human.sim.grounded=true;
  assert.equal(room.collect(human,10,0),false);
  assert.equal(room.collect(human,9,0),true);
});

test("turtles expire at the finish and cannot hit an airborne target or their shooter", () => {
  const room=makeRaceItems({finishZ:16,sites:[{x:0,z:10,kind:"turtle"}],
    bench:()=>assert.fail("invalid turtle target"),slow(){}});
  const a=racer("a",0,10),other=racer("flying",1,11);other.sim.y=5;
  assert.ok(room.collect(a,9,0));
  assert.ok(room.fire(a,[a,other],"turtle",0));
  for(let i=1;i<=20;i++) room.advance([a,other],i);
  assert.deepEqual(room.visible(20).turtles,[]);
});
