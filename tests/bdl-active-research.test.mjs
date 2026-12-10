import test from 'node:test';
import assert from 'node:assert/strict';
import {applyVerifiedDisplay,collectVerifiedCards,parseActiveCard} from '../bdl-active-research.mjs';
const t=Date.parse('2026-12-11T00:00:00Z'), now=t-3600000;
const p={id:11,first_name:'Example',last_name:'Player',team:{id:1,abbreviation:'WAS'}};
const game={id:90,date:'2026-12-10',datetime:new Date(t).toISOString(),season:2026,
 status_state:'scheduled',home_team:p.team,visitor_team:{id:2,abbreviation:'IND'}};
const card={id:'example-pts',player:'Example Player',game:'IND @ WAS',market:'Points',line:'Over 19.5',
 tipAEDT:'2026-12-11T11:00:00+11:00',matchupGrade:'A-',odds:1.6};
const two={...card,id:'example-assist',line:'Over 4.5',market:'Assists'};
const logs=Array.from({length:10},(_,i)=>({team:p.team,player:{id:p.id},min:'28:00',pts:i===0||i===5?10:21,ast:i%2?5:4,
 game:{id:i+1,date:'2026-11-'+String(i+12).padStart(2,'0'),season:2026,status_state:'final',postseason:false,home_team_id:1,visitor_team_id:i<2?2:3}}));
function reader(calls=[]){return async(path,params)=>{
 calls.push({path,params});
 if(path==='/v1/games')return [game];
 if(path==='/v1/players')return [p];
 if(path==='/v1/stats')return logs;
 throw Error('unexpected');
}}
test('batch coalesces schedule, player and history while deriving exact separate markets',async()=>{
 const calls=[]; const r=await collectVerifiedCards([card,two],reader(calls),now);
 assert.equal(calls.length,3);assert.deepEqual(calls[1].params,{first_name:'Example',last_name:'Player'});
 assert.equal(r.summary.ready,2);
 const actual=applyVerifiedDisplay(card,r.cards.get(card.id),now);
 assert.deepEqual(actual.exactSplits,{l5:{hit:4,of:5},l10:{hit:8,of:10}});
 assert.deepEqual([actual.seasonPct,actual.h2h,actual.h2hSample,actual.matchupGrade,actual.odds],[80,50,2,'A-',1.6]);
 assert.equal(applyVerifiedDisplay(two,r.cards.get(two.id),now).exactSplits.l10.hit,5);
});
test('never changes another exact line, live/expired cards or existing conflicting exact counts',async()=>{
 const r=await collectVerifiedCards([card],reader(),now);const e=r.cards.get(card.id);
 for(const k of ['id','player','game','market','line','tipAEDT']){
  const row={...card,[k]:'different'};assert.equal(applyVerifiedDisplay(row,e,now),row);
 }
 assert.equal(applyVerifiedDisplay(card,e,t),card);
 const prior={...card,exactSplits:{l5:{hit:5,of:5}}};assert.equal(applyVerifiedDisplay(prior,e,now).exactSplits.l5.hit,5);
});
test('no duplicate, unmatched or unauthorised data becomes a live display change',async()=>{
 const dup=await collectVerifiedCards([card,card],async()=>assert.fail('should not fetch'),now); assert.equal(dup.cards.size,0);
 const n=await collectVerifiedCards([card],async()=>[],now);assert.equal(n.cards.size,0);
 const odd={...card,market:'Unknown',line:'15+'};assert.equal(parseActiveCard(odd,now),null);
});
test('snapshot needs complete windows and a real denominator, never fills missing with zeros',async()=>{
 const r=await collectVerifiedCards([card],async (path,args)=>path==='/v1/stats'?logs.map(x=>({...x,min:null})):reader()(path,args),now);
 assert.equal(r.cards.size,0);
});
