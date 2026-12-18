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
 const r=await collectVerifiedCards([card],async (path,args)=>path==='/v1/stats'?logs.map(x=>({...x,min:null,pts:0,ast:0})):reader()(path,args),now);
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
test('tracked aliases keep exact fixture and report dates without exposing a market or line',async()=>{
 const row={...card,player:'Michael Porter Jr'};
 const provider={...p,first_name:'Michael',last_name:'Porter Jr.'};
 const examples=logs.map(x=>x.game.id===10?{...x,min:null,pts:0,ast:0}:x);
 const r=await collectVerifiedCards([row],async(path,args)=>path==='/v1/players/active'?[provider]:path==='/v1/stats'?examples:reader()(path,args),now);
 assert.equal(r.summary.focus.porter.roster,1);
 assert.deepEqual(r.summary.gaps.porter['l5:participation-unverified'],{count:1,days:[examples[9].game.date]});
 assert(!JSON.stringify(r.summary.gaps).includes(row.line));
});
test('an official absence can unblock exact last five and ten without counting a missed prop',async()=>{
 const row={...card,player:'Giannis Antetokounmpo'};
 const gPlayer={...p,first_name:'Giannis',last_name:'Antetokounmpo',team:game.home_team};
 const b={id:95,date:'2026-12-07',season:2026,status_state:'final',postseason:false,postponed:false,
   visitor_team:{id:1,abbreviation:'MIA'},home_team:{id:2,abbreviation:'IND'}};
 const out={player:gPlayer,team:{id:1},min:'0:00',pts:0,ast:0,game:{...b,visitor_team_id:1,home_team_id:2}};
 const run=allow=>collectVerifiedCards([row],async(path,args)=>{
   if(path==='/v1/games'&&args.dates.includes(b.date))return allow?[b]:[];
   if(path==='/v1/players/active')return [gPlayer];
   if(path==='/v1/stats')return [...logs,out];
   return reader()(path,args);
 },now);
 const verified=await run(true),missing=await run(false);
 assert.equal(verified.summary.officialAbsences,1);
 assert.equal(verified.cards.get(row.id).fields.exactSplits.l5.hit,4);
 assert.equal(verified.cards.get(row.id).fields.exactSplits.l10.hit,8);
 assert.equal(missing.summary.officialAbsences,0);
 assert.equal(missing.cards.get(row.id)?.fields?.exactSplits,undefined);
});

test('explicit three-point line suffix matches market and does not infer milestone direction',()=>{
 const three={...card,market:'Threes',line:'Over 2.5 three-pointers'};
 assert.equal(parseActiveCard(three,now)?.market,'fg3m');
 assert.equal(parseActiveCard(three,now)?.threshold,2.5);
 assert.equal(parseActiveCard({...three,line:'Over 2.5 assists'},now),null);
 assert.equal(parseActiveCard({...three,line:'3+'},now),null);
 assert.equal(parseActiveCard({...card,line:'Over 19.5 points'},now)?.market,'pts');
});
