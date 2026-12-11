import assert from "node:assert/strict";
import {test} from "node:test";
import {readFile} from "node:fs/promises";
import {makePlayerState} from "../shared/sim.js";
import {isSafeRespawnPoint, FINISH_Z} from "../shared/course.js";
import {SIM} from "../shared/constants.js";
import {BOT_COUNTS,localBotCount,makeLocalBotField,stepLocalBotField,localBotStandings} from "../bot-race/field.js";

test("Bot Race accepts only bounded counts; 0 is ordinary Solo and starts no field",()=>{
  assert.deepEqual(BOT_COUNTS,[0,5,10,20]);
  for(const other of [-20,21,1000,5.2,Infinity,"online",null,true])assert.equal(localBotCount(other),0);
  assert.equal(makeLocalBotField(0,1),null);
  assert.equal(makeLocalBotField(21,1),null);
  for(const n of [5,10,20]){
    const f=makeLocalBotField(n,522);
    assert.equal(f.bots.length,n);
    assert.ok(f.bots.every(row=>row.sim.z===0 && isSafeRespawnPoint(row.sim)));
  }
});

test("5/10/20 steady bots finish the actual shared course using a 60 Hz clock", {timeout:50000},()=>{
  for(const [n,seed] of [[5,1],[10,41],[20,391],[20,45891]]) {
    const f=makeLocalBotField(n,seed);
    for(let i=0;i<=Math.round(SIM.raceLimit/SIM.dt) && !f.complete;i++)stepLocalBotField(f);
    assert.equal(f.complete,true);
    assert.equal(f.bots.filter(row=>row.sim.finished).length,n);
    assert.ok(f.bots.every(row=>row.sim.z>=FINISH_Z && row.sim.finishTime>115 && row.sim.finishTime<150));
    assert.ok(new Set(f.bots.map(row=>row.sim.finishTime)).size>1);
  }
});

test("rankings distinguish finishes, active racers and DNF without writing human state",()=>{
  const p=makePlayerState("bloop",17),initial=structuredClone(p);
  const f=makeLocalBotField(5,17);
  for(let i=0;i<200;i++)stepLocalBotField(f);
  assert.deepEqual(p,initial);
  assert.equal(localBotStandings(f,p).filter(row=>row.label==="You").length,1);
  const b=f.bots;
  b[0].sim.finishTime=127;b[0].sim.finished=true;
  b[1].sim.finishTime=125;b[1].sim.finished=true;
  assert.deepEqual(localBotStandings(f,p).slice(0,2).map(row=>row.label),["Bot 2","Bot 1"]);
  const afterPlayer=localBotStandings(f,{...p,finished:true,finishTime:126});
  assert.deepEqual(afterPlayer.slice(0,3).map(row=>row.label),["Bot 2","You","Bot 1"]);
  assert.ok(afterPlayer.slice(3).every(row=>row.state==="racing"));
  assert.equal(localBotStandings(f,p,true).at(-1).state,"dnf");
  f.complete=true;
  assert.ok(localBotStandings(f,p,true).slice(2).every(row=>row.state==="dnf"));
});

test("the Bot branch returns before any existing Solo or Ghost records can be saved",async()=>{
  const s=await readFile(new URL("../main.js",import.meta.url),"utf8");
  const finish=s.slice(s.indexOf("function finishRun"),s.indexOf("ui.start.addEventListener"));
  assert.match(finish,/if \(botField\) \{[\s\S]*?updateLocalBotResults\(\);\s*return;\s*\}\s*const practice = ghostPractice.finish/);
  assert.match(s,/!botField && ghostPractice.active/);
  assert.match(s,/phase === "running" && !botField/);
});
