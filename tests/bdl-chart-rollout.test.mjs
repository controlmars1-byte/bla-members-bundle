import test from 'node:test';
import assert from 'node:assert/strict';
import {groupChartCandidates,runChartRollout} from '../bdl-chart-rollout.mjs';
const current=Date.parse('2026-12-10T22:00:00Z'), clock=()=>current, tip=new Date(current+3600000).toISOString();
const c=(id,market,gameId=1,playerId=2)=>({market,card:{id,player:'Example',game:'AAA @ BBB',tipAEDT:tip},target:{gameId,playerId,season:2026,game:'AAA @ BBB',player:'Example',tipAt:tip}});
test('groups scoring props only on identical player and fixture',()=>{
 const data=[c('one','pts'),c('two','pra'),c('three','reb'),c('four','ast'),c('five','pa',2),c('six','pts',1,4)];
 assert.deepEqual(groupChartCandidates(data,clock).map(g=>g.map(x=>x.card.id)),[['one','two'],['five'],['six']]);
 assert.equal(groupChartCandidates(data,()=>Date.parse(tip)).length,0);
});
test('shares one verified read, respects hard cap, stops with provider rate limit',async()=>{
 let reads=0;const accepted=[];
 const data=[c('a','pts'),c('b','pr'),...Array.from({length:7},(_,i)=>c('different'+i,'pts',i+2))];
 await runChartRollout({clock,candidates:data,limit:100,read:async(g,show)=>{reads++;show({sourceId:'balldontlie'});return {http:200}},accept:(r,g)=>accepted.push(g.card.id)});
 assert.equal(reads,4);assert.deepEqual(accepted.slice(0,2),['a','b']);
 assert.equal(accepted.length,5);
 reads=0;await runChartRollout({clock,candidates:data,read:async()=>{reads++;return {http:429}}});assert.equal(reads,1);
});
