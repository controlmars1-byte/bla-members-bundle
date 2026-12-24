import test from 'node:test';
import assert from 'node:assert/strict';
import { saveSlip } from '../site/court-kings/slip-drawer.js';
const single = { player:'A', id:'a', quoteId:'qa', line:10.5, oddsStatus:'verified', decimalOdds:1.8, selectionKind:'regular' };
const alt = { ...single, selectionKind:'alt' };
const pair = [alt, {...alt, player:'B',id:'b',quoteId:'qb'}];
const intent = { idempotencyKey:'token1', expectedVersion:3, debitMinor:5000, slot:5, combinedQuoteId:'multi', combinedDecimalOdds:1.65 };
const receipt = {ok:true,serverCommitted:true,locked:false,idempotencyKey:'token1',receiptId:'r1',destination:'both',slot:5,acknowledgedVersion:4,acknowledgedDebitCoins:50};
const run = (o={}) => saveSlip({get:assert.fail,post:assert.fail,destination:'both',items:pair,fundedIntent:intent,...o});
test('funded entrypoint never falls through to legacy saves, even for malformed intent',async()=>{
  for (const i of [intent,null]) await assert.rejects(run({fundedIntent:i}), /not connected/);
});
test('one atomic call per attempt, stable reusable key and original quote; server replay accepted',async()=>{
  const keys=[]; const commitFunded=async r=>{keys.push(r.idempotencyKey);assert.equal(r.decimalOdds,1.65);assert.deepEqual(r.legs.map(x=>x.quoteId),['qa','qb']);return {...receipt,deduped:keys.length>1};};
  for(let i=0;i<2;i++)assert.equal((await run({commitFunded})).receiptId,'r1');
  assert.deepEqual(keys,['token1','token1']);
});
test('no fabricated multi, lone alt, duplicate player, stale quote or sixth slot',async()=>{
  for(const o of [{fundedIntent:{...intent,combinedQuoteId:null}}, {items:[alt]}, {items:[alt,{...pair[1],player:'a'}]}, {items:[{...single,oddsStale:true}]}, {fundedIntent:{...intent,slot:6}}])
    await assert.rejects(run({...o,commitFunded:assert.fail}), /quote|slot/);
});
test('receipt rejection: partial Both, incorrect debit, version including replay, key, lock, slot or local-only receipt',async()=>{
  for(const change of [{destination:'pro'},{acknowledgedDebitCoins:49},{deduped:true,acknowledgedVersion:2},{idempotencyKey:'other'},{locked:true},{slot:1},{serverCommitted:false},{receiptId:''}])
    await assert.rejects(run({commitFunded:async()=>({...receipt,...change})}), /No matching/);
});
test('regular single funded Pro request has no slot and does not use multi price',async()=>{
  await run({destination:'pro',items:[single],fundedIntent:{...intent,slot:null},commitFunded:async r=>{
    assert.equal(r.slot,null); assert.equal(r.decimalOdds,1.8); assert.equal(r.combinedQuoteId,null);
    return {...receipt,destination:'pro',slot:null};
  }});
});

import { renderLadderSlotFixture } from '../site/court-kings/slip-drawer.js';
test('read-only drawer fixture renders five slots and never invents missing balances',()=>{
  const page = renderLadderSlotFixture({slots:[{slot:2,level:6,balance:50,locked:true,version:3}]});
  assert.equal((page.match(/data-testid="ck-slot-fixture-[1-5]"/g)||[]).length,5);
  assert.match(page,/Ladder 2<\/strong> · Locked · Level 6 · 50/);
  assert.equal((page.match(/Unavailable/g)||[]).length,4);
  assert.match(page,/not connected to your account/);
  assert.doesNotMatch(page,/<button|<select/);
});
test('duplicate IDs, sixth slot and malformed balance cannot display an invented balance',()=>{
  const x={slot:1,level:1,balance:50,locked:false,version:0};
  for(const slots of [[x,x],[x,{...x,slot:6}],[{...x,balance:null}]]) {
    assert.equal((renderLadderSlotFixture({slots}).match(/Unavailable/g)||[]).length,5);
  }
});
