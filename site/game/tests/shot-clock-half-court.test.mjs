import test from "node:test";
import assert from "node:assert/strict";
import {COURSE, ROCKET_PLATFORM, groundAt, obstacleState} from "../shared/course.js";
import {HALF_COURT_PLATFORM_ID, halfCourtPlan} from "../graphics/shot-clock-half-court.js";

const def=COURSE.find(x=>x.id===HALF_COURT_PLATFORM_ID);
test("screenshot platform alone gets court art; both arcs fit inside its drop deck",()=>{
 assert.equal(def.z,1478); assert.notEqual(def.id,ROCKET_PLATFORM.id);
 const plan=halfCourtPlan(def);
 assert.ok(plan.innerR<plan.outerR); assert.ok(plan.freeThrowZ<plan.hoopZ);
 assert.ok(plan.lines.length>70);
 for(const seg of plan.lines)for(let i=0;i<4;i+=2){
   assert.ok(Math.abs(seg[i])<def.platformHalf);
   assert.ok(seg[i+1]>0&&seg[i+1]<def.length);
 }
});
test("center deck remains timed and both side bridges remain crossable during a drop",()=>{
 const drop=def.cycle-def.dropFor+.1,z=def.z+def.length/2;
 assert.equal(obstacleState(def,drop).platform.dropped,true);
 assert.equal(groundAt(0,z,drop),false);
 for(const x of [-10.5,10.5])assert.equal(groundAt(x,z,drop),true);
 assert.equal(groundAt(0,z,0),true);
});
