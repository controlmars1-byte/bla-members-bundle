import {test} from 'node:test';import assert from 'node:assert/strict';
import {reconcileCoinSnapshot,checkWriterCutover,protectedSnapshotFingerprint,WRITER_GATES} from '../virtual-coin-cutover-reconcile.mjs';
const at='2026-12-24T03:00:00Z',mo='2026-12';
const tx=(id,uid,type,amountC,prevC,slipId=null)=>({id,uid,type,amountC,prevC,newC:prevC+amountC,at,slipId,ref:id});
const row=(key,value)=>({key,value});
function sample(){
  // Disposable production-shaped records, never actual users or balances.
  return [
    row('blt/acct/legacy',{uid:'legacy',balanceC:49000,months:[mo]}),
    row('blt/tx/legacy/'+mo,[tx('a','legacy','start',50000,0),tx('b','legacy','stake',-1000,50000)]),
    row('ladder/follow/legacy',{following:true,entryPaid:true,startCoins:10,target:'tiffany_ai',historicalWarning:'fixture disputed 50 request vs 10 debit'}),
    row('blt/acct/pro',{uid:'pro',balanceC:51000,months:[mo]}),
    row('blt/tx/pro/'+mo,[tx('c','pro','start',50000,0),tx('d','pro','stake',-1000,50000,'s1'),tx('e','pro','win',2000,49000,'s1')]),
    row('blt/slips/pro',[{id:'s1',uid:'pro',stakeC:1000,status:'won',payoutC:2000,settlement:{txId:'e'},odds:2}]),
    row('props/picks/pro',[{id:'manual',result:'PENDING',odds:null}]),
    row('ladder/follow/unpaid',{following:true,entryPaid:false,startCoins:50,target:'tiffany_ai'}),
    row('blt/acct/open',{uid:'open',balanceC:49000,months:[mo]}),
    row('blt/tx/open/'+mo,[tx('f','open','start',50000,0),tx('g','open','stake',-1000,50000,'s2')]),
    row('blt/slips/open',[{id:'s2',uid:'open',stakeC:1000,status:'open',legs:[],odds:null}]),
    row('blt/open',[{uid:'open',slipId:'s2'}]),
    row('blt/acct/fresh',{uid:'fresh',balanceC:45000,months:[mo],linked:true}),
    row('blt/tx/fresh/'+mo,[tx('h','fresh','start',50000,0),tx('i','fresh','stake',-5000,50000,'entry1')]),
    row('ladder/slots/fresh',[{slot:1,version:1,entryId:'entry1',initialInvestedMinor:5000,escrowMinor:5000,status:'pending'}]),
    row('blt/slip-version/fresh',1),
    row('blt/slip-receipt/fresh/new',{receipt:{idempotencyKey:'new',receiptId:'r1',destination:'ladder',slot:1,stage:{slot:1,entryId:'entry1',stage:1,action:'fresh'},acknowledgedSlotVersion:1,acknowledgedVersion:1,acknowledgedDebitCoins:50,debits:{proMinor:0,ladderMinor:5000,proTxId:null,ladderTxId:'i'}}}),
    row('members/fresh',{id:'fresh',settings:{unitPct:.02},prefs:{theme:'green'}}),
    row('profile/fresh',{displayName:'Fixture',starter:{kind:'player',id:'123',team:'LAL'},starterPending:false}),
    row('ladder/history/official',{day6:{odds:1.9,result:'HIT'},day7:{result:'PENDING'}})
  ];
}
const gate=(before,after=structuredClone(before),extra={})=>checkWriterCutover({before,after,dbQueuePending:0,memoryDirty:0,pendingDbFlush:false,dbFlushError:null,scheduledLegacyRetry:false,legacyProcessesActive:0,coveredWriters:WRITER_GATES,...extra});
test('preserve legacy, manual, paid/unpaid, open and settled histories without migration mutation',()=>{
  const rows=sample(),r=gate(rows);
  assert.equal(r.ready,true);
  assert.deepEqual(r.before.counts,{accounts:4,transactions:9,slips:2,receipts:1,slots:1,legacyManual:1});
  assert.deepEqual(r.before.fingerprint,r.after.fingerprint);
  const dispute=gate(rows,structuredClone(rows),{disputedEntries:1});
  assert.equal(dispute.ready,false);assert.equal(dispute.gates.fingerprintsPreserved,true);
  assert.equal(dispute.before.errors['disputed-legacy-needs-review'],1);
  assert.equal(rows.find(r=>r.key==='blt/acct/legacy').value.balanceC,49000);
});
test('cutover blocks dirty queue, active legacy process or incomplete route coverage',()=>{
  const rows=sample();
  for(const extra of [{dbQueuePending:1},{memoryDirty:1},{pendingDbFlush:true},{dbFlushError:'legacy retry'},{scheduledLegacyRetry:true},{legacyProcessesActive:1},{coveredWriters:WRITER_GATES.slice(1)}])assert.equal(gate(rows,structuredClone(rows),extra).ready,false);
});
test('orphan month, duplicate tx, bad chain, corrupt receipt, wrong open index and changed prefs fail closed',()=>{
  const rows=sample();
  for(const mutate of [
    r=>r.find(x=>x.key==='blt/tx/legacy/'+mo).value[1].prevC=100,
    r=>r.find(x=>x.key==='blt/tx/open/'+mo).value[1].id='b',
    r=>r.push(row('blt/tx/legacy/2025-01',[])),
    r=>r.find(x=>x.key==='blt/slip-receipt/fresh/new').value.receipt.debits.ladderMinor=1000,
    r=>r.find(x=>x.key==='blt/open').value[0].slipId='missing',
    r=>r.push(row('blt/slip-receipt/legacy/old',{receipt:{receiptId:'old',idempotencyKey:'old'}})),
    r=>r.find(x=>x.key==='members/fresh').value.prefs.theme='red',
    r=>r.find(x=>x.key==='profile/fresh').value.starter.id='999'
  ]){const changed=structuredClone(rows);mutate(changed);assert.equal(gate(rows,changed).ready,false)}
  assert.equal(protectedSnapshotFingerprint(rows).hash,protectedSnapshotFingerprint([...rows].reverse()).hash);
});


