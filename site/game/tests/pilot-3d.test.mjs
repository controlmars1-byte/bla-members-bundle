import {createPilot,playtestPickupSites} from "../tournament/pilot.js";
import {FINISH_Z} from "../shared/course.js";
import {PLAYER} from "../shared/constants.js";

import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {startPilotServer} from "../tournament/serve-pilot.mjs";
import {fireGestures} from "../tournament/pilot-gestures.js";

test("the 3D loopback route allows only reviewed client assets and pins Three.js",async()=>{
 const s=await startPilotServer({autoTick:false});
 try {
   const r=await fetch(s.origin+"/3d");
   assert.equal(r.status,200);
   assert.equal(r.headers.get("referrer-policy"),"same-origin");
   const refusal=await fetch(s.origin+"/api/join",{method:"POST",
     headers:{"Content-Type":"application/json",Origin:"null"},body:'{"alias":"Untrusted"}'});
   assert.equal(refusal.status,403);
   const html=await r.text(), csp=r.headers.get("content-security-policy");
   const map=html.match(/<script type="importmap">([^<]+)<\/script>/)[1];
   assert.ok(csp.includes("'sha256-"+createHash("sha256").update(map).digest("base64")+"'"));
   assert.match(JSON.parse(map).imports.three,/\/three@0\.170\.0\/build\/three\.module\.js$/);
   assert.match(html,/pilot-3d\.js/);
   for(const p of ["/pilot.js","/pilot-3d.css","/game/arena.js","/game/shared/course.js","/game/tournament/pilot-3d.js","/game/tournament/pilot-gestures.js"]){
     const file=await fetch(s.origin+p); assert.equal(file.status,200,p);assert.ok((await file.text()).length>120,p);
   }
   for(const p of ["/game/tournament/pilot.js","/game/tournament/rooms.js","/game/main.js","/game/package.json"]){
     const file=await fetch(s.origin+p);assert.equal(file.status,404,p);
   }
 }finally{await s.close();}
});

test("an unmodified tap jumps, holding steering with two quick taps fires once",()=>{
 const pending=new Map(), actions=[];
 let seq=0;
 const g=fireGestures({jump:()=>actions.push("jump"),fire:()=>actions.push("fire"),
   schedule:f=>{pending.set(++seq,f);return seq;},unschedule:id=>pending.delete(id)});
 g.tap({at:0}); assert.deepEqual(actions,["jump"]);
 g.tap({at:500,steer:7}); assert.equal(actions.length,1);
 for (const [i,cb] of [...pending]){pending.delete(i);cb();}
 assert.deepEqual(actions,["jump","jump"]);
 g.tap({at:1000,steer:7});g.tap({at:1140,steer:7});
 assert.deepEqual(actions,["jump","jump","fire"]);assert.equal(pending.size,0);
 g.tap({at:1400,steer:7});g.clear();g.tap({at:1550,steer:8});
 assert.deepEqual(actions,["jump","jump","fire"]);
 g.tap({at:1600,steer:8,immediate:true});
 assert.deepEqual(actions,["jump","jump","fire","jump"]);assert.equal(pending.size,0);
});

test("desktop double-click fire requires held Down and never jumps",()=>{
 const actions=[];let used;
 const g=fireGestures({jump:()=>actions.push("jump"),fire:()=>actions.push("fire"),
   schedule:f=>{used=f;return 1;},unschedule:()=>{used=null;}});
 g.tap({at:0,canJump:false});assert.equal(actions.length,0);
 g.tap({at:100,steer:"down",canJump:false});used();assert.equal(actions.length,0);
 g.tap({at:500,steer:"down",canJump:false});g.tap({at:620,steer:"down",canJump:false});
 assert.deepEqual(actions,["fire"]);
});

test("authoritative carried icons appear only after collection for all three types and disappear after spent",()=>{
 for(const kind of ["rocket","laser","turtle"]){
   let time=0;
   const layouts=playtestPickupSites(FINISH_Z);
   const at=kind==="rocket"?layouts.crates[0]:layouts.items.find(p=>p.kind===kind);
   const pilot=createPilot({now:()=>time,minionsEnabled:true,disconnectMs:100_000,
     spawnAt:m=>({x:at.x,z:at.z+(m.seat===0?-.6:5),vz:PLAYER.baseSpeed})});
   const first=pilot.join("Main"), other=pilot.join("Ahead");
   time=pilot.state(first.token).room.lockAt;
   const me=v=>v.room.racers.find(r=>r.id===first.state.self.id);
   assert.deepEqual(me(pilot.state(first.token)).armed,[]);
   time+=90;
   const found=pilot.state(first.token);
   assert.deepEqual(me(found).armed,[kind],kind);
   assert.deepEqual(me(pilot.state(other.token)).armed,[kind],kind);
   const action=kind==="rocket"?"fire-rocket":"fire-item";
   const shot=pilot.apply(first.token,action,{round:found.room.round.number,kind});
   assert.deepEqual(shot,{fired:true},kind);
   assert.deepEqual(me(pilot.state(first.token)).armed,[],kind);
 }
});
