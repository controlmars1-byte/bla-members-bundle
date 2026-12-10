import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveThreePointState,readNbaThreePointSnapshot,applyLiveThreePointSnapshot,markLiveThreePointUnavailable,getLiveThreePointStatus,parseEntryThreshold,getEntryThreshold,evaluateEntryProgress} from '../site/foundations/live-three-point-state.js';

const selection={gameId:'0022600101',playerId:'123456'};
const payload=(count,status=2)=>({game:{gameId:selection.gameId,gameStatus:status,homeTeam:{players:[{personId:123456,statistics:{threePointersMade:count}}]},awayTeam:{players:[]}}});
const snapshot=(count,time=1000,status=2)=>readNbaThreePointSnapshot(payload(count,status),{...selection,receivedAt:time,requestStartedAt:time});
const apply=(state,count,time=1000,status=2)=>applyLiveThreePointSnapshot(state,snapshot(count,time,status),{now:time});
const baseline=(count=2)=>apply(createLiveThreePointState(selection),count).state;

test('requires a concrete game and player identity',()=>{
  assert.throws(()=>createLiveThreePointState({gameId:'wrong',playerId:'123'}));
  assert.throws(()=>createLiveThreePointState({gameId:selection.gameId,playerId:''}));
});
test('first response establishes existing count without historical animations',()=>{
  const result=apply(createLiveThreePointState(selection),6);
  assert.equal(result.kind,'baseline'); assert.equal(result.state.count,6); assert.deepEqual(result.steps,[]);
});
test('each newly observed made three has one stable UI step',()=>{
  const result=apply(baseline(2),5,2000);
  assert.deepEqual(result.steps.map(step=>step.to),[3,4,5]);
  assert.equal(new Set(result.steps.map(step=>step.key)).size,3);
  assert.equal(result.state.provenance,'aggregate-boxscore');
});
test('repeated poll and serialized restored state do not replay steps',()=>{
  const first=apply(baseline(2),3,2000);
  const repeated=apply(JSON.parse(JSON.stringify(first.state)),3,3000);
  assert.deepEqual(repeated.steps,[]); assert.equal(repeated.state.count,3);
});
test('stat correction lowers shown total but high-water threshold does not refire',()=>{
  let state=apply(baseline(2),4,2000).state;
  const corrected=apply(state,2,3000);
  assert.equal(corrected.kind,'correction'); assert.equal(corrected.state.count,2); assert.deepEqual(corrected.steps,[]);
  state=apply(corrected.state,3,4000).state;
  assert.deepEqual(apply(state,4,5000).steps,[]);
  assert.deepEqual(apply(state,5,6000).steps.map(step=>step.to),[5]);
});
test('slow earlier requests cannot overwrite a newer response',()=>{
  const state=apply(baseline(2),4,3000).state;
  const older={...snapshot(3,4000),requestStartedAt:2000};
  const result=applyLiveThreePointSnapshot(state,older,{now:4000});
  assert.equal(result.kind,'ignored'); assert.equal(result.state.count,4); assert.deepEqual(result.steps,[]);
});
test('selection changes require fresh state; cross-game/player replies are ignored',()=>{
  const state=baseline(2);
  for (const override of [{gameId:'0022600102'},{playerId:'999999'}]) {
    const result=applyLiveThreePointSnapshot(state,{...snapshot(3,2000),...override},{now:2000});
    assert.equal(result.kind,'ignored'); assert.equal(result.state.count,2);
  }
});
test('null/missing/negative/fractional/absurd statistics do not become zero',()=>{
  for(const value of [null,undefined,'',-1,2.5,NaN,Infinity,1000000]) {
    const parsed=readNbaThreePointSnapshot(payload(value),{...selection,receivedAt:1000});
    assert.equal(parsed.verified,false);
  }
  assert.equal(snapshot(0).verified,true);
  assert.equal(readNbaThreePointSnapshot(payload('2'),{...selection,receivedAt:1000}).count,2);
});
test('wrong-game, missing-player and duplicate player records fail validation',()=>{
  let data=payload(2);data.game.gameId='0022600102';assert.equal(readNbaThreePointSnapshot(data,selection).verified,false);
  data=payload(2);data.game.homeTeam.players=[];assert.equal(readNbaThreePointSnapshot(data,selection).verified,false);
  data=payload(2);data.game.awayTeam.players=[...data.game.homeTeam.players];assert.equal(readNbaThreePointSnapshot(data,selection).verified,false);
});
test('feed outage keeps last known count; reconnect syncs without delayed animation flood',()=>{
  const state=markLiveThreePointUnavailable(baseline(2),{now:2000,reason:'Offline'});
  assert.equal(state.count,2); assert.equal(getLiveThreePointStatus(state,{now:2000}).status,'stale');
  const reconnect=apply(state,5,3000);
  assert.equal(reconnect.kind,'resync');assert.equal(reconnect.state.count,5);assert.deepEqual(reconnect.steps,[]);
  assert.deepEqual(apply(reconnect.state,6,4000).steps.map(step=>step.to),[6]);
});
test('long polling gap resyncs and marks unchanged old data stale by elapsed time',()=>{
  const state=baseline(2);
  assert.equal(getLiveThreePointStatus(state,{now:40000}).status,'stale');
  const result=apply(state,5,41000);assert.equal(result.kind,'resync');assert.deepEqual(result.steps,[]);
});
test('source timestamps reject out-of-order snapshots when available',()=>{
  const state={...baseline(2),sourceUpdatedAt:1000};
  const result=applyLiveThreePointSnapshot(state,{...snapshot(3,2000),sourceUpdatedAt:900},{now:2000});
  assert.equal(result.kind,'ignored');assert.equal(result.state.count,2);
});
test('optional event identities deduplicate and reject conflicting duplicate data',()=>{
  const first=applyLiveThreePointSnapshot(baseline(2),{...snapshot(3,2000),eventId:'verified-event-1'},{now:2000});
  assert.equal(first.steps.length,1);
  const again=applyLiveThreePointSnapshot(first.state,{...snapshot(3,3000),eventId:'verified-event-1'},{now:3000});
  assert.deepEqual(again.steps,[]);
  const conflict=applyLiveThreePointSnapshot(first.state,{...snapshot(4,4000),eventId:'verified-event-1'},{now:4000});
  assert.equal(conflict.kind,'ignored');assert.equal(conflict.state.count,3);
});
test('final/upcoming counts display without live celebrations and final does not age into live',()=>{
  const final=apply(baseline(2),3,2000,3);
  assert.deepEqual(final.steps,[]);assert.equal(getLiveThreePointStatus(final.state,{now:999999}).status,'final');
  const upcoming=apply(baseline(0),0,2000,1);assert.deepEqual(upcoming.steps,[]);assert.equal(getLiveThreePointStatus(upcoming.state,{now:2000}).status,'upcoming');
});
test('reducer does not mutate prior state',()=>{
  const state=baseline(2), before=JSON.stringify(state);
  apply(state,3,2000);assert.equal(JSON.stringify(state),before);
});