test('a same debit cannot fund multiple receipts or a different slot; every slot opening must match one durable receipt',()=>{
  for(const mutate of [
    r=>{const dup=structuredClone(r.find(x=>x.key==='blt/slip-receipt/fresh/new'));dup.key='blt/slip-receipt/fresh/new2';dup.value.receipt.idempotencyKey='new2';dup.value.receipt.receiptId='r2';r.push(dup)},
    r=>r.find(x=>x.key==='ladder/slots/fresh').value[0].entryId='orphan',
    r=>r.find(x=>x.key==='ladder/slots/fresh').value[0].initialInvestedMinor=10000,
    r=>r.splice(r.findIndex(x=>x.key==='blt/slip-receipt/fresh/new'),1),
    r=>r.find(x=>x.key==='blt/slip-receipt/fresh/new').value.receipt.stage.entryId='wrong',
    r=>r.find(x=>x.key==='blt/slip-receipt/fresh/new').value.receipt.destination='pro'
  ]){const rows=sample();mutate(rows);assert.equal(gate(rows).ready,false)}
});

test('Level10 virtual completion credit must link its exact run and receipt, otherwise cutover blocks',()=>{
 const r=sample(),a=r.find(x=>x.key==='blt/acct/fresh').value,j=r.find(x=>x.key==='blt/tx/fresh/'+mo).value,slot=r.find(x=>x.key==='ladder/slots/fresh').value[0];
 a.balanceC=55000;j.push(tx('release','fresh','ladder-release',10000,45000,'entry1'));
 Object.assign(slot,{status:'released',version:11,lastCompletedLevel:10,escrowMinor:0,settledBalanceMinor:10000,releasedMinor:10000,releaseReceiptId:'virtual-release:entry1',releaseTxId:'release'});
 r.find(x=>x.key==='blt/slip-version/fresh').value=12;
 r.push(row('blt/ladder-release-receipt/fresh/entry1',{receipt:{virtualOnly:true,entryId:'entry1',slot:1,reason:'completion',releasedMinor:10000,receiptId:'virtual-release:entry1',txId:'release',acknowledgedVersion:12,acknowledgedSlotVersion:11}}));
 assert.equal(gate(r).ready,true);
 for(const corrupt of [rows=>rows.pop(),rows=>rows.at(-1).value.receipt.reason='after-four',rows=>rows.at(-1).value.receipt.releasedMinor=10001,rows=>rows.find(x=>x.key==='ladder/slots/fresh').value[0].lastCompletedLevel=4]){
   const b=structuredClone(r);corrupt(b);assert.equal(gate(b).ready,false);
 }
});
