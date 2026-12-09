import test from "node:test";
import assert from "node:assert/strict";
import { createPilot } from "../tournament/pilot.js";
import { runFullPilotRace } from "./full-pilot-driver.mjs";

test("two humans and 49 Minions: normal spawn, earned pickups, a full-course race, and verified finishes",async()=>{
  let ms=0;
  const pilot=createPilot({now:()=>ms,minionsEnabled:true});
  const peers=[pilot.join("Collector"),pilot.join("Outside")];
  const tokens=peers.map(x=>x.token);
  const lockAt=pilot.state(tokens[0]).room.lockAt;
  const trace=await runFullPilotRace({ids:peers.map(x=>x.state.self.id),lockAt,setClock:t=>{ms=t;},
    read:n=>pilot.state(tokens[n]),apply:(n,action,payload)=>pilot.apply(tokens[n],action,payload)});
  assert.throws(()=>pilot.apply(tokens[0],"input",{round:1,seq:10000,x:1}),{code:"NOT_RACING"});
  assert.throws(()=>pilot.apply(tokens[0],"fire-rocket",{round:1}),{code:"NOT_RACING"});
  console.log("Full authoritative race QA",JSON.stringify(trace));
});
