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
 if(path==='/v1/players/active')return [p];
 if(path==='/v1/stats')return logs;
 throw Error('unexpected');
}}
test('batch coalesces schedule, player and history while deriving exact separate markets',async()=>{
 const calls=[]; const r=await collectVerifiedCards([card,two],reader(calls),now);
 assert.equal(calls.length,3);assert.deepEqual(calls[1].params,{team_ids:[1,2]});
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

test('unaccented saved name matches a unique accented roster name on the exact fixture',async()=>{
 const row={...card,player:'Alperen Sengun'};
 const provider={...p,first_name:'Alperen',last_name:'Şengün'};
 const r=await collectVerifiedCards([row],async(path,args)=>path==='/v1/players/active'?[provider]:reader()(path,args),now);
 assert.equal(r.summary.ready,1);
 assert.deepEqual(applyVerifiedDisplay(row,r.cards.get(row.id),now).exactSplits,{l5:{hit:4,of:5},l10:{hit:8,of:10}});
});
test('normalized spelling never resolves a duplicate name or player from the wrong fixture',async()=>{
 const row={...card,player:'Alperen Sengun'};
 const provider={...p,first_name:'Alperen',last_name:'Şengün'};
 const query=players=>async(path,args)=>path==='/v1/players/active'?players:reader()(path,args);
 for(const players of [[provider,{...provider,id:22,last_name:'Sengun'}],[{...provider,team:{id:42,abbreviation:'HOU'}}]]){
  assert.equal((await collectVerifiedCards([row],query(players),now)).summary.ready,0);
 }
});
test('reports stages for the requested names without serializing props, picks, or grade values',async()=>{
 const row={...card,player:'Donovan Mitchell'};
 const provider={...p,first_name:'Donovan',last_name:'Mitchell'};
 const r=await collectVerifiedCards([row],async(path,args)=>path==='/v1/players/active'?[provider]:reader()(path,args),now);
 assert.deepEqual(r.summary.focus.donovan,{cards:1,parsed:1,fixture:1,roster:1,history:1,l5:1,l10:1,h2h:1,season:1,gradeOnCard:1});
 for(const part of [row.id,row.line,row.matchupGrade]) assert(!JSON.stringify(r.summary).includes(part));
});
test('an independently calculated matchup grade only fills the matching card with a blank grade',async()=>{
 const first={...card,matchupGrade:undefined};
 const r=await collectVerifiedCards([first],reader(),now);
 const e=r.cards.get(first.id);
 e.fields.ownMatchup={method:'court-kingz-similar-role-v1',grade:'B'};
 assert.equal(applyVerifiedDisplay(first,e,now).matchupGrade,'B');
 assert.equal(applyVerifiedDisplay({...first,matchupGrade:'A-'},e,now).matchupGrade,'A-');
 assert.equal(applyVerifiedDisplay({...first,line:'Over 29.5'},e,now).matchupGrade,undefined);
 e.fields.ownMatchup={method:'unknown',grade:'A'};
 assert.equal(applyVerifiedDisplay(first,e,now).matchupGrade,undefined);
});
test('one bounded pilot publishes only after a verified cohort without holding up stats',async()=>{
 const row={...card,id:'barnes-example',player:'Scottie Barnes',matchupGrade:undefined};
 const other={...row,id:'later-line',line:'Over 20.5'};
 const player={...p,first_name:'Scottie',last_name:'Barnes',position:'F'};
 const withRole=r=>({...r,min:'32:00',fga:17,fta:6,turnover:2,ast:6});
 const historical=logs.map(withRole);
 const schedule=logs.map(r=>({...r.game,home_team:{id:2},visitor_team:{id:3},postponed:false}));
 const display=await collectVerifiedCards([row,other],async(path,args)=>{
   if(path==='/v1/games'&&args.team_ids)return schedule;
   if(path==='/v1/players/active')return [player];
   if(path==='/v1/stats'&&args.player_ids)return historical;
   if(path==='/v1/stats'&&args.game_ids)return historical.flatMap(r=>[21,22].map(id=>({...r,player:{id,position:'F'},team:{id:3},pts:25})));
   return reader()(path,args);
 },now,{clock:()=>now});
 assert.equal(display.summary.ready,2);
 await new Promise(setImmediate);
 assert.equal(applyVerifiedDisplay(row,display.cards.get(row.id),now).matchupGrade,'A');
 assert.equal(applyVerifiedDisplay(other,display.cards.get(other.id),now).matchupGrade,undefined);
});
