import test from 'node:test';
import assert from 'node:assert/strict';
import {derivePropEvidence as derive,propSummaryForCard as summary} from "../bdl-prop-stats.mjs";
const b={playerId:1,teamId:2,opponentId:3,gameId:999,date:'2026-12-10',tip:Date.parse('2026-12-11T00:00:00Z'),season:2026,side:'over',threshold:5,market:'Alt Rebounds'};
const cov={rowsComplete:true,seasonComplete:true,h2hComplete:true,h2hFrom:'2025-10-01'};
const log=(n,p={})=>({player:{id:1},team:{id:2},min:'20:01',pts:10,reb:n,ast:4,fg3m:2,fgm:4,
  game:{id:n,date:'2026-11-'+String(n).padStart(2,'0'),season:2026,status_state:'final',postseason:false,postponed:false,
    home_team_id:2,visitor_team_id:n%2===0?3:4,ist_stage:null},...p});
const rows=Array.from({length:12},(_,i)=>log(i+1));
const run=(binding=b,data=rows,opts=cov)=>derive(binding,data,opts);
test('exact counts and explicit rate samples; pushes excluded',()=>{
 const e=run();assert.deepEqual(e.last5,{hit:5,of:5,sample:5,pushes:0,pct:100});
 assert.deepEqual(e.last10,{hit:7,of:9,sample:10,pushes:1,pct:77.8});
 assert.deepEqual(e.season,{hit:7,of:11,sample:12,pushes:1,pct:63.6});
 assert.deepEqual(e.headToHead,{hit:4,of:6,sample:6,pushes:0,pct:66.7});
 assert.deepEqual(summary(e),{exactSplits:{l5:{hit:5,of:5},l10:{hit:7,of:9}},seasonPct:63.6,seasonSample:11,h2h:66.7,h2hSample:6,statSamples:{
  l5:{games:5,decisions:5,pushes:0},l10:{games:10,decisions:9,pushes:1},season:{games:12,decisions:11,pushes:1},h2h:{games:6,decisions:6,pushes:0}}});
});
test('supported aliases and combined markets; under side',()=>{
 for(const [market,threshold,hit] of [['assists',3.5,5],['3PM',1.5,5],['alt-threes made',2.5,0],['field goals made',3.5,5],
  ['PRA',21.5,5],['points + assists',13.5,5],['alt PR',19.5,3],['PA',14.5,0],['ALT-PAR',26.5,0]])
  assert.equal(run({...b,market,threshold}).last5.hit,hit,market);
 assert.equal(run({...b,market:'threes made',threshold:2.5,side:'under'}).last5.hit,5);assert.equal(run({...b,market:'steals'}),null);
});
test('missing field not a zero or a backfill; actual zero rate shows',()=>{
 const e=run(b,rows.map(r=>r.game.id===5?{...r,reb:null}:r));assert.ok(e.last5);assert.equal(e.last10,null);assert.equal(e.season,null);assert.ok(e.headToHead);
 assert.equal(run({...b,market:'PRA'},rows.map(r=>r.game.id===12?{...r,ast:undefined}:r)).last5,null);
 assert.equal(summary(run({...b,threshold:12.5})).seasonPct,0);
});
test('all pushes have metadata but no rate or decision count',()=>{
 const e=run({...b,market:'assists',threshold:4});
 assert.deepEqual(e.last10,{hit:0,of:0,sample:10,pushes:10,pct:null});assert.equal(summary(e).seasonPct,undefined);assert.equal(summary(e).exactSplits,undefined);
});
test('no incomplete history or season/H2H coverage assumption',()=>{
 assert.equal(run(b,rows,{}),null);
 const e=run(b,rows.slice(0,6),{rowsComplete:true});assert.ok(e.last5);assert.equal(e.last10,null);assert.equal(e.season,null);assert.equal(e.headToHead,null);
});
test('H2H requires opposing team, honours history floor, allows prior seasons',()=>{
 const former=log(20,{team:{id:3},game:{...log(20).game,date:'2025-11-20',season:2025}});
 const valid=log(22,{game:{...log(22).game,date:'2025-11-22',season:2025}});
 const e=run(b,[...rows,former,valid]);assert.equal(e.headToHead.sample,7);assert.equal(e.season.sample,12);
 assert.equal(run(b,[...rows,former,valid],{...cov,h2hFrom:'2026-01-01'}).headToHead.sample,6);
});
test('prior final games, no Cup final, zero-minute ambiguity or duplicate game',()=>{
 const cup=log(24,{game:{...log(24).game,ist_stage:'Championship'}});
 const grp=log(26,{game:{...log(26).game,ist_stage:'East Group A'}});
 const future=log(27,{game:{...log(27).game,date:b.date}});assert.equal(run(b,[...rows,cup,grp,future]).season.sample,13);
 assert.equal(run(b,[...rows,rows[0]]),null);
 assert.equal(run(b,rows.map(r=>r.game.id===12?{...r,min:'0:00'}:r)).last5,null);
 assert.equal(run(b,rows.map(r=>r.game.id===12?{...r,game:{...r.game,status_state:'in_progress'}}:r)),null);
});
test('actual play may resolve missing or whole-zero minutes, but zero stats tell us nothing',()=>{
 assert.deepEqual(run(b,rows.map(r=>({...r,min:null}))).last5,{hit:5,of:5,sample:5,pushes:0,pct:100});
 assert.equal(run(b,rows.map(r=>({...r,min:'0'}))).last10.hit,7);
 assert.equal(run(b,rows.map(r=>r.game.id===12?{...r,min:null,pts:0,reb:0,ast:0,fg3m:0,fgm:0}:r)).last5,null);
});
