import assert from "node:assert/strict";
import test from "node:test";
import { bestGhost, decodeGhost, ghostPose, makeGhostRecorder, seedForRace } from "../shared/race-ghost.js";
import { makePlayerState, sanitiseInput, stepPlayer } from "../shared/sim.js";
import { SIM } from "../shared/constants.js";
import { COURSE, obstacleState } from "../shared/course.js";

const course="streetball-city-v1",physics="streetball-sim-60-v1";
const key={course,physics,seed:seedForRace(course,"daily:2026-12-10")};
function shortTrace(finishTick=21) {
  const rec=makeGhostRecorder(key);
  rec.sample(0,{x:0,y:0,z:0});
  rec.sample(6,{x:0,y:2,z:6});
  rec.sample(13,{x:0,y:0,z:0},true);
  return rec.finish(finishTick,{x:0,y:0,z:8,finished:true});
}

test("race seeds depend on explicit course and label, not clock or randomness",()=>{
  assert.equal(key.seed,seedForRace(course,"daily:2026-12-10"));
  assert.notEqual(key.seed,seedForRace(course,"daily:2026-12-11"));
  assert.notEqual(key.seed,seedForRace("other-course","daily:2026-12-10"));
  assert.throws(()=>seedForRace(course,""),TypeError);
});

test("same seed and inputs produce matching layouts, events and sampled poses",()=>{
  const pad=COURSE.find(d=>d.type==="spring-pads");
  const drive=()=>{
    const p=makePlayerState("bloop",key.seed), recorder=makeGhostRecorder(key);
    recorder.sample(0,p);
    const inspected=[];
    for (let tick=1;tick<160;tick++){
      const events=stepPlayer(p,sanitiseInput({x:tick<45?-.2:0,jump:tick===77}),(tick-1)*SIM.dt);
      if(recorder.sample(tick,p,events.includes("respawn"))){
        inspected.push({events,x:p.x,y:p.y,z:p.z});
      }
    }
    return {inspected,initialPad:obstacleState(pad,0,p.padSeed)};
  };
  assert.deepEqual(drive(),drive());
});

test("ghost playback is version-locked and malformed/oversized traces are rejected",()=>{
  const trace=shortTrace();
  assert.deepEqual(decodeGhost(JSON.stringify(trace),key),trace);
  assert.equal(decodeGhost(JSON.stringify(trace),{...key,physics:"later"}),null);
  assert.equal(decodeGhost(JSON.stringify(trace),{...key,course:"other"}),null);
  assert.equal(decodeGhost(JSON.stringify(trace),{...key,seed:1+key.seed}),null);
  assert.equal(decodeGhost("invalid",key),null);
  assert.equal(decodeGhost(" ".repeat(360_001),key),null);
  trace.frames[1][0]=0;
  assert.equal(decodeGhost(JSON.stringify(trace),key),null);
});

test("interpolation stays cosmetic and snaps rather than bridging respawns",()=>{
  const trace=shortTrace();
  assert.deepEqual(ghostPose(trace,3),{x:0,y:1,z:3});
  assert.deepEqual(ghostPose(trace,12),{x:0,y:2,z:6});
  assert.deepEqual(ghostPose(trace,13),{x:0,y:0,z:0});
  assert.deepEqual(ghostPose(trace,21),{x:0,y:0,z:8});
  assert.equal(ghostPose(trace,22),null);
});

test("only a completed compatible faster run replaces the previous ghost",()=>{
  const rec=makeGhostRecorder(key);
  rec.sample(0,{x:0,y:0,z:0});
  assert.equal(rec.finish(10,{x:0,y:0,z:5,finished:false}),null);
  const incumbent=shortTrace(21),fast=shortTrace(20),slow=shortTrace(22);
  assert.equal(bestGhost(incumbent,fast,key),fast);
  assert.equal(bestGhost(incumbent,slow,key),incumbent);
  assert.equal(bestGhost(incumbent,shortTrace(21),key),incumbent);
});
