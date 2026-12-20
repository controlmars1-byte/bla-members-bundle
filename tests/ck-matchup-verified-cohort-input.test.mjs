import test from 'node:test';
import assert from 'node:assert/strict';
import {verifyStartingSlot,verifyOwnOpeningLine} from '../ck-matchup/verified-cohort-input.mjs';
const dt='2026-12-10T20:00:00Z', tipAt=Date.parse(dt);
const slots=['PG','SG','SF','PF','C'];
const b={gameId:90,teamId:3,position:'PG',tipAt};
const p={game_id:90,team_id:3,status:'confirmed',updated_at:'2026-12-10T19:30:00Z',lineup:slots.map((position,i)=>({position,player:{id:i+1}}))};
const s=slots.map((position,i)=>({game_id:90,team:{id:3},starter:true,position:'GGFFC'[i],player:{id:i+1}}));
test('exact slot requires matching confirmed pregame and actual starters',()=>{
 assert.equal(verifyStartingSlot(b,[p],s).playerId,1);
 for(const v of [{...p,status:'expected'},{...p,updated_at:'2026-12-10T20:01:00Z'},{...p,lineup:p.lineup.slice(1)}]) assert.equal(verifyStartingSlot(b,[v],s),null);
 assert.equal(verifyStartingSlot(b,[p],s.map((r,i)=>i===0?{...r,player:{id:12}}:r)),null);
 assert.equal(verifyStartingSlot(b,[p],s.map((r,i)=>i===0?{...r,position:'SG'}:r)),null);
 assert.equal(verifyStartingSlot(b,[p,p],s),null);
});
const line={game_id:90,player_id:1,vendor:'test_vendor',prop_type:'points',market:{type:'over_under'},line_value:'14.5',opened_at:'2026-12-10T17:00:00Z'};
const l={gameId:90,playerId:1,vendor:'test_vendor',propType:'points',tipAt};
test('own line requires the correct game, player, market, source and opens before tip',()=>{
 assert.equal(verifyOwnOpeningLine(l,[line]).ownOpeningLine,14.5);
 for(const x of [{game_id:91},{player_id:2},{vendor:'different'},{prop_type:'rebounds'},{market:{type:'milestone'}},{opened_at:dt},{line_value:''}]) assert.equal(verifyOwnOpeningLine(l,[{...line,...x}]),null);
 assert.equal(verifyOwnOpeningLine(l,[line,{...line,line_value:'12.5'}]).ownOpeningLine,13.5);
 const estimate=verifyOwnOpeningLine(l,[line,{...line,line_value:'12.5',opened_at:'2026-12-10T18:00:00Z'},{...line,line_value:'17.5'}]);
 assert.equal(estimate.ownOpeningLine,14.5);
 assert.equal(estimate.benchmarkKind,'estimated-median');
 assert.equal(verifyOwnOpeningLine(l,[line,{...line,line_value:'8.5',opened_at:dt}]).benchmarkKind,'single-verified-line');
 assert.equal(verifyOwnOpeningLine(l,[line,{...line,opened_at:'2026-12-10T18:00:00Z'}]).ownOpeningLine,14.5);
});
