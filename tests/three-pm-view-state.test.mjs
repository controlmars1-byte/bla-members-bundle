import assert from 'node:assert/strict';
import test from 'node:test';
import { buildThreePmViewState as build } from '../site/foundations/three-pm-view-state.js';
import { renderThreePmRules } from '../site/foundations/challenges.js';
import { applyLiveThreePointSnapshot, createLiveThreePointState, evaluateEntryProgress } from '../site/foundations/live-three-point-state.js';

const gameId='0022600123', playerId='1024', memberId='synthetic-member', now=1765310400000;
const accepted={entryId:'synthetic-entry',memberId,gameId,playerId,source:'server',verified:true,accepted:true,operator:'over',line:4.5};
const sample=(count,entry=accepted,goal=7)=>{
  const state=applyLiveThreePointSnapshot(createLiveThreePointState({gameId,playerId}),
    {verified:true,count,gameId,playerId,gameStatus:2,receivedAt:now},{now}).state;
  const entryProgress=evaluateEntryProgress(state,entry,{memberId,goal,now});
  return {round:{confirmed:entryProgress.entryReady,goal},feed:{verified:true,count,status:'live'},entryProgress,authenticated:true,lastConfirmedAt:now};
};

test('pending, unavailable and missing data show no fabricated zero',()=>{
  assert.equal(build().count,null);
  assert.equal(build().roundStatus,'pending');
  assert.equal(build().personalState,'signed-out');
  const unavailable=build({round:{confirmed:true,goal:7},feed:{status:'pending',unavailable:true}});
  assert.equal(unavailable.roundStatus,'unavailable');
  assert.equal(unavailable.count,null);
  assert.equal(unavailable.goal,7);
  for(const count of [null,undefined,'0',-1,0.2,NaN]) assert.equal(build({feed:{verified:true,count}}).count,null);
  assert.equal(build({feed:{verified:false,count:0}}).count,null);
  const zero=build(sample(0));
  assert.equal(zero.count,0);
  assert.equal(zero.personalState,'progress');
  assert.equal(zero.lastConfirmedAt,now);
});

test('round chips distinguish pending, live, final and stale-authoritative totals',()=>{
  const live=sample(4);
  assert.equal(build(live).roundStatus,'live');
  assert.equal(build({...live,feed:{...live.feed,status:'upcoming'}}).roundStatus,'pending');
  assert.equal(build({...live,feed:{...live.feed,status:'final'}}).roundStatus,'final');
  assert.equal(build({...live,round:null}).roundStatus,'pending');
  const stale=build({...live,feed:{...live.feed,stale:true}});
  assert.equal(stale.roundStatus,'unavailable');
  assert.equal(stale.count,4);
  assert.match(stale.countNote,/last verified/i);
});

test('accepted personal success requires fresh matching count and cannot inherit round goal state',()=>{
  assert.equal(build(sample(4,accepted,2)).success,false);
  assert.equal(build(sample(5,accepted,7)).success,true);
  assert.equal(build(sample(6,accepted,7)).personalState,'success');
  const five=sample(5);
  const unverifiedFeed=build({...five,feed:{...five.feed,verified:false}});
  assert.equal(unverifiedFeed.count,null);
  assert.equal(unverifiedFeed.success,false);
  assert.equal(build({...five,feed:{...five.feed,stale:true}}).personalState,'unavailable');
  assert.equal(build({...five,feed:{...five.feed,unavailable:true}}).success,false);
  assert.equal(build({...five,authenticated:false}).success,false);
  assert.equal(build({...five,entryProgress:{...five.entryProgress,count:6}}).success,false);
  for(const entry of [null,{...accepted,source:'browser'},{...accepted,verified:false},{...accepted,accepted:false},
    {...accepted,playerId:'1025'},{...accepted,gameId:'0022600124'},{...accepted,memberId:'other-member'}]) {
    assert.equal(build(sample(9,entry)).success,false);
  }
  assert.equal(build(sample(4)).success,false,'provider correction retracts a previous hit');
});

test('exact original 3PM rule material is in eight native initially closed disclosures',()=>{
  const markup=renderThreePmRules();
  const summary=[...markup.matchAll(/<summary>([^<]+) <span/g)].map(m=>m[1]);
  assert.deepEqual(summary,['Your entry and the challenge goal','Matchup quality','Stake structure','Verified markets','Nominations',
    'How matchups are graded','Matchup factor weights','Funding method · Pending approval']);
  assert.equal((markup.match(/<details class=/g)||[]).length,8);
  assert.doesNotMatch(markup,/<details[^>]+\bopen\b/);
  assert.match(markup,/<caption>Matchup factor weights<\/caption>/);
  assert.ok(markup.includes('Standard selection: 1 unit. Extension 1: 0.5 units. Extension 2: 0.5 units. Total simulated exposure: 2 units. Extensions must be no more than two made three-pointers above the standard line.'));
  assert.ok(markup.includes('Only PERFECT-grade opportunities qualify by default. Missing critical information is marked pending or rejected.'));
  assert.ok(markup.includes('<strong>Option A:</strong> all three simulated stakes upfront.<br><strong>Option B:</strong> extensions funded from the standard selection’s winning return/profit.'));
  assert.ok(markup.includes('The administrator must confirm the method before entry opens.'));
});
