import {readFile} from "node:fs/promises";
import {Script} from "node:vm";

import test from "node:test";
import assert from "node:assert/strict";
import {createPilot, playtestPickupSites} from "../tournament/pilot.js";
import {FINISH_Z, isSafeRespawnPoint} from "../shared/course.js";
import {PURPLE_PAD_Z} from "../shared/purple-bank.js";
import {PLAYER} from "../shared/constants.js";

test("the full track separates safe pickups across ten districts and has no spawn freebies",()=>{
 const {crates,items}=playtestPickupSites(FINISH_Z);
 assert.deepEqual([crates.length,items.filter(p=>p.kind==="laser").length,items.filter(p=>p.kind==="turtle").length],[10,6,50]);
 const all=[...crates,...items].sort((a,b)=>a.z-b.z);
 assert.ok(all[0].z>25);
 assert.ok(all.every((a,i)=>isSafeRespawnPoint(a)&&(!i||a.z-all[i-1].z>=12)));
 for(let d=0;d<10;d++) {
   const here=p=>Math.floor(p.z/384)===d;
   assert.equal(crates.filter(here).length,1);
   assert.equal(items.filter(p=>here(p)&&p.kind==="turtle").length,5);
 }
 let ms=0;
 const pilot=createPilot({now:()=>ms,minionsEnabled:true,disconnectMs:100_000});
 const a=pilot.join("No Spawn Gift");
 ms=pilot.state(a.token).room.lockAt;
 const v=pilot.state(a.token);
 assert.equal(v.rules.fullLength,true);
 assert.equal(v.room.crates.length,10);
 assert.equal(v.room.itemPads.length,56);
 assert.equal(v.room.heldItem,null);
 assert.equal(v.room.hasRocket,false);
});
test("Perfect Release consumes a timed jump via the room’s authoritative input",()=>{
 let ms=0;
 const pilot=createPilot({now:()=>ms,minionsEnabled:true,disconnectMs:100_000,
  spawnAt:()=>({x:0,z:PURPLE_PAD_Z-.59,vz:PLAYER.baseSpeed})});
 const a=pilot.join("Purple");
 ms=pilot.state(a.token).room.lockAt;
 let v=pilot.state(a.token);
 const round=v.room.round.number;
 assert.ok(v.room.purplePad);
 for(let i=0;i<100&&!v.room.purpleRelease;i++){ms+=17;v=pilot.state(a.token);}
 assert.equal(v.room.purpleFlight,true);
 assert.equal(v.room.purpleRelease,true);
 pilot.apply(a.token,"input",{round,seq:1,x:0,jump:true});
 for(let i=0;i<90&&v.room.purpleFlight;i++){ms+=17;v=pilot.state(a.token);}
 assert.equal(v.room.purpleFlight,false);
 assert.equal(v.room.racers.find(r=>r.id===a.state.self.id).perfectBoost,true);
});

test("the browser player module has no malformed or duplicate declarations",async()=>{
 const client=await readFile(new URL("../tournament/pilot-client.js",import.meta.url));
 assert.doesNotThrow(()=>new Script(String(client)));
});