const accepted=(line=4.5,operator='over')=>({...selection,entryId:'entry-test',memberId:'member-test',source:'server',verified:true,accepted:true,line,operator});
const evaluate=(count,entry=accepted(),goal=7)=>evaluateEntryProgress(baseline(count),entry,{memberId:'member-test',goal,now:1000});

test('Over 4.5 first succeeds at five; Over 3.5 first succeeds at four',()=>{
  assert.equal(getEntryThreshold(accepted(4.5)),5);
  assert.equal(getEntryThreshold(accepted(3.5)),4);
  assert.equal(evaluate(4).hit,false);assert.equal(evaluate(5).hit,true);
  assert.equal(evaluate(3,accepted(3.5)).hit,false);assert.equal(evaluate(4,accepted(3.5)).hit,true);
});
test('inclusive 2+ succeeds at two, and an exclusive Over 2 needs three',()=>{
  assert.equal(getEntryThreshold(accepted('2+','at-least')),2);
  assert.equal(getEntryThreshold(accepted('2+','over')),null);
  assert.equal(getEntryThreshold(accepted(2,'over')),3);
  assert.equal(evaluate(2,accepted('2+','gte')).hit,true);
});
test('challenge goal seven stays independent from personal entry success',()=>{
  const progress=evaluate(5);
  assert.equal(progress.hit,true);assert.equal(progress.threshold,5);
  assert.equal(progress.goal,7);assert.equal(progress.goalReached,false);assert.equal(progress.goalProgress,5/7);
  assert.equal(evaluate(7).goalReached,true);
});
test('missing, unaccepted, unverified or wrong-member entry never gets success',()=>{
  for(const entry of [null,{...accepted(),accepted:false},{...accepted(),verified:false},{...accepted(),source:'client'},{...accepted(),entryId:''},{...accepted(),status:'rejected'},{...accepted(),memberId:'another-member'}]) {
    const result=evaluate(20,entry);assert.equal(result.entryReady,false);assert.equal(result.hit,null);assert.equal(result.goalReached,null);
  }
});
test('wrong game and wrong player never use another selection’s result',()=>{
  for(const entry of [{...accepted(),gameId:'0022600102'},{...accepted(),playerId:'654321'}]) {
    const result=evaluate(20,entry);assert.equal(result.hit,null);assert.equal(result.entryReady,false);
  }
});
test('missing/stale statistics leave accepted entry success unconfirmed',()=>{
  const pending=evaluateEntryProgress(createLiveThreePointState(selection),accepted(),{memberId:'member-test',goal:7,now:1000});
  assert.equal(pending.entryReady,true);assert.equal(pending.hit,null);assert.equal(pending.goalReached,null);
  const stale=evaluateEntryProgress(baseline(8),accepted(),{memberId:'member-test',goal:7,now:40000});
  assert.equal(stale.status,'stale');assert.equal(stale.hit,null);assert.equal(stale.goalReached,null);
});
test('invalid/zero/negative/infinite lines and unrecognised operators reject',()=>{
  for(const line of [undefined,null,'','abc',0,-1,NaN,Infinity,'4.5 dollars','2++',{},true]) assert.equal(getEntryThreshold({...accepted(),line}),null);
  for(const operator of ['under','invalid','',null,'constructor','__proto__']) assert.equal(parseEntryThreshold({line:4.5,operator}).valid,false);
  assert.equal(getEntryThreshold(null),null);
});
test('stat corrections retract hit and goal while animation dedup remains independent',()=>{
  let state=baseline(7);
  assert.equal(evaluateEntryProgress(state,accepted(),{memberId:'member-test',goal:7,now:1000}).goalReached,true);
  const corrected=apply(state,4,2000);state=corrected.state;
  const progress=evaluateEntryProgress(state,accepted(),{memberId:'member-test',goal:7,now:2000});
  assert.equal(progress.hit,false);assert.equal(progress.goalReached,false);assert.deepEqual(corrected.steps,[]);
});
