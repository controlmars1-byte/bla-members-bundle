import test from 'node:test';
import assert from 'node:assert/strict';
import {createBdlRateGate,createBdlCountsQuery} from '../bdl-card-counts.mjs';
test('one gate spaces requests shared among callers',async()=>{
 let ms=0;const starts=[];
 const gate=createBdlRateGate({now:()=>ms,wait:async x=>{ms+=x;}});
 const f=()=>{starts.push(ms);return {status:200};};
 await Promise.all([gate(f),gate(f),gate(f)]);
 assert.deepEqual(starts,[20000,35500,51000]);
});
test('backs off a provider throttle before retry and never loops infinitely',async()=>{
 let now=0,n=0;const gate=createBdlRateGate({now:()=>now,wait:async x=>{now+=x;},startDelayMs:0});
 const r=await gate(async()=>{n++;return {status:n<3?429:200,headers:{get:()=>null}};});
 assert.equal(r.status,200);assert.equal(n,3);assert.equal(now,122000);
});
test('does not retry too long or copy credentials outside the provider',async()=>{
 let n=0;const gate=createBdlRateGate({now:()=>0,wait:async()=>assert.fail('no wait'),startDelayMs:0});
 const request=async(u,p)=>{n++;assert.equal(u.origin,'https://api.balldontlie.io');assert.equal(p.redirect,'error');return {ok:false,status:429,headers:{get:()=> '180'}};};
 const query=createBdlCountsQuery('fake-key',request,gate);
 await assert.rejects(query('/v1/players/active',{team_ids:[1]}),/feed query unavailable/);
 assert.equal(n,1);
});
