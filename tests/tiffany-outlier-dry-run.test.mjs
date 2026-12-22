import test from 'node:test';
import assert from 'node:assert/strict';
import { dryRunTiffany, TIFFANY_PRESENTATION } from '../scripts/research/tiffany-outlier-dry-run.mjs';
const nowMs=Date.UTC(2026, 11, 22, 20);
const row={id:'row',player:'Sample Guard',nbaStats:{nbaPlayerId:12,seasonMpg:30},line:20.5,decimalOdds:1.84,market:'pts',side:'over',gameState:'pre',
  tipISO:new Date(nowMs+3600000).toISOString(),dvpRank:18,l5HitPct:80,rawScore:74,
  breakdown:{defenseAvailable:true,defensePts:1,zonesAvailable:true,zonePts:1,paceAvailable:true,pacePts:.1}};
const alert={kind:'regular-full-line',eventId:'event-1',playerId:12,market:'pts',side:'over',line:20.5,
  observedAt:nowMs-1000,filterId:'fixture-approved',filterName:'Regular Points',provenance:'outlier-saved-current',available:true,gameStatus:'pre'};
const candidate={row,posted:row,eventId:'event-1',fullLineVerified:true,available:true};
const base={nowMs,alerts:[alert],candidates:[candidate],verifyObservation:()=>true,maxObservationAgeMs:60_000,verifiedFilters:new Map([['fixture-approved','Regular Points'],['excluded','Alt Points']]),
  stats:{status:'fresh',players:[{id:12,GP:20,PTS:500,REB:100,AST:100}]}};
test('trusted exact full-line candidate gets a single shared badge descriptor, without carrying any prices or slip properties',()=>{
  const results=dryRunTiffany({...base,alerts:[alert,{...alert,observedAt:nowMs-500}]});
  assert.deepEqual(results,[{matchKey:'["event-1",12,"pts","over",20.5]',propId:'row',badge:TIFFANY_PRESENTATION,prop:{player:'Sample Guard',market:'pts',side:'over',line:20.5}}]);
  assert.equal(row.decimalOdds,1.84);
});
test('fails closed for missing verifier, exact identity differences, excluded filters, passthrough sources, and stale or unavailable inputs',()=>{
  for (const change of [{market:'pr'}, {eventId:'other'}, {playerId:13}, {side:'under'}, {line:20}, {available:false},
      {gameStatus:'live'}, {observedAt:nowMs+1}, {kind:'alt'}, {provenance:'desktop'}, {filterName:'another name'}, {observedAt:nowMs-60_001}, {filterId:'excluded',filterName:'Alt Points'}, {filterId:'bottom-defense'},
      {filterId:'straight-record'}, {filterId:'recent-form'}])
    assert.deepEqual(dryRunTiffany({...base,alerts:[{...alert,...change}]}),[],JSON.stringify(change));
  for (const change of [{fullLineVerified:false},{available:false},{row:{...row,questionable:true}},
      {row:{...row,gameState:'live'}},{row:{...row,tipISO:new Date(nowMs).toISOString()}},
      {row:{...row,nbaStats:{nbaPlayerId:12,seasonMpg:29.99}}}])
    assert.deepEqual(dryRunTiffany({...base,candidates:[{...candidate,...change}]}),[],JSON.stringify(change));
  for (const change of [{verifyObservation:undefined},{verifyObservation:()=>Promise.resolve(true)},
      {verifyObservation:()=>{throw Error('untrusted');}},{includePace:false},{slateStale:true},
      {stats:{...base.stats,status:'stale'}},{candidates:[candidate,{...candidate}]}])
    assert.deepEqual(dryRunTiffany({...base,...change}),[]);
});
import { renderFixtureViews } from '../scripts/research/tiffany-fixture-views.mjs';
test('Props and AI Watching share first-party state; Tiffany wins over King/Queen and private source data stays offscreen',()=>{
  const data=dryRunTiffany({...base,alerts:[{...alert,player:'provider-text@example.test',price:9.324}]});
  const html=renderFixtureViews([{...row,king:true,queen:true}],data);
  assert.equal((html.match(/data-badge="tiffany"/g)||[]).length,2);
  assert.equal((html.match(/Sample Guard/g)||[]).length,2);
  assert.doesNotMatch(html,/provider-text|9\.324|Regular Points|King Signal|Queen Signal/);
  const off=renderFixtureViews([{...row,queen:true}],[]);
  assert.doesNotMatch(off,/data-badge="tiffany"/);
  assert.match(off,/data-badge="queen"/);
});
