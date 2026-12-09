import assert from "node:assert/strict";
import test from "node:test";
import {createPilot} from "../tournament/pilot.js";

test("server-owned kart pickup, targeted laser slowdown and no position reset",()=>{
 let now=0;
 const pilot=createPilot({now:()=>now,leaderPickups:false,disconnectMs:90_000});
 const target=pilot.join("Ahead"), player=pilot.join("Laser");
 now=14_000;pilot.advance();
 const round=pilot.state(player.token).room.round.number;
 const step=()=>{now+=16;pilot.advance();return pilot.state(player.token).room;};
 const item=kind=>pilot.apply(player.token,"fire-item",{round,kind,target:target.state.self.id+1});
 const steer=(who,seq,x,dive=false)=>pilot.apply(who.token,"input",{round,seq,x,dive});
 assert.equal(item("laser").fired,false);
 steer(target,1,0,true);steer(player,1,-1);
 let view;
 for(let i=0;i<21;i++){view=step();if(view.heldItem) break;}
 assert.equal(view.heldItem,"laser");
 assert.equal(item("turtle").fired,false);
 steer(player,2,1);
 for(let i=0;i<40;i++){view=step();if(view.racers[1].x > -1.6)break;}
 const before=view.racers[0].z;
 assert.equal(item("laser").fired,true);
 assert.equal(item("laser").fired,false);
 const observed=step();
 assert.equal(observed.heldItem,null);
 assert.equal(observed.itemBeams.length,1);
 assert.deepEqual(pilot.state(target.token).room.itemBeams,observed.itemBeams);
 steer(target,2,-1); for(let i=0;i<5;i++)view=step();
 const playerP=view.racers[1], targetP=view.racers[0];
 assert.ok(targetP.z>before && targetP.z<playerP.z);
 assert.ok(targetP.x<0 && !targetP.finished && !targetP.dnf);
});
