import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { makeRacePlayback, racerPoseMode } from "../shared/race-playback.js";

const STEP = 1000 / 60;
const frame = (tick, {round=1, id="a", phase="race", held=[], z=tick/2}={}) => ({
  self:{id:"me"},
  avatars:[{id:"bloop",colour:"#ffbf20"}],
  room:{id,phase,tick,round:{number:round},
    roster:[{id:"me",avatar:"bloop"}], racers:[{id:"me",z,armed:held}], rockets:[]},
});
test("one outstanding state poll retains a bounded start-relative cadence",()=>{
  const client=readFileSync(new URL("../tournament/pilot-client.js",import.meta.url),"utf8");
  const [anchor]=client.match(/^const remainingPollDelay = .*;$/gm)??[];
  assert.ok(anchor);
  const remainingPollDelay=runInNewContext(`${anchor}
remainingPollDelay`);
  assert.equal(remainingPollDelay(0),75);
  assert.equal(remainingPollDelay(30),45);
  assert.equal(remainingPollDelay(60),16);
  assert.equal(remainingPollDelay(150),16);
  assert.equal(remainingPollDelay(NaN),75);
  assert.equal(remainingPollDelay(-1),75);
});
test("known jitter stays on a monotonic, bounded server timeline and avoids the old 75ms hold",()=>{
  const arrivals=[0,132,242,380,520,619,795,926,1034,1190,1324,1416,1562,1710,1820,1940,2080,2220];
  const playback=makeRacePlayback(STEP);
  let i=0, newest=0, current=-1, oldCurrent=-1, stale=0, oldStale=0, real=0;
  for(let now=0;now<=2200;now+=STEP){
    while(i<arrivals.length && arrivals[i]<=now) {
      newest=Math.round(arrivals[i]/STEP);
      playback.push(frame(newest),arrivals[i++]);
    }
    const [previousArrival,lastArrival]=[arrivals[Math.max(0,i-2)],arrivals[i-1]];
    const lastTick=Math.round(lastArrival/STEP), prevTick=Math.round(previousArrival/STEP);
    const old=prevTick+(lastTick-prevTick)*Math.min(1,Math.max(0,now-lastArrival)/75);
    const sample=playback.sample(now);
    assert.ok(sample.k>=0&&sample.k<=1);
    assert.ok(sample.ms>=current-1e-6);
    assert.ok(sample.ms<=newest*STEP+1e-6,'never invent future movement');
    if(now>=350){
      stale+=Number(Math.abs(sample.ms-current)<1e-6);
      oldStale+=Number(Math.abs(old-oldCurrent)<1e-6);
      real++;
    }
    current=sample.ms; oldCurrent=old;
  }
  assert.ok(oldStale/real > .28, oldStale/real);
  assert.ok(stale/real < .12, stale/real);
});
test("long network gaps stop at last authoritative state; reconnect and new room/round reset safely",()=>{
  const p=makeRacePlayback(STEP);
  p.push(frame(0),0);p.push(frame(7),132);
  const held=p.sample(550);
  assert.equal(held.ms,7*STEP);
  assert.equal(p.sample(800).ms,held.ms);
  p.push(frame(70),1000);
  assert.ok(p.sample(1030).ms>=held.ms);
  p.push(frame(0,{id:"b",round:2}),1050);
  assert.equal(p.sample(1060).current.view.room.id,"b");
  assert.equal(p.sample(1060).ms,0);
  assert.equal(p.sample(1060).prior,null);
  p.push(frame(0,{phase:"complete"}),1100);
  assert.equal(p.sample(1100),null);
});
test("stale ticks cannot rewind, same-tick metadata updates, and reduced motion selects the raw latest pose",()=>{
  const p=makeRacePlayback(STEP);
  assert.equal(p.push(frame(5),100),true);
  assert.equal(p.push(frame(9),191),true);
  assert.equal(p.push(frame(8),225),false);
  const next=frame(9,{held:["rocket"]});
  assert.equal(p.push(next,228),true);
  const sample=p.sample(233,true);
  assert.equal(sample.prior,null);
  assert.equal(sample.current.view,next);
  assert.equal(sample.current.receivedAt,191);
  assert.deepEqual(sample.current.racers.get("me").armed,["rocket"]);
  assert.equal(sample.current.colours.get("bloop"),"#ffbf20");
  assert.equal(sample.current.avatarIds.get("me"),"bloop");
});

