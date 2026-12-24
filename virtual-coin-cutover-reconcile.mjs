// Read-only staged reconciliation and cutover acceptance gate.
// Inputs must be copied from an authorized disposable snapshot, never live
// account writes. Outputs contain counts and hashes, not user IDs/records.
import {createHash} from 'node:crypto';
const int=x=>Number.isSafeInteger(x);
const protectedKey=k=>/^(blt\/|ladder\/|rocket\/|props\/picks\/|members\/|members$|profile\/|whop\/topup-payments$)/.test(k);
function canonical(v){
  if(Array.isArray(v))return v.map(canonical);
  if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));
  return v;
}
const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
export function protectedSnapshotFingerprint(rows){
  if(!Array.isArray(rows)||rows.some(r=>typeof r?.key!=='string')||new Set(rows.map(r=>r.key)).size!==rows.length)throw Error('Invalid snapshot');
  const protectedRows=rows.filter(r=>protectedKey(r.key)).sort((a,b)=>a.key.localeCompare(b.key));
  return {keyCount:protectedRows.length,hash:digest(protectedRows.map(r=>[r.key,r.value]))};
}
export const WRITER_GATES=Object.freeze([
  'account-open-welcome-settings','member-prefs-and-initialization','manual-tracker-and-settle',
  'legacy-pro-and-picks-settle','blt-admin-and-market','blt-post-and-void-reverse','automatic-settler',
  'ladder-follow-start-swap-cashout-refund','personal-copy-auto-slip-crowns','rocket-progress',
  'paid-topup-disabled','legacy-client-user-state-nonauthoritative','durable-projection-readers'
]);
export function reconcileCoinSnapshot(rows,{disputedEntries=0}={}){
  const fingerprint=protectedSnapshotFingerprint(rows);
  const data=new Map(rows.map(r=>[r.key,r.value]));
  const errors={};const flag=k=>errors[k]=(errors[k]||0)+1;
  let accounts=0,transactions=0,slips=0,receipts=0,slots=0,legacyManual=0;
  const knownTx=new Map(),knownSlips=new Map(),knownAccounts=new Set(),receiptIds=new Set(),receiptDebits=new Set(),knownSlots=new Map();
  for(const [k,a] of data)if(k.startsWith('blt/acct/')){
    accounts++;const uid=k.slice(9);knownAccounts.add(uid);
    if(a?.uid!==uid||!int(a.balanceC)||a.balanceC<0||!Array.isArray(a.months)||new Set(a.months).size!==a.months.length){flag('account-shape');continue}
    let current=0;const refs=new Set();
    for(const month of [...a.months].sort()){
      if(!/^\d{4}-\d{2}$/.test(month)){flag('month-shape');continue}
      const posted=data.get('blt/tx/'+uid+'/'+month);
      if(!Array.isArray(posted)){flag('month-missing');continue}
      for(const tx of posted){
        transactions++;
        if(!tx||typeof tx.id!=='string'||tx.uid!==uid||!int(tx.amountC)||!int(tx.prevC)||!int(tx.newC)||tx.newC<0||String(tx.at).slice(0,7)!==month){flag('tx-shape');continue}
        if(knownTx.has(tx.id))flag('duplicate-tx-id');else knownTx.set(tx.id,tx);
        if(tx.ref){if(refs.has(tx.ref))flag('duplicate-tx-ref');refs.add(tx.ref)}
        if(tx.prevC!==current||tx.prevC+tx.amountC!==tx.newC)flag('tx-chain');
        current=tx.newC;
      }
    }
    if(current!==a.balanceC)flag('balance-reconcile');
  }
  for(const [k,list] of data)if(k.startsWith('blt/tx/')){
    const tail=k.slice(7),i=tail.lastIndexOf('/'),uid=tail.slice(0,i),month=tail.slice(i+1),a=data.get('blt/acct/'+uid);
    if(!a||!Array.isArray(a.months)||!a.months.includes(month))flag('orphan-month');
  }
  for(const [k,list] of data)if(k.startsWith('blt/slips/')){
    const uid=k.slice(10);if(!Array.isArray(list)){flag('slip-shape');continue}
    for(const slip of list){
      slips++;if(!slip||typeof slip.id!=='string'||slip.uid!==uid||!knownAccounts.has(uid)||!int(slip.stakeC)||slip.stakeC<=0){flag('slip-shape');continue}
      if(knownSlips.has(slip.id))flag('duplicate-slip');else knownSlips.set(slip.id,slip);
      const debits=[...knownTx.values()].filter(t=>t.uid===uid&&t.slipId===slip.id&&t.type==='stake'&&t.amountC===-slip.stakeC);
      if(debits.length!==1)flag('slip-debit-reconcile');
      if(slip.status!=='open'){
        const settle=slip.settlement?.txId&&knownTx.get(slip.settlement.txId);
        if(!settle||settle.uid!==uid||settle.slipId!==slip.id||!int(slip.payoutC)||settle.amountC!==slip.payoutC)flag('settled-slip-reconcile');
      }
    }
  }
  const legacyOpen=data.get('blt/open')||[];
  if(!Array.isArray(legacyOpen))flag('open-index-shape');
  else{
    const seen=new Set();
    for(const o of legacyOpen){
      if(!o||seen.has(o.slipId)){flag('duplicate-open-index');continue}seen.add(o.slipId);
      const sl=knownSlips.get(o.slipId);
      if(!sl||sl.uid!==o.uid||sl.status!=='open'||sl.settlementMode==='atomic-pro-v2')flag('open-index-reconcile');
    }
    for(const sl of knownSlips.values())if(sl.status==='open'&&sl.settlementMode!=='atomic-pro-v2'&&!seen.has(sl.id))flag('legacy-open-missing-index');
  }
  for(const [k,v] of data)if(k.startsWith('ladder/slots/')){
    const uid=k.slice(13);
    if(!knownAccounts.has(uid)||!Array.isArray(v)||new Set(v.map(x=>x?.slot)).size!==v.length){flag('slot-shape');continue}
    for(const row of v){
      slots++;
      if(!Number.isInteger(row.slot)||row.slot<1||!Number.isSafeInteger(row.slot)||typeof row.entryId!=='string'||!int(row.version)||row.version<1||!int(row.escrowMinor)||row.escrowMinor<0||![5000,10000,20000].includes(row.initialInvestedMinor)){flag('slot-shape');continue}
      if(knownSlots.has(row.entryId)){flag('duplicate-entry-id');continue}
      const opening=[...knownTx.values()].filter(t=>t.uid===uid&&t.slipId===row.entryId&&t.type==='stake');
      if(opening.length!==1||opening[0].amountC!==-row.initialInvestedMinor)flag('slot-debit-reconcile');
      knownSlots.set(row.entryId,{uid,row,opening:opening[0]?.id});
    }
  }
  for(const [k,value] of data)if(k.startsWith('blt/slip-receipt/')){
    receipts++;const receipt=value?.receipt,tail=k.slice(17),uid=tail.slice(0,tail.lastIndexOf('/')),key=tail.slice(tail.lastIndexOf('/')+1);
    if(!receipt||receipt.idempotencyKey!==key||typeof receipt.receiptId!=='string'||receiptIds.has(receipt.receiptId)||!knownAccounts.has(uid)){flag('receipt-shape');continue}
    receiptIds.add(receipt.receiptId);
    const d=receipt.debits;
    if(!d){flag('legacy-receipt-unverified');continue}
    if(!int(d.proMinor)||!int(d.ladderMinor)||d.proMinor<0||d.ladderMinor<0||receipt.acknowledgedDebitCoins!==(d.proMinor+d.ladderMinor)/100||
       !int(receipt.acknowledgedVersion)||receipt.acknowledgedVersion>(data.get('blt/slip-version/'+uid)??0)){flag('receipt-shape');continue}
    for(const [n,txId] of [[d.proMinor,d.proTxId],[d.ladderMinor,d.ladderTxId]]){
      if(n>0&&receiptDebits.has(txId))flag('reused-receipt-debit');
      if(n>0)receiptDebits.add(txId);
      const tx=knownTx.get(txId);
      if(n===0?txId!==null:!tx||tx.uid!==uid||tx.type!=='stake'||tx.amountC!==-n)flag('receipt-debit-reconcile');
    }
    if(d.proMinor&&d.ladderMinor&&d.proTxId===d.ladderTxId)flag('duplicate-receipt-debit');
    const ptx=knownTx.get(d.proTxId),ltx=knownTx.get(d.ladderTxId),pro=receipt.destination==='pro'||receipt.destination==='both',ladder=receipt.destination==='ladder'||receipt.destination==='both';
    if(!pro&&!ladder||pro!==(d.proMinor>0)||!ladder&&d.ladderMinor!==0)flag('receipt-destination-mismatch');
    if(pro){const slip=knownSlips.get(ptx?.slipId);if(!slip||slip.uid!==uid||slip.settlementMode!=='atomic-pro-v2'||slip.stakeC!==d.proMinor||slip.pro?.key!==key)flag('pro-receipt-link');}
    if(ladder){
      const stage=receipt.stage,entry=knownSlots.get(stage?.entryId);
      if(!entry||entry.uid!==uid||entry.row.slot!==receipt.slot||stage.slot!==receipt.slot||!int(receipt.acknowledgedSlotVersion)||receipt.acknowledgedSlotVersion<1||receipt.acknowledgedSlotVersion>entry.row.version)flag('slot-receipt-link');
      else if(d.ladderMinor>0){if(stage.action!=='fresh'||stage.stage!==1||receipt.acknowledgedSlotVersion!==1||ltx?.slipId!==entry.row.entryId||entry.opening!==d.ladderTxId||d.ladderMinor!==entry.row.initialInvestedMinor)flag('slot-opening-receipt-link');}
      else if(stage.action!=='stage'||receipt.acknowledgedSlotVersion<2)flag('slot-rollover-receipt-link');
    }
  }
  const releasedTx=new Set();
  for(const [k,v] of data)if(k.startsWith('blt/ladder-release-receipt/')){
    const tail=k.slice('blt/ladder-release-receipt/'.length),i=tail.lastIndexOf('/'),uid=tail.slice(0,i),entryId=tail.slice(i+1),r=v?.receipt,slot=knownSlots.get(entryId),tx=knownTx.get(r?.txId);
    if(!r||!slot||slot.uid!==uid||r.entryId!==entryId||r.slot!==slot.row.slot||r.virtualOnly!==true||r.reason!=='completion'||slot.row.status!=='released'||slot.row.lastCompletedLevel!==10||
       slot.row.escrowMinor!==0||slot.row.releasedMinor!==r.releasedMinor||slot.row.releaseReceiptId!==r.receiptId||slot.row.releaseTxId!==r.txId||slot.row.version!==r.acknowledgedSlotVersion||
       !tx||tx.uid!==uid||tx.slipId!==entryId||tx.type!=='ladder-release'||!int(r.releasedMinor)||r.releasedMinor<=0||tx.amountC!==r.releasedMinor||r.releasedMinor!==slot.row.settledBalanceMinor||releasedTx.has(tx.id)||
       !int(r.acknowledgedVersion)||r.acknowledgedVersion>(data.get('blt/slip-version/'+uid)??0))flag('completion-release-reconcile');
    else releasedTx.add(tx.id);
  }
  for(const t of knownTx.values())if(t.type==='ladder-release'&&!releasedTx.has(t.id))flag('orphan-completion-credit');
  for(const entry of knownSlots.values()){
    if(!entry.opening||!receiptDebits.has(entry.opening))flag('slot-opening-receipt-missing');
    if(entry.row.status==='released'&&!releasedTx.has(entry.row.releaseTxId))flag('completion-receipt-missing');
  }
  for(const slip of knownSlips.values())if(slip.settlementMode==='atomic-pro-v2'){
    const debit=[...knownTx.values()].filter(t=>t.uid===slip.uid&&t.slipId===slip.id&&t.type==='stake');
    if(debit.length!==1||!receiptDebits.has(debit[0].id))flag('pro-opening-receipt-missing');
  }

  for(const [k,v] of data)if(k.startsWith('props/picks/')&&Array.isArray(v))legacyManual+=v.filter(p=>!p?.ledgerSlipId).length;
  // Externally disputed old 500→490 evidence is preserved and quarantined;
  // balance arithmetic can be internally coherent despite a wrong historical
  // denomination. Never recalculate or repair it in this acceptance routine.
  if(!int(disputedEntries)||disputedEntries<0)flag('dispute-count-invalid');
  else if(disputedEntries)flag('disputed-legacy-needs-review');
  return {ok:Object.keys(errors).length===0,fingerprint,counts:{accounts,transactions,slips,receipts,slots,legacyManual},errors};
}
export function checkWriterCutover({before,after,dbQueuePending,memoryDirty,pendingDbFlush,dbFlushError,scheduledLegacyRetry,legacyProcessesActive,coveredWriters,disputedEntries=0}){
  const initial=reconcileCoinSnapshot(before,{disputedEntries}),final=reconcileCoinSnapshot(after,{disputedEntries});
  const gates={
    fingerprintsPreserved:initial.fingerprint.hash===final.fingerprint.hash&&initial.fingerprint.keyCount===final.fingerprint.keyCount,
    ledgerReconciled:initial.ok&&final.ok,
    queuesDrained:dbQueuePending===0&&memoryDirty===0&&pendingDbFlush===false&&dbFlushError===null&&scheduledLegacyRetry===false,
    oldWritersStopped:legacyProcessesActive===0,
    writerCoverage:WRITER_GATES.every(k=>Array.isArray(coveredWriters)&&coveredWriters.includes(k))
  };
  return {ready:Object.values(gates).every(Boolean),gates,before:initial,after:final};
}

