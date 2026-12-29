import test from 'node:test';
import assert from 'node:assert/strict';
import {actualJump,makeLookup,freeWeek,freeResults,premiumAccess,standardSlate} from '../weekly-access.mjs';
const tip=Date.parse('2026-12-28T18:08:08Z');
const first='401809238', second='401809239';
const event=(name='STATUS_IN_PROGRESS',id=first)=>({
  header:{id,competitions:[{id,status:{type:{state:'in',name}}}]},
  plays:[{type:{text:'Jumpball'},clock:{displayValue:'12:00'},period:{number:1},wallclock:new Date(tip).toISOString()}]
});
test('explicit entitlement, paid, intro, free, expired, revoked, admin and legacy',()=>{
  const proof={active:true,status:'trialing',planId:'weekly',until:tip+1};
  const ok=(p,now=tip)=>premiumAccess({plan:'weekly',proof:p,now});
  assert.equal(ok(proof),true);
  assert.equal(ok({...proof,status:'active'}),true);
  for(const bad of [null,{...proof,active:false},{...proof,planId:'free'},{...proof,until:null},...['expired','past_due','canceled','unknown'].map(status=>({...proof,status}))]) assert.equal(ok(bad),false);
  assert.equal(ok(proof,tip+1),false);
  assert.ok(premiumAccess({admin:true}) && premiumAccess({legacy:true}));
});
test('confirmed actual jump only, unknown, postponed, delayed and mismatched events stay closed',async()=>{
  assert.equal(actualJump(event(),first,tip),tip);
  for(const doc of [null,event('STATUS_POSTPONED'),event('STATUS_DELAYED'),event('UNKNOWN'),event(undefined,second),{...event(),plays:[]},{...event(),plays:[{...event().plays[0],wallclock:undefined}]}])
    assert.equal(actualJump(doc,first,tip),null);
  assert.equal(actualJump(event(),first,tip-1),null);
  assert.equal(await makeLookup(async()=>{throw Error('offline')})(first,tip),null);
});
const row=(espnGameId,player,grade='pending')=>({espnGameId,player,grade,date:'2026-12-28',side:'over',line:5.5});
for(const elapsed of [299999,300000,300001]) test('independent games at '+elapsed+' ms on both endpoints',async()=>{
  const kingHistory=[row(first,'first'),row(second,'second'),row(null,'unknown'),row(first,'hit','hit'),row(second,'loss','miss')];
  const queenHistory=[row(first,'alternate'),row(second,'later')];
  const read=async id=>id===first?tip:tip+60000;
  const week=await freeWeek({kingHistory,queenHistory,pendingToday:4},tip+elapsed,read);
  const day=await freeResults({signalsBreakdown:{King:{allResults:kingHistory},Queen:{allResults:queenHistory}},hits:kingHistory,other:queenHistory},tip+elapsed,read);
  assert.equal(week.pendingToday,elapsed>=300000?2:0);
  assert.equal(day.summary.pending,week.pendingToday);
  assert.equal(day.summary.decided,2);
  assert.equal(day.summary.misses,1);
  assert.equal(day.summary.hits,1);
  assert.doesNotMatch(JSON.stringify([week,day]),/second|unknown|later/);
});
test('shared raw slate remains intact and free props preserve regular Queen only',()=>{
  const raw={kingProps:{ids:['a']},counts:{altLineProps:2},props:[{id:'a',side:'over',line:16.5,queenAltLine:{line:11},altLines:[11],preScored:{isKingSignal:true,queenAltLine:11}},{id:'b',isAltLine:true}]};
  const safe=standardSlate(raw,['a']);
  assert.deepEqual(safe.regularQueenIds,['a']);
  assert.equal(safe.props.length,1);
  assert.equal(safe.props[0].line,16.5);
  assert.doesNotMatch(JSON.stringify(safe),/king|altLine|11/i);
  assert.equal(raw.props[0].queenAltLine.line,11);
});
test('weekly summary shares settled rows and does not re-count a pending pick after it settles', async()=>{
  const {alignWeek}=await import('../weekly-access.mjs');
  const row={date:'2026-12-28',player:'Sample',game:'A-B',market:'pts',side:'over',line:22.5};
  const pending={...row,grade:'pending'};
  const settled={from:row.date,kingHistory:[{...row,grade:'miss'}],queenHistory:[],signals:{King:{hits:0,misses:1}}};
  const week=alignWeek({kingHistory:[pending],queenHistory:[pending]},settled,tip);
  assert.deepEqual(week.signals.King,settled.signals.King);
  assert.deepEqual(week.kingHistory,settled.kingHistory);
  assert.deepEqual(week.queenHistory,[pending]);
  assert.equal(week.guest,undefined);
});
test('downgrade excludes old notification and alternate data without modifying the source',async()=>{
  const {accountView}=await import('../weekly-access.mjs');
  const key='ck.universal.props.v1';
  const state={[key]:JSON.stringify([{id:'regular',isKingSignal:true},{id:'p::alt-1'}]),'ck.member-notify.old':'private'};
  assert.deepEqual(accountView(state,false),{[key]:'[{"id":"regular"}]'});
  assert.equal(accountView(state,true)[key],state[key]);
});
test('historical replay remains labelled without inflating the live King result',async()=>{
  const {renderPropScorecardHtml}=await import('../site/court-kings/scorecard.js');
  const row={date:'2026-12-28',player:'Sample',game:'A-B',market:'pts',side:'over',line:22.5,grade:'miss',finalStat:22};
  const week={liveOnly:true,kingHistory:[row,{...row,replay:true,player:'Replay',grade:'hit',finalStat:24}],queenHistory:[]};
  const html=renderPropScorecardHtml({week,selectedSignal:'King',scorecardData:{guest:true,settledHistory:week,signalsBreakdown:{},allResults:[],hits:[]}});
  assert.match(html,/ck-sc-count-hits">0</);
  assert.match(html,/ck-sc-count-misses">1</);
  assert.match(html,/Replay opening line/);
});
