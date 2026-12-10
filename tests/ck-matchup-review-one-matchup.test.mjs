import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewOneMatchup} from '../ck-matchup/review-one-matchup.mjs';
const t=Date.parse('2026-12-10T20:00:00Z');
const games=Array.from({length:10},(_,i)=>({gameId:i+10,teamId:3,opponentId:2,status:'final',tipAt:t-i*86400000}));
const pos=['PG','SG','SF','PF','C'];
const projections=games.map(g=>({game_id:g.gameId,team_id:3,status:'confirmed',updated_at:new Date(g.tipAt-60000).toISOString(),lineup:pos.map((position,i)=>({position,player:{id:g.gameId*10+i}}))}));
const starters=games.flatMap(g=>pos.map((position,i)=>({game_id:g.gameId,starter:true,position,player:{id:g.gameId*10+i},team:{id:3}})));
const args={opponentId:2,position:'PG',side:'over',market:'pts',vendor:'test',games,confirmedProjections:projections,actualStarters:starters,selectComparable:s=>({...s,minutes:31,actual:17})};
test('reads each comparable own line without candidate threshold or any write',async()=>{
 const calls=[];
 const r=await reviewOneMatchup({...args,read:(p,q)=>{
   calls.push(q);assert.equal(p,'/nba/v2/odds/player_props/opening');
   assert.equal(q.player_id,q.game_id*10);
   const g=games.find(x=>x.gameId===q.game_id);
   return [{...q,vendor:'test',market:{type:'over_under'},line_value:q.game_id===14?'18.5':'14.5',opened_at:new Date(g.tipAt-120000).toISOString()}];
 }});
 assert.equal(calls.length,10);assert.equal(r.grade,'A');assert.equal(r.l5.close,1);assert.equal(r.estimated,false);
});
test('stops before provider requests when there is no verified slot or role',async()=>{
 let calls=0;
 const read=()=>{calls++;return [];};
 assert.equal((await reviewOneMatchup({...args,read,confirmedProjections:[]})).reason,'unverified-lineup-slot');
 assert.equal((await reviewOneMatchup({...args,read,selectComparable:()=>undefined})).reason,'unverified-comparison-role');
 assert.equal(calls,0);
});

test('reports estimate when a comparison uses the median of verified variants',async()=>{
 const r=await reviewOneMatchup({...args,read:(p,q)=>{
   const g=games.find(x=>x.gameId===q.game_id);
   const line={...q,vendor:'test',market:{type:'over_under'},line_value:'14.5',opened_at:new Date(g.tipAt-120000).toISOString()};
   return q.game_id===10?[line,{...line,line_value:'16.5'}]:[line];
 }});
 assert.equal(r.estimated,true);assert.equal(r.estimatedComparisons,1);
});
