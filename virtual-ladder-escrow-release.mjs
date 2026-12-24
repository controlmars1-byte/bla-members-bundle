// Isolated virtual-only release candidate. Never mounted. No cash, real-world
// value, redemption or payment. One existing native ledger, one durable receipt.
const need=(x,m)=>{if(!x)throw Error(m)};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:@-]{1,160}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
export async function releaseVirtualLadderEscrow(request,ctx){
 const {uid,transaction,clock,bltPost,authorizeAccount}=ctx;
 const {entryId,slot,expectedVersion,expectedSlotVersion,idempotencyKey,reason}=request;
 need(id(uid)&&id(entryId)&&id(idempotencyKey)&&int(slot)&&slot>0&&int(expectedVersion)&&int(expectedSlotVersion)&&reason==='completion','Invalid virtual escrow release');
 const fingerprint=JSON.stringify([entryId,slot,expectedVersion,expectedSlotVersion,idempotencyKey,reason]),rk='blt/ladder-release-receipt/'+uid+'/'+entryId,vk='blt/slip-version/'+uid,sk='ladder/slots/'+uid;
 return transaction(async uow=>{
   const account=await uow.get('blt/acct/'+uid),mode=await uow.get('blt/atomic-writer-mode');
   need(mode?.mode==='atomic-fixture-v2'&&account?.uid===uid&&!account.frozen&&int(account.balanceC)&&await authorizeAccount({uow,uid,account}),'Authoritative virtual wallet unavailable');
   const rows=await uow.get(sk,()=>[]),entry=rows.find(r=>r.entryId===entryId&&r.slot===slot);
   need(entry,'Run identity unavailable');
   const old=await uow.get(rk);
   if(old){need(old.fingerprint===fingerprint&&entry.status==='released'&&entry.releaseReceiptId===old.receipt.receiptId&&entry.escrowMinor===0,'Run already released or reconciliation required');return old.receipt}
   // Reconcile exact account/run versions and evidence; never act on a displayed projection.
   need((await uow.get(vk,0))===expectedVersion&&expectedVersion<Number.MAX_SAFE_INTEGER&&entry.version===expectedSlotVersion&&expectedSlotVersion<Number.MAX_SAFE_INTEGER,'Refresh wallet/run');
   need(entry.historyComplete===true&&entry.cashoutEligible===true&&int(entry.lastCompletedLevel)&&entry.lastCompletedLevel===10&&entry.status==='completed_pending_release'&&
     !entry.pending&&(!entry.legs||entry.legs.length===0)&&int(entry.escrowMinor)&&entry.escrowMinor>0&&entry.settledBalanceMinor===entry.escrowMinor,'Run not eligible for virtual release');
   const history=entry.settledStages,initial=entry.initialInvestedMinor;
   need(Array.isArray(history)&&history.length===entry.lastCompletedLevel&&[5000,10000,20000].includes(initial)&&entry.netPrincipalAdjustmentMinor===0,'Incomplete immutable history');
   // Verify native transaction history includes exactly one original debit.
   need(Array.isArray(account.months)&&new Set(account.months).size===account.months.length,'Wallet history unavailable');
   const opening=[];for(const m of account.months){need(/^\d{4}-\d{2}$/.test(m),'Invalid ledger month');const list=await uow.get('blt/tx/'+uid+'/'+m);need(Array.isArray(list),'Incomplete ledger history');for(const t of list)if(t.uid===uid&&t.type==='stake'&&t.slipId===entryId)opening.push(t)}
   need(opening.length===1&&opening[0].amountC===-initial,'Original escrow debit missing');
   let amount=initial;const seen=new Set(),prefix='ladder:'+entryId+':';
   for(let i=0;i<history.length;i++){
     const h=history[i],stage=i+1;
     need(h?.outcome==='HIT'&&h.stage===stage&&h.stakeMinor===amount&&h.priceVerified===true&&Number.isFinite(h.decimalOdds)&&h.decimalOdds>=1.5&&int(h.returnMinor)&&
       h.returnMinor===Math.round(amount*h.decimalOdds)&&typeof h.receiptId==='string'&&h.receiptId.startsWith(prefix)&&!seen.has(h.receiptId),'Stage history inconsistent');
     const attempt=h.receiptId.slice(prefix.length);need(/^\d+$/.test(attempt)&&int(Number(attempt)),'Stage identity unavailable');seen.add(h.receiptId);
     const r=await uow.get('blt/ladder-stage-settlement/'+uid+'/'+entryId+'/'+attempt);
     need(r?.settled===true&&r.receiptId===h.receiptId&&r.entryId===entryId&&r.slot===slot&&r.stage===stage&&r.outcome==='HIT'&&r.stakeMinor===amount&&r.escrowMinor===h.returnMinor&&r.lastCompletedLevel===stage,'Stage settlement receipt missing');
     amount=h.returnMinor;
   }
   need(amount===entry.escrowMinor&&int(account.balanceC+amount),'Escrow/history mismatch');
   const when=clock();need(Number.isFinite(when),'Trusted clock unavailable');
   const releaseId='virtual-release:'+entryId;
   const tx=await bltPost(uow,uid,'ladder-release',amount,new Date(when).toISOString(),{ref:releaseId,slipId:entryId,audit:{by:uid,source:'Virtual Ladder escrow release'}});
   need(tx&&id(tx.id)&&tx.uid===uid&&tx.slipId===entryId&&tx.amountC===amount,'Exact release credit unavailable');
   const next={...entry,status:'released',complete:true,cashoutEligible:false,escrowMinor:0,version:entry.version+1,releasedMinor:amount,releaseReceiptId:releaseId,releaseTxId:tx.id};
   rows[rows.indexOf(entry)]=next;uow.put(sk,rows);uow.put(vk,expectedVersion+1);
   const receipt={ok:true,serverCommitted:true,virtualOnly:true,receiptId:releaseId,idempotencyKey,entryId,slot,reason,releasedMinor:amount,txId:tx.id,acknowledgedVersion:expectedVersion+1,acknowledgedSlotVersion:next.version};
   uow.put(rk,{fingerprint,receipt});return receipt;
 });
}
