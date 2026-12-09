
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {COURSE,FINISH_Z,DISTRICT_LENGTH} from "../../site/game/shared/course.js";
import {playtestPickupSites} from "../../site/game/tournament/pilot.js";
import {startPilotServer} from "../../site/game/tournament/serve-pilot.mjs";

const controls=["Collector","Sideline","Sprinter","Disconnect"];
const words=["Aster","Comet","Drift","Echo","Fern","Glint","Jet","Vale"];
const sites=playtestPickupSites(FINISH_Z);
const goals=new Set([193,535,755,1387,2023,2189,2998,3247,3382,3673]);
const detours=[...sites.crates,...sites.items].filter(p=>p.x===-4&&goals.has(p.z));
const spring=COURSE.filter(p=>p.type==="spring-pads");
const cannon=COURSE.filter(p=>p.type==="sneaker-cannon");
const district=z=>Math.min(10,1+Math.floor(z/DISTRICT_LENGTH));

function rng(seed){
  let x=seed;
  return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/2**32;};
}
function profiles(seed){
  const rand=rng(seed), available=[...words];
  const out=controls.map((role,j)=>{
    const [name]=available.splice(Math.floor(rand()*available.length),1);
    return {alias:"TEST BOT "+name,role,lane:j===0?-11.65:-11.6-rand()*.27,
      divePeriod:j===2?24+3*Math.floor(rand()*8):0,
      diveOffset:3*Math.floor(rand()*8),skipped:new Set(),
      receivesInput:0,jumpCommands:0,diveCommands:0,last:null,lastSeenMs:null,steerMin:Infinity,airborne:false};
  });
  return out;
}
function commands(p,profile,tick,i){
  const goal=profile.role==="Collector"?detours.find(s=>!profile.skipped.has(s.z)&&p.z>=s.z-25&&p.z<s.z+2.2):null;
  const aim=goal?.x??profile.lane;
  const old=profile.last;
  const speed=old?(p.x-old.x)*20:0;
  const x=Math.max(-1,Math.min(1,((aim-p.x)*4-speed*.28)/12));
  const pad=spring.find(def=>p.z>=def.z-18&&p.z<def.z+def.gapZ);
  const sneaker=cannon.some(def=>p.z>=def.z-4&&p.z<def.z+def.length+1);
  // No fake speed setting. Strategy differences use only legal movement and Dive.
  const cadence=profile.divePeriod>0&&(tick+profile.diveOffset)%profile.divePeriod===0;
  const onSafeRunout=!COURSE.some(def=>p.z>=def.z-7&&p.z<=def.z+def.length+2);
  return {x,jump:!!(pad&&p.rampGrounded&&p.z>=pad.z-3),
    dive:!pad&&p.rampGrounded&&(sneaker?tick%12===0:onSafeRunout&&cadence),seq:i+1};
}
const itemRoute=kind=>kind==="rocket"?"fire-rocket":"fire-item";
const one=(room,id)=>room.racers.find(r=>r.id===id);

