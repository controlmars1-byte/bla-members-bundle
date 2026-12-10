import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import {createLolnbaRoute} from "../../../lolnba-route.mjs";

test("anonymous casual and existing member seats use independent capabilities and room state",async()=>{
  let base,stamp=1000,membershipChecks=0;
  const route=createLolnbaRoute({origin:()=>base,now:()=>stamp,autoTick:false,
    verifyMember:async req=>{membershipChecks++;return req.headers.cookie==="qa-verified=fixture"?"fixture-member":null;}});
  const server=http.createServer((req,res)=>{
    const url=new URL(req.url,base);
    if(route.matches(url.pathname))route.handle(req,res,url);
    else res.writeHead(404).end();
  });
  await new Promise(done=>server.listen(0,"127.0.0.1",done));
  base="http://127.0.0.1:"+server.address().port;
  const reply=(target,action,{method,token,cookie,data,origin=base,requestSite}={})=>fetch(base+"/game/"+target+"/api/"+action,{
    method:method|| (data!==undefined?"POST":"GET"),
    headers:{...(token?{Authorization:"Bearer "+token}:{}),...(cookie?{Cookie:cookie}:{}),...(data!==undefined?{Origin:origin,"Content-Type":"application/json"}:{}),...(requestSite?{"Sec-Fetch-Site":requestSite}:{})},
    ...(data!==undefined?{body:JSON.stringify(data)}:{}),
  });
  const unpack=async response=>({status:response.status,cookie:response.headers.get("set-cookie"),body:await response.json()});
  const cookiePair=x=>x.cookie.split(";")[0];
  try{
    assert.equal((await fetch(base+"/game/guest")).status,200);
    assert.match(await fetch(base+"/game/guest").then(r=>r.text()),/data-guest-race/);
    const first=await unpack(await reply("guest","join",{data:{alias:"Fake Champion",population:{fieldSize:100},mode:"ranked"}}));
    assert.equal(first.status,201);
    assert.match(first.cookie,/Path=\/game\/guest\/api\/;.*HttpOnly; Secure; SameSite=Strict/);
    assert.match(first.body.state.room.roster[0].alias,/^Guest \d+$/);
    assert.equal(first.body.state.room.population.fieldSize,30);
    assert.equal(first.body.state.room.population.minions,12);
    assert.doesNotMatch(JSON.stringify(first.body),/Fake Champion|fixture-member|ranking|Coins/);
    const second=await unpack(await reply("guest","join",{data:{}}));
    assert.notEqual(first.cookie,second.cookie);
    assert.notEqual(first.body.token,second.body.token);
    assert.equal(second.body.state.room.id,first.body.state.room.id);
    assert.equal(membershipChecks,0,"guest never calls member verifier");
    const f={cookie:cookiePair(first),token:first.body.token};
    const s={cookie:cookiePair(second),token:second.body.token};
    const reconnect=await unpack(await reply("guest","join",{cookie:f.cookie,data:{}}));
    assert.equal(reconnect.body.token,f.token);
    assert.equal((await reply("guest","state",f)).status,200);
    assert.equal((await reply("guest","state",{cookie:f.cookie,token:s.token})).status,401);
    assert.equal((await reply("guest","state",{token:f.token})).status,401);
    assert.equal((await reply("guest","state",{cookie:f.cookie})).status,401);
    assert.equal((await reply("guest","join",{data:{},origin:"https://different.invalid"})).status,403);
    assert.equal((await reply("guest","state",{...f,requestSite:"cross-site"})).status,403);
    assert.equal((await reply("guest","join",{data:{more:"x".repeat(2050)}})).status,413);
    for(const inaccessible of ["rank","profile","coins","wallet","challenges","vote"])
      assert.equal((await reply("guest",inaccessible,{...f,data:{}})).status,404);
    assert.equal((await reply("online","join",{...f,data:{alias:"GuestAttempt"}})).status,401);
    assert.equal((await reply("online","state",f)).status,401);
    const member=await unpack(await reply("online","join",{cookie:"qa-verified=fixture",data:{alias:"OnlyMember"}}));
    assert.equal(member.status,201);
    assert.deepEqual(member.body.state.room.roster.map(p=>p.alias),["OnlyMember"]);
    assert.equal((await reply("guest","state",{cookie:f.cookie,token:member.body.token})).status,401);
    let statuses=[];
    for(let i=0;i<58;i++)statuses.push((await reply("guest","state",f)).status);
    assert.ok(statuses.includes(429));
    stamp+=61_000;
    assert.equal((await reply("guest","state",f)).status,401,"idle expiry invalidates token and cookie");
    const newSeat=await unpack(await reply("guest","join",{cookie:f.cookie,data:{}}));
    assert.notEqual(newSeat.body.token,f.token);
    assert.notEqual(cookiePair(newSeat),f.cookie);
    route.close();
    stamp+=1000;
    assert.equal((await reply("guest","state",{cookie:cookiePair(newSeat),token:newSeat.body.token})).status,401,"restart clears anonymous seats");
  }finally{
    route.close();
    await new Promise(done=>{server.close(done);server.closeAllConnections();});
  }
});

test("bounded pool keeps guest overflow queued behind one active guest room",async()=>{
  let base;
  const route=createLolnbaRoute({origin:()=>base,autoTick:false,verifyMember:async()=>null});
  const server=http.createServer((req,res)=>route.handle(req,res,new URL(req.url,base)));
  await new Promise(done=>server.listen(0,"127.0.0.1",done));
  base="http://127.0.0.1:"+server.address().port;
  const join=()=>fetch(base+"/game/guest/api/join",{method:"POST",headers:{origin:base,"content-type":"application/json"},body:"{}"});
  try{
    let roomId;
    for(let i=0;i<24;i++){
      const response=await join(), {state}=await response.json();
      assert.equal(response.status,201);
      if(i<18){
        roomId??=state.room.id;
        assert.equal(state.room.id,roomId);
        assert.equal(state.self.queued,false);
      } else {
        assert.equal(state.room,null);
        assert.equal(state.self.queued,true);
      }
    }
    const over=await join();
    assert.equal(over.status,503);
    assert.equal((await over.json()).error,"PILOT_FULL");
  } finally {
    route.close();
    await new Promise(done=>{server.close(done);server.closeAllConnections();});
  }
});
