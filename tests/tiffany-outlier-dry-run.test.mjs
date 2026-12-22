import test from 'node:test';
import assert from 'node:assert/strict';
import { dryRunTiffany, TIFFANY_PRESENTATION } from '../scripts/research/tiffany-outlier-dry-run.mjs';
const nowMs=Date.UTC(2026, 11, 22, 20);
const row={id:'row',nbaStats:{nbaPlayerId:12,seasonMpg:30},line:20.5,decimalOdds:1.84,market:'pts',side:'over',gameState:'pre',
  tipISO:new Date(nowMs+3600000).toISOString(),dvpRank:18,l5HitPct:80,rawScore:74,
  breakdown:{defenseAvailable:true,defensePts:1,zonesAvailable:true,zonePts:1,paceAvailable:true,pacePts:.1}};
const alert={kind:'regular-full-line',eventId:'event-1',playerId:12,market:'pts',side:'over',line:20.5,
  observedAt:nowMs-1000,filterId:'fixture-approved',available:true,gameStatus:'pre'};
const candidate={row,posted:row,eventId:'event-1',fullLineVerified:true,available:true};
const base={nowMs,alerts:[alert],candidates:[candidate],verifyAlert:()=>true,verifiedFilterIds:new Set(['fixture-approved']),
  stats:{status:'fresh',players:[{id:12,GP:20,PTS:500,REB:100,AST:100}]}};
test('trusted exact full-line candidate gets a single shared badge descriptor, without carrying any prices or slip properties',()=>{
  const results=dryRunTiffany({...base,alerts:[alert,{...alert,observedAt:nowMs-500}]});
  assert.deepEqual(results,[{matchKey:'["event-1",12,"pts","over",20.5]',propId:'row',badge:TIFFANY_PRESENTATION}]);
  assert.equal(row.decimalOdds,1.84);
});
test('fails closed for missing verifier, exact identity differences, excluded filters, passthrough sources, and stale or unavailable inputs',()=>{
  for (const change of [{market:'pr'}, {eventId:'other'}, {playerId:13}, {side:'under'}, {line:20}, {available:false},
      {gameStatus:'live'}, {observedAt:nowMs+1}, {kind:'alt'}, {filterId:'bottom-defense'},
      {filterId:'straight-record'}, {filterId:'recent-form'}])
    assert.deepEqual(dryRunTiffany({...base,alerts:[{...alert,...change}]}),[],JSON.stringify(change));
  for (const change of [{fullLineVerified:false},{available:false},{row:{...row,questionable:true}},
      {row:{...row,gameState:'live'}},{row:{...row,tipISO:new Date(nowMs).toISOString()}},
      {row:{...row,nbaStats:{nbaPlayerId:12,seasonMpg:29.99}}}])
    assert.deepEqual(dryRunTiffany({...base,candidates:[{...candidate,...change}]}),[],JSON.stringify(change));
  for (const change of [{verifyAlert:undefined},{verifyAlert:()=>Promise.resolve(true)},
      {verifyAlert:()=>{throw Error('untrusted');}},{includePace:false},{slateStale:true},
      {stats:{...base.stats,status:'stale'}},{candidates:[candidate,{...candidate}]}])
    assert.deepEqual(dryRunTiffany({...base,...change}),[]);
});
