import assert from "node:assert/strict";
import test from "node:test";
import {startPilotServer} from "../tournament/serve-pilot.mjs";
test("two HTTP clients observe player-fired rocket on the leading Minion", async()=>{
 let time=0;
 const server=await startPilotServer({now:()=>time,autoTick:false,minionsEnabled:true,finishZ:104,pickupLane:()=>0,disconnectMs:10000});
 async function op(path,token,body){
  const r=await fetch(server.origin+path,{method:body?"POST":"GET",headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body?{Origin:server.origin,"Content-Type":"application/json"}:{})},...(body?{body:JSON.stringify(body)}:{})});
  assert.equal(r.status,path==="/api/join"?201:200);
  return r.json();
 }
 try{
  assert.match(await (await fetch(server.origin+"/")).text(),/fire-rocket/);
  const a=await op("/api/join",null,{alias:"Shooter"}),b=await op("/api/join",null,{alias:"Observer"});
  time=13000;
  let v=await op("/api/state",a.token);
  assert.equal(v.room.crates.length,10);
  const round=v.room.round.number;
  for(let i=0;i<190;i++){
   const racers=v.room.racers.filter(r=>!r.finished&&!r.dnf&&r.y>=0);
   if(v.room.hasRocket && racers.some(r=>r.minion&&r.z>Math.max(...racers.filter(r=>!r.minion).map(r=>r.z))))break;
   time+=16;v=await op("/api/state",a.token);
  }
  assert.equal((await op("/api/fire-rocket",a.token,{round})).fired,true);
  const A=await op("/api/state",a.token),B=await op("/api/state",b.token);
  const id=A.room.rockets[0].target;
  assert.ok(A.room.racers.find(r=>r.id===id).minion);
  assert.deepEqual(A.room.rockets,B.room.rockets);
  const before=A.room.racers.find(r=>r.id===id).z;
  time+=1800;
  const after=(await op("/api/state",a.token)).room.racers.find(r=>r.id===id).z;
  assert.ok(after<before,"server applied normal Minion respawn");
 }finally{await server.close();}
});
