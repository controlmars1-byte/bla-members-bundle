import test from 'node:test';import assert from 'node:assert/strict';
import {applyItemImpact,impactPose,HIT_TICKS} from '../site/game/shared/item-impact.js';
import {makePlayerState,stepPlayer} from '../site/game/shared/sim.js';
import {makeLeaderPickupRound} from '../site/game/tournament/leader-pickup.js';
import {playHitSound} from '../site/game/graphics/hit-sound.js';
const seat=(id,z)=>({id,sim:{...makePlayerState('bloop'),x:0,z,vz:8}});
test('server hit keeps course position; no renewal or double credit until expiry',()=>{
 const r=seat('a',3), before={...r.sim};assert.ok(applyItemImpact(r,13));assert.deepEqual(r.sim,before);assert.equal(r.impactUntil,133);assert.ok(!applyItemImpact(r,132));assert.ok(applyItemImpact(r,133));r.dnf=true;assert.ok(!applyItemImpact(r,400));
});
test('shared simulation covers one quarter of distance for hit racers; same input gives full speed afterwards',()=>{
 const p=seat('a',3).sim,q={...p}; const start=p.z, controls={x:0,forward:1,jump:false,dive:false};stepPlayer(p,controls,0,false);stepPlayer(q,controls,0,true);
 assert.ok(Math.abs((p.z-start)-4*(q.z-start))<1e-8);assert.ok(p.z>start);const restored={...q};stepPlayer(q,controls,2);stepPlayer(restored,controls,2,false);assert.deepEqual(q,restored);
});
test('one flip without extra loops during immunity',()=>{const T=200;assert.equal(HIT_TICKS,120);assert.equal(impactPose(T,101).angle,-Math.PI);assert.deepEqual(impactPose(T,122),{angle:0,lift:0});assert.deepEqual(impactPose(T,199),{angle:0,lift:0});});
test('limited rocket climbs, passes field and drops only on front racer, once',()=>{const h=seat('a',3),m=seat('b',5),l=seat('c',8),players=[h,m,l],hits=[];h.sim.y=2;l.sim.y=7;const r=makeLeaderPickupRound({bench:x=>hits.push(x.id)});assert.equal(r.remaining(),10);assert.ok(r.collect(h,1));assert.equal(r.fire(h,players,0).target,'c');let path=[0,8,25,45,50].map(t=>r.visible(players,t)[0]);assert.equal(path[0].y,3);assert.equal(path[4].y,8);assert.ok(path[2].y>=17);assert.ok(path[1].y>path[0].y);assert.equal(path[1].z,h.sim.z);assert.ok(path[2].z>m.sim.z);assert.equal(path[3].z,l.sim.z);assert.ok(path[4].y<path[3].y);r.resolve(players,49);assert.deepEqual(hits,[]);r.resolve(players,50);r.resolve(players,51);assert.deepEqual(hits,['c']);});
test('synth cue is silent when muted and stops and disconnects all three voices before 0.9 s',()=>{const stopped=[],nodes=[];const param={setValueAtTime(){},exponentialRampToValueAtTime(){}};const base=()=>({connect(){},disconnect(){this.done=true}});const ctx={state:'running',currentTime:5,createOscillator(){const o={...base(),frequency:param,start(){},stop(t){stopped.push(t);this.onended();}};nodes.push(o);return o;},createGain(){const g={...base(),gain:param};nodes.push(g);return g;}};playHitSound(ctx,{},0);assert.equal(nodes.length,0);playHitSound(ctx,{},.1);assert.equal(stopped.length,3);assert.ok(Math.max(...stopped)-5<.9);assert.ok(nodes.every(n=>n.done));});
import {makeHeat,track} from '../lolnba-heat.mjs';
test('actual server turtle hit reaches both packets without a bench or second award',()=>{
 const h=makeHeat([{uid:'one',seat:1,avatar:'bloop'},{uid:'two',seat:2,avatar:'bloop'}],0,42,{turtleRoll:()=>0});
 assert.equal(track.items.filter(x=>x.kind==='turtle').length,50);
 const [shooter,target]=h.racers, pad=track.items.find(p=>p.kind==='turtle');
 Object.assign(shooter.sim,{x:pad.x,z:pad.z-.02,vz:13});Object.assign(target.sim,{x:pad.x,z:pad.z+4,vz:13});
 h.advance(17);assert.equal(h.self(shooter).held,'turtle');assert.ok(h.control('one',{seq:1,t:'fire'}));for(let n=3;!h.self(target).impactUntil&&n<20;n++)h.advance(n*17);
 assert.equal(h.self(target).impactUntil,h.tick+120);assert.equal(h.frame().pos.find(r=>r[0]===2)[5],h.self(target).impactUntil);assert.equal(shooter.hits,1);assert.equal(target.sim.falling,false);assert.ok(target.sim.z>=pad.z);assert.ok(!h.control('one',{seq:1,t:'fire'}));assert.equal(shooter.hits,1);
});

test('a hit in mid-air slows the jump down but never drops a racer short, at any moment of the jump',()=>{
 const c={x:0,forward:1,jump:true,dive:false},go={...c,jump:false};
 const land=(hitAt)=>{const p={...makePlayerState('bloop'),x:0,z:3,vz:13,grounded:true};let n=0,t=0;stepPlayer(p,c,0);while(!p.grounded&&t<900){t++;const impact=hitAt!==null&&t>=hitAt&&t<hitAt+HIT_TICKS;stepPlayer(p,go,t/60,impact);n++;}return {z:p.z,falls:p.falls,falling:p.falling,n};};
 const free=land(null);assert.equal(free.falls,0);
 for(let k=1;k<free.n;k+=3){const hit=land(k);assert.equal(hit.falls,0);assert.equal(hit.falling,false);assert.ok(Math.abs(hit.z-free.z)<.6,`hit at ${k}: ${hit.z} vs ${free.z}`);assert.ok(hit.n>free.n);}
});
