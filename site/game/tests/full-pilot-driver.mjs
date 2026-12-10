
import assert from "node:assert/strict";
import { COURSE, DISTRICT_LENGTH, FINISH_Z } from "../shared/course.js";
import { playtestPickupSites } from "../tournament/pilot.js";

const layouts=playtestPickupSites(FINISH_Z);
const goals=new Set([193,535,755,1387,2023,2189,2998,3247,3382,3673]);
const sideSites=[...layouts.crates,...layouts.items].filter(s=>s.x===-4&&goals.has(s.z));
const bridges=COURSE.filter(o=>o.type==="spring-pads");
const cannons=COURSE.filter(o=>o.type==="sneaker-cannon");
const fireAction=kind=>kind==="rocket"?"fire-rocket":"fire-item";
function steering(r,old,tick,seek,sideline) {
  const goal=seek.find(s=>r.z>=s.z-25&&r.z<s.z+2.2);
  const velocity=old?(r.x-old.x)*20:0;
  const target=goal?.x??sideline;
  const x=Math.max(-1,Math.min(1,((target-r.x)*4-velocity*.28)/12));
  const bridge=bridges.find(o=>r.z>=o.z-18&&r.z<o.z+o.gapZ);
  const inCannons=cannons.some(o=>r.z>=o.z-4&&r.z<o.z+o.length+1);
  return {x,jump:!!(bridge&&r.rampGrounded&&r.z>=bridge.z-3),
    dive:inCannons&&!bridge&&r.rampGrounded&&tick%12===0};
}
const first=(room,id)=>room.racers.find(r=>r.id===id);
const district=z=>Math.min(10,1+Math.floor(z/DISTRICT_LENGTH));
const padKey=p=>p.kind+":"+p.z;

// Uses normal clients, normal 60Hz physics, normal course and normal spawn.
// The harness sets only clock; drive commands could be sent by real players.
export async function runFullPilotRace({ids,lockAt,setClock,read,apply,milestone=async()=>{},
  requestShot=async(kind,round)=>apply(0,fireAction(kind),{kind,round}), readOtherOnMilestones=true,
  expectedMinions=49, expectedAIRacers=0}) {
  setClock(lockAt-10);
  await read(0);await read(1);
  setClock(lockAt);
  const entry=await read(0);
  assert.equal(entry.rules.finishZ,3840);
  assert.equal(entry.room.phase,"race");
  const round=entry.room.round.number;
  const checkEmpty=r=>{
    assert.deepEqual(r.armed,[]);
    assert.equal(r.z,0);
  };
  ids.forEach(id=>checkEmpty(first(entry.room,id)));
  assert.equal(entry.room.crates.length,10);
  assert.equal(entry.room.itemPads.length,56);
  assert.equal(entry.room.racers.filter(r=>r.minion).length,expectedMinions);
  assert.equal(entry.room.racers.filter(r=>r.aiRacer).length,expectedAIRacers);
  assert.equal(entry.room.racers.length,ids.length+expectedMinions+expectedAIRacers);
  for(const kind of ["rocket","laser","turtle"]){
    assert.deepEqual(await apply(0,fireAction(kind),{round,kind}),{fired:false},"no shot before earning it");
  }
  let prev, view=entry, lastFire=-999;
  const last=[null,null], skipped=new Set(), collected=[], fired=[], visited=[], falls=[0,0], projectileKinds=new Set();
  const rocketTargets=[];
  for(let i=0;i<3500;i++){
    setClock(lockAt+i*50);
    view=await read(0);
    const room=view.room;
    if(room.phase!=="race")break;
    const [a,b]=ids.map(id=>first(room,id));
    const zDistrict=district(a.z);
    if(!visited.includes(zDistrict)){
      const stamp={district:zDistrict,z:a.z,tick:room.tick};
      visited.push(zDistrict);
      if(readOtherOnMilestones){
        const mirror=await read(1);
        assert.equal(mirror.room.id,room.id);
        assert.deepEqual(mirror.room.crates,room.crates);
        assert.equal(mirror.room.tick,room.tick);
      }
      await milestone(stamp);
    }
    if(prev) {
      for(const c of prev.crates)if(!room.crates.some(v=>v.id===c.id)){
        skipped.add(c.z);collected.push({kind:"rocket",z:c.z,district:district(c.z)});
      }
      const now=new Set(room.itemPads.map(padKey));
      for(const p of prev.itemPads)if(!now.has(padKey(p))){
        skipped.add(p.z);collected.push({kind:p.kind,z:p.z,district:district(p.z)});
      }
    }
    prev=room;
    if(room.rockets.length)projectileKinds.add("rocket");
    if(room.itemBeams.length)projectileKinds.add("laser");
    if(room.turtles.length)projectileKinds.add("turtle");
    if(room.heldItem||room.hasRocket){
      const kind=room.heldItem??"rocket";
      if(i-lastFire>=9&&!a.finished&&!a.dnf&&!a.falling){
        lastFire=i;
        const shot=await requestShot(kind,round);
        if(shot.fired){
          fired.push({kind,z:Math.floor(a.z),tick:room.tick});
          const carried=await read(0);
          assert.equal(first(carried.room,ids[0]).armed.includes(kind),false,"consumed charge clears armed icon");
          if(kind==="rocket"){
            const projectile=carried.room.rockets[0];
            assert.ok(projectile,"authoritative trajectory begins at fire")
            const target=first(carried.room,projectile.target);
            rocketTargets.push({minion:!!target.minion,leader:target.z});
          }
        }
      }
    }
    for(const [j,p] of [a,b].entries()){
      if(p.falling&&!last[j]?.falling){
        falls[j]++;
        if(j===0){
          const from=last[j]?.z??p.z;
          // After a detour falls, continue on the baseline path on next attempt.
          for(const s of sideSites)if(s.z>from-48&&s.z<from+35)skipped.add(s.z);
        }
      }
      if(!p.finished&&!p.dnf)await apply(j,"input",{
        round,seq:i+1,...steering(p,last[j],room.tick,j===0?sideSites.filter(s=>!skipped.has(s.z)):[],j===0?-11.65:-11.8)
      });
      last[j]=p;
    }
  }
  assert.equal(view.room.phase,"complete","normal room reaches a final verified result");
  assert.deepEqual(visited,[1,2,3,4,5,6,7,8,9,10]);
  const results=view.room.result;
  assert.deepEqual(results.dnf,[]);
  assert.deepEqual(results.placements.map(x=>x.id),[ids[1],ids[0]]);
  assert.equal(new Set(results.placements.map(x=>x.id)).size,2);
  for(const id of ids)verifyFinish(first(view.room,id));
  assert.deepEqual((await read(1)).room.result,results);
  assert.ok(collected.some(p=>p.district<=2)&&collected.some(p=>p.district>=5&&p.district<=7)&&collected.some(p=>p.district>=9));
  for(const k of ["laser","turtle","rocket"]){
    assert.ok(collected.some(v=>v.kind===k),`earned ${k} during normal movement`);
    assert.ok(fired.some(v=>v.kind===k),`fired ${k} during normal movement`);
    assert.ok(projectileKinds.has(k),`observed server effect for ${k}`);
  }
  return {collected,fired,falls,rocketTargets,finishTicks:results.placements.map(x=>x.tick)};
}
function verifyFinish(p){assert.equal(p.z,FINISH_Z);assert.equal(p.finished,true);assert.deepEqual(p.armed,[]);}
