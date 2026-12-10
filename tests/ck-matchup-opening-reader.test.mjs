import test from 'node:test';
import assert from 'node:assert/strict';
import {makeOpeningReader} from '../ck-matchup/opening-reader.mjs';
const path='/nba/v2/odds/player_props/opening';
const params={game_id:99,player_id:12,prop_type:'points',vendors:['example']};
test('opening reader uses bounded HTTPS calls through the shared gate',async()=>{
 let calls=0, gated=0;
 const query=makeOpeningReader('sample-not-a-key',{gate:fn=>{gated++;return fn()},request:async(u,opt)=>{
   calls++;assert.equal(u.origin,'https://api.balldontlie.io');assert.equal(u.pathname,path);
   assert.equal(u.searchParams.get('vendors[]'),'example');assert.equal(opt.redirect,'error');
   return {ok:true,json:async()=>({data:[]})};
 }});
 await assert.rejects(query('/v1/players',params));
 for(let i=0;i<10;i++)assert.deepEqual(await query(path,params),[]);
 await assert.rejects(query(path,params));assert.equal(calls,10);assert.equal(gated,10);
});
test('checks deadline after gate delay and rejects partial response',async()=>{
 let t=0,calls=0;
 const query=makeOpeningReader('sample',{deadlineMs:1000,now:()=>t,gate:fn=>{t+=1000;return fn()},request:async()=>{calls++;}});
 await assert.rejects(query(path,params));assert.equal(calls,0);
 const partial=makeOpeningReader('sample',{gate:fn=>fn(),request:async()=>({ok:true,json:async()=>({data:[],meta:{next_cursor:7}})})});
 await assert.rejects(partial(path,params));
});
