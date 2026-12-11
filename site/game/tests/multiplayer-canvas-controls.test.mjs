import test from "node:test";
import assert from "node:assert/strict";
import {isDiveFlick} from "../tournament/pilot-gestures.js";
const start={x:20,y:30,at:100,moving:false},end={type:"pointerup",clientX:23,clientY:90,timeStamp:280};
test("Solo-style quick downward flick dives, not a tap, steer, or cancelled touch",()=>{
 assert.equal(isDiveFlick(start,end),true);
 assert.equal(isDiveFlick(start,{...end,clientY:33}),false);
 assert.equal(isDiveFlick(start,{...end,clientX:60}),false);
 assert.equal(isDiveFlick({...start,moving:true},end),false);
 assert.equal(isDiveFlick(start,{...end,type:"pointercancel"}),false);
 assert.equal(isDiveFlick(start,{...end,timeStamp:500}),false);
});