export async function runProxyTrial({optIn=false,seed=20261209}={}){
  if(!optIn)throw new Error("This QA-only runner requires an explicit local opt-in.");
  if(!Number.isSafeInteger(seed)||seed<1||seed>0xffffffff)throw new RangeError("seed must be a non-zero 32 bit integer");
  let ms=0;
  const roster=profiles(seed);
  const host=await startPilotServer({now:()=>ms,autoTick:false,minionsEnabled:true});
  try {
    assert.equal(new URL(host.origin).hostname,"127.0.0.1");
    const clients=[];
    async function request(action,token,body){
      const r=await fetch(host.origin+"/api/"+action,{method:body?"POST":"GET",
        headers:{...(token?{Authorization:"Bearer "+token}:{}),...(body?{Origin:host.origin,"Content-Type":"application/json"}:{})},
        ...(body?{body:JSON.stringify(body)}:{})});
      const data=await r.json();
      assert.equal(r.status,action==="join"?201:200,`${action}: ${data.error??"failed"}`);
      return data;
    }
    for(const p of roster){
      const joined=await request("join",null,{alias:p.alias});
      clients.push({id:joined.state.self.id,token:joined.token});
    }
    const read=i=>request("state",clients[i].token);
    const post=(i,type,msg)=>request(type,clients[i].token,msg);
    const lobby=(await read(0)).room;
    const names=lobby.roster.map(p=>p.alias);
    assert.deepEqual(names,roster.map(p=>p.alias));
    assert.ok(names.every(n=>n.startsWith("TEST BOT ")));
    ms=lobby.lockAt-1;
    for(let j=0;j<4;j++)await read(j);
    ms=lobby.lockAt;
    const started=await read(0);
    const round=started.room.round.number, id=started.room.id;
    assert.equal(started.rules.finishZ,FINISH_Z);
    assert.equal(started.room.racers.filter(r=>r.minion).length,47);
    assert.equal(started.room.racers.filter(r=>!r.minion).length,4);
    assert.ok(started.room.racers.every(r=>r.z===0&&r.armed.length===0));
    assert.equal(started.room.crates.length,10);
    assert.equal(started.room.itemPads.length,56);
    for(const k of ["rocket","laser","turtle"])assert.deepEqual(await post(0,itemRoute(k),{round,kind:k}),{fired:false});
    const seen=new Set(), earned=[], fired=[], effects=new Set();
    let previous, race=started, lastShot=-1000, resume, disconnected, mutedUntil=0;
    // At 3 fixed physics ticks per sample, each proxy makes at most 20 inputs per simulated second.
    for(let i=0;i<3560;i++){
      ms=lobby.lockAt+i*50;
      race=await read(0);const room=race.room;
      assert.equal(room.id,id);
      if(room.phase!=="race")break;
      const players=clients.map(c=>one(room,c.id));
      const [a,b,,d]=players;
      seen.add(district(a.z));
      if(i===510) {
        assert.ok(!b.finished&&!b.dnf&&b.z>50);
        const ack=await post(1,"input",{round,x:0,jump:false,dive:false,seq:i+1});
        mutedUntil=i+30; // pause this client only; other requested routes stay live.
        resume={before:b.z,seq:ack.lastInputSeq,room:id};
      } else if(i===mutedUntil&&mutedUntil>0) {
        const back=await read(1);
        assert.equal(back.self.id,clients[1].id);
        assert.equal(back.room.id,resume.room);
        assert.equal(back.self.lastInputSeq,resume.seq);
        const same=one(back.room,clients[1].id);
        assert.equal(same.dnf,false);
        assert.ok(same.z>resume.before);
        resume.after=same.z;
      }
      if(i===700)disconnected={lastSeen:roster[3].lastSeenMs,at:d.z,sawDNF:false};
      if(disconnected&&!disconnected.sawDNF&&d.dnf){
        disconnected.sawDNF=true;
        disconnected.graceMs=ms-disconnected.lastSeen;
        assert.ok(disconnected.graceMs>=5_000&&disconnected.graceMs<=5_050);
      }
      if(previous) {
        for(const p of previous.crates)if(!room.crates.some(q=>q.id===p.id)){
          roster[0].skipped.add(p.z);earned.push({kind:"rocket",z:p.z,district:district(p.z)});
        }
        const available=new Set(room.itemPads.map(p=>p.kind+":"+p.z));
        for(const p of previous.itemPads)if(!available.has(p.kind+":"+p.z)){
          roster[0].skipped.add(p.z);earned.push({...p,district:district(p.z)});
        }
      }
      previous=room;
      if(room.rockets.length)effects.add("rocket");
      if(room.itemBeams.length)effects.add("laser");
      if(room.turtles.length)effects.add("turtle");
      const kind=room.heldItem??(room.hasRocket?"rocket":null);
      if(kind&&i-lastShot>=9&&!a.dnf&&!a.falling&&!a.finished) {
        lastShot=i;
        if((await post(0,itemRoute(kind),{kind,round})).fired) {
          const shot=await read(0);
          assert.ok(!one(shot.room,clients[0].id).armed.includes(kind));
          if(kind==="rocket")assert.ok(shot.room.rockets.length);
          fired.push({kind,z:Math.round(a.z),tick:room.tick});
        }
      }
      const tasks=[];
      for(const [j,p] of players.entries()) {
        const plan=roster[j];plan.steerMin=Math.min(plan.steerMin,p.x);
        plan.airborne||=p.y>.12;
        if(j===0&&p.falling&&!plan.last?.falling){
          const z=plan.last?.z??p.z;
          for(const goal of detours)if(goal.z>z-48&&goal.z<z+35)plan.skipped.add(goal.z);
        }
        if(!p.dnf&&!p.finished&&!(j===3&&disconnected)&&!(j===1&&i>=510&&i<mutedUntil)) {
          const input=commands(p,plan,room.tick,i);
          if(input.jump)plan.jumpCommands++;
          if(input.dive)plan.diveCommands++;
          tasks.push(post(j,"input",{round,...input}).then(ack=>{
            assert.equal(ack.lastInputSeq,i+1);plan.receivesInput++;plan.lastSeenMs=ms;
          }));
        }
        plan.last=p;
      }
      await Promise.all(tasks);
    }
    assert.ok(["between","complete"].includes(race.room.phase),"the first race round ended");
    const score=race.room.result;
    assert.equal(score.round,round);
    assert.deepEqual(score.dnf,[clients[3].id]);
    assert.equal(score.placements.length,3);
    assert.equal(new Set(score.placements.map(p=>p.tick)).size,3,"distinct pace is observed");
    assert.deepEqual((await read(1)).room.result,score);
    assert.ok(resume.after>resume.before&&disconnected.sawDNF);
    assert.deepEqual([...seen],[1,2,3,4,5,6,7,8,9,10]);
    for(const x of roster)assert.ok(x.receivesInput>0&&x.steerMin<-10&&x.airborne&&x.jumpCommands>0&&x.diveCommands>0);
    for(const kind of ["rocket","turtle","laser"]){
      assert.ok(earned.some(p=>p.kind===kind),`earned ${kind}`);
      assert.ok(fired.some(p=>p.kind===kind),`fired ${kind}`);
      assert.ok(effects.has(kind),`saw ${kind} in same-room state`);
    }
    for(const p of score.placements)assert.equal(one(race.room,p.id).z,FINISH_Z);
    return {
      seed,clientCount:4,minions:47,round,phaseAfterRace:race.room.phase,
      proxyRoles:roster.map(x=>({role:x.role,alias:x.alias,inputs:x.receivesInput,jumpCommands:x.jumpCommands,diveCommands:x.diveCommands,airborneObserved:x.airborne})),
      districts:[...seen],earned,fired,
      finishes:score.placements.map(p=>({alias:roster[clients.findIndex(c=>c.id===p.id)].alias,ticks:p.tick})),
      reconnect:{progressBefore:resume.before,progressAfter:resume.after,sameSeat:true,graceMs:1500},
      dnf:{alias:roster[3].alias,observedGraceMs:disconnected.graceMs},
      usage:"local QA only; no real player accounts, device testing, coins, or deploy"
    };
  }finally{await host.close();}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2);
  const m=args.length===3&&args[0]==="--local-opt-in"&&args[1]==="--seed"&&/^\d{1,10}$/.test(args[2]);
  if(!m) {
    console.error("Usage: node qa/lolnba/proxy-opponent-trial.mjs --local-opt-in --seed <positive-uint32>");
    process.exitCode=2;
  }else{
    const result=await runProxyTrial({optIn:true,seed:Number(args[2])});
    console.log(JSON.stringify(result,null,2));
  }
}
