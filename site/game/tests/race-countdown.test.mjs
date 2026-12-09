import test from "node:test";
import assert from "node:assert/strict";
import {countdownCue,createCountdownPresenter} from "../shared/race-countdown.js";
test("fixed timing presents 3, 2, 1, GO and clears",()=>{
 assert.deepEqual([-3,-2,-1,0].map(t=>countdownCue(t<0?"countdown":"running",t)),["3","2","1","GO!"]);
 assert.equal(countdownCue("running",.66),"");assert.equal(countdownCue("ready",0),"");
});
test("GO sounds only once per run; cancel and restart are safe",()=>{
 let count=0;const surface={classList:{toggle(){}}};
 const p=createCountdownPresenter(surface,()=>count++);
 p.update("running",0);assert.equal(count,0);
 p.reset();p.update("countdown",-3);p.update("countdown",-2);p.update("countdown",-1);
 p.update("running",0);p.update("running",.5);
 assert.equal(surface.textContent,"GO!");assert.equal(count,1);
 p.update("running",1);assert.equal(surface.hidden,true);
 p.reset();p.update("countdown",-3);p.update("running",0);assert.equal(count,2);
});