test("legal large forward gaps interpolate; falling animates, but authoritative respawns and knockback cut at the exact tick",()=>{
  const prior={z:120,y:0,falling:false};
  assert.equal(racerPoseMode(prior,{z:142,y:0,falling:false},0),"blend","late ordinary snapshot");
  assert.equal(racerPoseMode(prior,{z:174,y:16,falling:false},.4),"blend","legal spring acceleration");
  const drop={z:123,y:-2,falling:true};
  assert.equal(racerPoseMode(prior,drop,.7),"blend","fall starts smoothly rather than a premature teleport");
  assert.equal(racerPoseMode(drop,{z:123,y:-6,falling:true},.4),"blend","fall continues to animate");
  assert.equal(racerPoseMode(drop,{z:0,y:2,falling:false},.99),"prior","BENCHED reset must not fly backward");
  assert.equal(racerPoseMode(drop,{z:0,y:2,falling:false},1),"current");
  assert.equal(racerPoseMode(prior,{z:115.5,y:0,falling:false},.7),"prior","ordinary knockback remains authoritative");
  assert.equal(racerPoseMode(undefined,prior,0),"current");
});

test("110ms jitter plus delayed and dropped snapshots bounds forward movement, long holds and recovery age",()=>{
  const speed=30.95, jitter=[-28,23,0,41,-16,8], packets=[];
  let sent=0;
  for(let i=0;i<120;i++){
    const delay=110+jitter[i%jitter.length];
    const outage=i%15===7||i%24===13?291+(i*13)%94:0;
    if(!outage||i%4===0)packets.push({at:sent+delay+outage,tick:Math.floor(sent/STEP)});
    sent+=Math.max(75,delay+outage+16);
  }
  const playback=makeRacePlayback(STEP);
  let i=0, last=null, newest=0, hold=0, maxHold=0, maxJump=0;
  const ages=[];
  for(let now=100; now<packets.at(-1).at; now+=STEP){
    while(packets[i]?.at<=now){
      const {tick,at}=packets[i++];
      newest=tick*STEP;
      playback.push(frame(tick,{z:newest*speed/1000}),at);
    }
    const sample=playback.sample(now);
    if(!sample)continue;
    assert.ok(sample.ms<=newest+1e-6,"camera cannot paint beyond authoritative data");
    const delta=last===null?0:(sample.ms-last)*speed/1000;
    assert.ok(delta>=-1e-8,"playback never rewinds for late replies");
    if(now>1500){
      maxJump=Math.max(maxJump,delta);
      hold=delta<.01?hold+STEP:0;
      maxHold=Math.max(maxHold,hold);
      ages.push(now-sample.ms);
    }
    last=sample.ms;
  }
  assert.ok(maxJump<.59,maxJump);
  assert.ok(maxHold<135,maxHold);
  ages.sort((a,b)=>a-b);
  assert.ok(ages[Math.floor(ages.length*.5)]<625,"bounded recovery age for this trace");
});

test("a burst of backlogged ticks cannot evict the active lower bound and jump the playhead",()=>{
  const p=makeRacePlayback(STEP);
  p.push(frame(0),0);
  p.push(frame(6),110);
  const first=p.sample(150);
  for(let tick=12;tick<=72;tick+=6)p.push(frame(tick),150+tick);
  const next=p.sample(220);
  // BL-26: the playhead may follow real elapsed time (70ms here, at most the
  // 1.12 tracking rate) but never leaps into the queued backlog.
  assert.ok(next.ms-first.ms<=(220-150)*1.12+1e-6,next.ms-first.ms);
  assert.ok(next.ms<12*STEP,next.ms);
});

test("BL-26: low phone frame rates keep playback on real time instead of drifting seconds behind",()=>{
  const speed=30.95;
  for(const fps of [60,30,20,15,12,8]){
    const p=makeRacePlayback(STEP);
    const frameMs=1000/fps;
    let sent=0, i=0; const packets=[];
    while(sent<30000){ sent+=145+((i*37)%70)-35; packets.push({at:sent+110,tick:Math.round(sent/STEP)}); i++; }
    let j=0, last=null, maxStep=0; const lags=[];
    for(let now=200;now<30000;now+=frameMs){
      while(packets[j]?.at<=now){ const {tick,at}=packets[j++]; p.push(frame(tick,{z:tick*STEP*speed/1000}),at); }
      const s=p.sample(now); if(!s) continue;
      if(now>3000){ lags.push(now-s.ms); if(last!==null) maxStep=Math.max(maxStep,s.ms-last); }
      last=s.ms;
    }
    const early=lags.slice(0,20).reduce((a,b)=>a+b,0)/20, late=lags.slice(-20).reduce((a,b)=>a+b,0)/20;
    assert.ok(late-early<60,fps+"fps drifted "+(late-early).toFixed(0)+"ms");
    assert.ok(Math.max(...lags)<700,fps+"fps max lag "+Math.max(...lags).toFixed(0));
    assert.ok(maxStep<=frameMs*1.12+1e-6,fps+"fps step "+maxStep);
  }
});
