import assert from "node:assert/strict";
import test from "node:test";
import {createPilot} from "../tournament/pilot.js";
test("10 mystery crates, shared flight position, and leader respawn in one race",()=>{
 let time=0;
 const s=createPilot({now:()=>time,pickupLane:()=>0,disconnectMs:90_000});
 const a=s.join("Leader"),b=s.join("Launcher");time=14_000;s.advance();
 let rb=s.state(b.token).room;assert.equal(rb.crates.length,10);
 const round=rb.round.number;
 s.apply(a.token,"input",{round,seq:1,x:1,dive:true});
 for(let i=0;i<20;i++){time+=16;s.advance();}
 s.apply(a.token,"input",{round,seq:2,x:0});
 for(let i=0;i<90&&!s.state(b.token).room.hasRocket;i++){time+=16;s.advance();}
 rb=s.state(b.token).room;assert.ok(rb.hasRocket);
 assert.ok(s.apply(b.token,"fire-rocket",{round}).fired);
 time+=300;s.advance();
 const view=s.state(a.token).room;assert.equal(view.rockets[0].target,a.state.self.id);
 assert.deepEqual(view.rockets,s.state(b.token).room.rockets);
 assert.ok(view.rockets[0].z>view.rockets[0].from.z);
 const targetZ=view.racers.find(r=>r.id===a.state.self.id).z;
 let reset=false;
 for(let i=0;i<100;i++){time+=16;s.advance();if(s.state(a.token).room.racers.find(r=>r.id===a.state.self.id).z<targetZ/2)reset=true;}
 assert.ok(reset);
});
