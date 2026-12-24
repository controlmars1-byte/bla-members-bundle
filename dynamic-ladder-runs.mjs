// Offline dynamic Ladder contract. No production mount. Same single KV ledger,
// same native atomic posting and receipt functions; run count is not a stake rule.
import {commitIntegratedVirtualSlip} from './integrated-virtual-slip.mjs';
import {commitFreshTiffanyEntry} from './fresh-tiffany-ladder-entry.mjs';
const need=(v,m)=>{if(!v)throw Error(m)};
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_.:@-]{1,160}$/.test(v);
const int=v=>Number.isSafeInteger(v)&&v>=0;
const active=r=>!r.complete&&['pending','ready'].includes(r.status)&&r.escrowMinor>0;
function validRows(rows){
 need(Array.isArray(rows)&&rows.every(r=>id(r.entryId)&&int(r.slot)&&r.slot>0&&int(r.version)&&r.version>0)&&new Set(rows.map(r=>r.slot)).size===rows.length&&new Set(rows.map(r=>r.entryId)).size===rows.length,'Reconcile runs');
 return rows;
}
export function listDynamicActiveRuns(rows,{afterSlot=0}={}){
 need(int(afterSlot),'Invalid cursor');
 const all=validRows(rows).filter(active).sort((a,b)=>a.slot-b.slot);
 const window=all.filter(r=>r.slot>afterSlot).slice(0,11),items=window.slice(0,10);
 return {totalActive:all.length,items,nextCursor:window.length>10?items.at(-1).slot:null};
}
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const fp=v=>JSON.stringify(canonical(v));
const chooseSlot=rows=>{let max=0;for(const r of rows)max=Math.max(max,r.slot);need(max<Number.MAX_SAFE_INTEGER,'Run identity exhausted');return max+1};
async function accountGate(ctx,uow){
 const a=await uow.get('blt/acct/'+ctx.uid),mode=await uow.get('blt/atomic-writer-mode');
 need(mode?.mode==='atomic-fixture-v2'&&a?.uid===ctx.uid&&!a.frozen&&int(a.balanceC)&&await ctx.authorizeAccount({uow,uid:ctx.uid,account:a}),'Virtual run account unavailable');
}
function keys(uid,key){return {rk:'ladder/run-intent/'+uid+'/'+key,vk:'blt/slip-version/'+uid,sk:'ladder/slots/'+uid,slipReceipt:'blt/slip-receipt/'+uid+'/'+key}}
export async function commitDynamicRun(request,ctx){
 // Trusted context owns authenticated uid, clock, provider quote resolver and source policy.
 const {uid,transaction}=ctx,{kind,expectedVersion,idempotencyKey}=request;
 need(id(uid)&&id(idempotencyKey)&&int(expectedVersion)&&['start-slip','join-tiffany','rollover'].includes(kind),'Invalid run request');
 need(kind==='rollover'?id(request.entryId)&&int(request.slot)&&request.slot>0&&int(request.expectedSlotVersion)&&request.expectedSlotVersion>0:request.entryId===null&&request.slot===null&&request.expectedSlotVersion===0,'Invalid run identity');
 const fingerprint=fp(request),{rk,vk,sk,slipReceipt}=keys(uid,idempotencyKey);
 return transaction(async uow=>{
   await accountGate(ctx,uow);
   const prior=await uow.get(rk);if(prior){need(prior.fingerprint===fingerprint,'Changed run intent');const base=await uow.get(slipReceipt);need(base?.receipt?.receiptId===prior.receipt.receiptId,'Reconcile run receipt');return prior.receipt}
   need(!(await uow.get(slipReceipt))&&!(await uow.get('ladder/source-receipt/'+uid+'/'+idempotencyKey)),'Request key already used');
   need((await uow.get(vk,0))===expectedVersion,'Refresh wallet');
   const rows=validRows(await uow.get(sk,()=>[])),existing=kind==='rollover'?rows.find(r=>r.entryId===request.entryId&&r.slot===request.slot):null;
   if(kind==='rollover')need(existing&&active(existing)&&existing.version===request.expectedSlotVersion&&existing.status==='ready'&&!existing.pending,'Review selected active run');
   const slot=existing?.slot??chooseSlot(rows);
   const common={...ctx,dynamicRuns:true,transaction:work=>work(uow)};
   let receipt;
   if(kind==='join-tiffany'){
     receipt=await commitFreshTiffanyEntry({slot,startCoins:request.startCoins,idempotencyKey,expectedVersion,expectedSlotVersion:0,source:'tiffany_ai'},common);
   }else{
     need(request.slip&&['ladder','both'].includes(request.slip.destination),'Choose Ladder destination');
     // Source checks use the canonical trusted quote, never the client claims.
     if(existing){need(typeof ctx.validateRunSelection==='function','Verified run source unavailable');common.resolveQuote=async args=>{
       const q=await ctx.resolveQuote(args);need(await ctx.validateRunSelection({uow,uid,entry:existing,quote:q}),'Run source selection changed');return q;
     }};
     const payload={...request.slip,slot,expectedVersion,expectedSlotVersion:existing?.version??0,idempotencyKey,ladderAction:existing?'stage':'fresh',ladderEntryCoins:existing?null:request.startCoins};
     receipt=await commitIntegratedVirtualSlip(payload,common);
   }
   need(receipt?.stage?.entryId&&receipt.stage.slot===slot,'Missing durable run receipt');
   uow.put(rk,{fingerprint,receipt});return receipt;
 });
}
export async function changeDynamicFutureSource(request,ctx){
 const {uid,transaction,clock}=ctx,{entryId,slot,expectedVersion,expectedSlotVersion,idempotencyKey,source}=request;
 need(id(uid)&&id(entryId)&&id(idempotencyKey)&&int(slot)&&slot>0&&int(expectedVersion)&&int(expectedSlotVersion)&&source&&['self','tiffany_ai','top20','review'].includes(source.kind),'Invalid future source intent');
 const {vk,sk,slipReceipt}=keys(uid,idempotencyKey),rk='ladder/source-receipt/'+uid+'/'+idempotencyKey,fingerprint=fp(request);
 return transaction(async uow=>{
   await accountGate(ctx,uow);
   const prior=await uow.get(rk);if(prior){need(prior.fingerprint===fingerprint,'Changed source intent');return prior.receipt}
   need(!(await uow.get(slipReceipt))&&!(await uow.get('ladder/run-intent/'+uid+'/'+idempotencyKey)),'Request key already used');
   need((await uow.get(vk,0))===expectedVersion&&expectedVersion<Number.MAX_SAFE_INTEGER,'Refresh wallet');
   const rows=validRows(await uow.get(sk,()=>[])),entry=rows.find(r=>r.entryId===entryId&&r.slot===slot);
   // An already accepted pending leg is immutable; do not invalidate its settlement version.
   need(entry&&active(entry)&&entry.version===expectedSlotVersion&&expectedSlotVersion<Number.MAX_SAFE_INTEGER&&!entry.pending&&(!entry.legs||entry.legs.length===0),'Accepted or settled run cannot be replaced');
   need(typeof ctx.resolveFutureSource==='function','Trusted source verification unavailable');
   const canonicalSource=await ctx.resolveFutureSource({uow,uid,source,entry,now:clock()});
   need(canonicalSource?.kind===source.kind&&canonicalSource.verified===true&&id(canonicalSource.id)&&canonicalSource.id===source.id,'Future source ineligible');
   const next={...entry,version:entry.version+1,nextSource:{kind:canonicalSource.kind,id:canonicalSource.id}};
   // Fresh waiting Tiffany entry can become eligible to review the member's
   // next selection; existing escrow/history never changes.
   if(entry.waitingFor&&source.kind!=='tiffany_ai'){next.waitingFor=null;next.status='ready';next.source=source.kind;next.eligibleSlateId=null;next.eligibleSlateTipAt=null}
   rows[rows.indexOf(entry)]=next;uow.put(sk,rows);uow.put(vk,expectedVersion+1);
   const receipt={ok:true,serverCommitted:true,idempotencyKey,entryId,slot,acknowledgedVersion:expectedVersion+1,acknowledgedSlotVersion:next.version,source:next.nextSource,acknowledgedDebitCoins:0};
   uow.put(rk,{fingerprint,receipt});return receipt;
 });
}
