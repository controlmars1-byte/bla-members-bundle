import test from 'node:test';
import assert from 'node:assert/strict';
import {saveSlip,renderLadderSlotFixture} from '../site/court-kings/slip-drawer.js';
import {planVirtualStake} from '../site/court-kings/funded-slip-contract.mjs';
const single={player:'A',id:'a',quoteId:'qa',line:10.5,oddsStatus:'verified',decimalOdds:1.8,selectionKind:'regular'};
const alt={...single,selectionKind:'alt'},pair=[alt,{...alt,player:'B',id:'b',quoteId:'qb'}];
const intent={idempotencyKey:'token1',expectedVersion:3,expectedSlotVersion:0,slot:5,combinedQuoteId:'multi',combinedDecimalOdds:1.65,settledBalanceMinor:100000,unitPct:3,proMode:'units',units:2,ladderAction:'fresh',ladderEntryCoins:50,expectedProDebitMinor:6000,expectedLadderDebitMinor:5000};
const receipt={ok:true,serverCommitted:true,locked:false,idempotencyKey:'token1',receiptId:'r1',destination:'both',slot:5,acknowledgedVersion:4,acknowledgedSlotVersion:1,acknowledgedDebitCoins:110,debits:{proMinor:6000,ladderMinor:5000,proTxId:'p1',ladderTxId:'l1'},stage:{slot:5,entryId:'e1',stage:1,action:'fresh',stakeMinor:5000}};
const run=(o={})=>saveSlip({get:assert.fail,post:assert.fail,destination:'both',items:pair,fundedIntent:intent,...o});
const preview=(o={})=>planVirtualStake({destination:'both',items:pair,intent,...o});
test('no legacy saves for funded path when missing transport',async()=>{await assert.rejects(run(),/not connected/);});
test('Both has separate consent amounts; one atomic call and replay',async()=>{
 const keys=[];const commitFunded=async r=>{keys.push(r.idempotencyKey);assert.equal(r.expectedProDebitMinor,6000);assert.equal(r.expectedLadderDebitMinor,5000);assert.equal(r.expectedSlotVersion,0);return {...receipt};};
 for(let i=0;i<2;i++)assert.equal((await run({commitFunded})).receiptId,'r1');
 assert.deepEqual(keys,['token1','token1']);
});
test('reject stale/duplicate/one-alt or missing combined quote before write',async()=>{
 for(const o of [{fundedIntent:{...intent,combinedQuoteId:null}},{items:[alt]},{items:[alt,{...pair[1],player:'a'}]},{items:[{...single,oddsStale:true}]}])await assert.rejects(run({...o,commitFunded:assert.fail}),/quote/);
});
test('regular 1.5u, alt pair 2u caps; 1–5 whole saved percent; current settled balance',()=>{
 for(const pct of [1,2,3,4,5]){
  const i={...intent,unitPct:pct,units:1.5};
  assert.equal(preview({items:[single],intent:i}).proMinor,pct*1500);
  assert.equal(preview({intent:{...i,units:2}}).proMinor,pct*2000);
 }
 for(const i of [{...intent,unitPct:1.5},{...intent,unitPct:6},{...intent,units:2.1}])assert.throws(()=>preview({intent:i}),/caps?|percentage/);
 assert.throws(()=>preview({items:[single]}),/cap/);
 assert.equal(preview({intent:{...intent,settledBalanceMinor:50000}}).proMinor,3000);
});
test('full or half virtual Kelly only calibrated joint and price, no regular Kelly or non-positive edge',()=>{
 const k={...intent,units:null,proMode:'kelly-full',jointProbabilityVerified:true,jointProbability:.7};
 const full=preview({intent:k}).proMinor;assert.equal(full,23846);assert.equal(preview({intent:{...k,proMode:'kelly-half'}}).proMinor,11923);
 for(const i of [{...k,jointProbabilityVerified:false},{...k,combinedQuoteId:null},{...k,jointProbability:0.4}])assert.throws(()=>preview({intent:i}),/Kelly/);
 assert.throws(()=>preview({items:[single],intent:k}),/Kelly/);
});
test('fresh 50/100/200 vs escrow rollover, no second entry charge',async()=>{
 for(const c of [50,100,200])assert.equal(preview({intent:{...intent,ladderEntryCoins:c}}).ladderMinor,c*100);
 assert.throws(()=>preview({intent:{...intent,ladderEntryCoins:150}}),/50, 100 or 200/);
 const i={...intent,ladderAction:'stage',ladderEntryCoins:null,expectedSlotVersion:7,expectedLadderDebitMinor:0};
 const r={...receipt,acknowledgedSlotVersion:8,acknowledgedDebitCoins:60,debits:{...receipt.debits,ladderMinor:0,ladderTxId:null},stage:{...receipt.stage,action:'stage',stage:4,stakeMinor:30000}};
 assert.equal((await run({fundedIntent:i,commitFunded:async req=>{assert.equal(req.expectedLadderDebitMinor,0);return r;}})).receiptId,'r1');
 assert.throws(()=>preview({intent:{...i,ladderEntryCoins:50}}),/rolls existing escrow/);
});
test('reject partial Both, wrong partition, stage, lock, key, receipt version, missing server acknowledgement',async()=>{
 for(const change of [{destination:'pro'},{acknowledgedDebitCoins:109},{acknowledgedVersion:2},{idempotencyKey:'other'},{locked:true},{slot:1},{serverCommitted:false},{receiptId:''},{acknowledgedSlotVersion:2},{debits:{...receipt.debits,proTxId:'l1'}},{debits:{...receipt.debits,proMinor:5000,ladderMinor:6000}},{stage:null}])await assert.rejects(run({commitFunded:async()=>({...receipt,...change})}),/No matching/);
 await assert.rejects(run({fundedIntent:{...intent,expectedLadderDebitMinor:1000},commitFunded:assert.fail}),/consent changed/);
});
test('Pro only null slot/version cannot charge Ladder',async()=>{
 const i={...intent,slot:null,expectedSlotVersion:null,ladderAction:null,ladderEntryCoins:null,units:1.5,expectedProDebitMinor:4500,expectedLadderDebitMinor:0};
 await run({destination:'pro',items:[single],fundedIntent:i,commitFunded:async r=>{
  assert.equal(r.slot,null);assert.equal(r.expectedSlotVersion,null);assert.equal(r.decimalOdds,1.8);assert.equal(r.combinedQuoteId,null);
  return {...receipt,destination:'pro',slot:null,acknowledgedSlotVersion:null,acknowledgedDebitCoins:45,stage:null,debits:{proMinor:4500,ladderMinor:0,proTxId:'p1',ladderTxId:null}};
 }});
});
test('five slots read-only no fabricated balances',()=>{
 const page=renderLadderSlotFixture({slots:[{slot:2,level:6,balance:50,locked:true,version:3}]});
 assert.equal((page.match(/data-testid="ck-slot-fixture-[1-5]"/g)||[]).length,5);assert.match(page,/Ladder 2<\/strong> · Locked · Level 6 · 50/);assert.equal((page.match(/Unavailable/g)||[]).length,4);assert.match(page,/not connected to your account/);assert.doesNotMatch(page,/<button|<select/);
});
import {renderFundedRuleFixture} from '../site/court-kings/slip-drawer.js';
test('Both fixture renders separate Pro and Ladder amounts; no active funded controls and no unverified Kelly',()=>{
 const s=renderFundedRuleFixture({destination:'both',items:pair,snapshot:{planningIntent:intent}});
 assert.match(s,/Pro Bettor stake · 2u maximum · saved unit 3%/);assert.match(s,/50 \/ 100 \/ 200/);
 assert.match(s,/rolls escrow, no additional entry debit/);assert.match(s,/Kelly unavailable/);assert.match(s,/one atomic confirmation/);
 assert.doesNotMatch(s,/<button|<select|<input/);
 const regular=renderFundedRuleFixture({destination:'pro',items:[single],snapshot:{planningIntent:intent}});
 assert.match(regular,/1.5u maximum/);assert.doesNotMatch(regular,/New Ladder entry/);
 const verified=renderFundedRuleFixture({destination:'both',items:pair,snapshot:{planningIntent:{...intent,jointProbabilityVerified:true,jointProbability:.7}}});
 assert.match(verified,/Full Kelly \/ Half Kelly/);
});
