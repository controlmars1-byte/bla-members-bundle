// Staged only: authoritative Ladder attempt settlement and escrow rollover.
// No production import or automatic wallet release. Exact official final and
// immutable accepted price are mandatory; a stage never uses inherited AI history.
import {exactOfficialLegResult} from './integrated-pro-settlement.mjs';
const need=(v,m)=>{if(!v)throw Error(m)};
const int=v=>Number.isSafeInteger(v)&&v>=0;
function slotState(uow,uid){return uow.get('ladder/slots/'+uid,()=>[])}
export async function attachWaitingTiffanyPick({uid,slot,expectedVersion,expectedSlotVersion,idempotencyKey,transaction,clock,loadPublishedPick,resolveQuote,dynamicRuns=false}){
  need(typeof uid==='string'&&uid&&Number.isInteger(slot)&&slot>=1&&(dynamicRuns||slot<=5)&&Number.isSafeInteger(slot)&&int(expectedVersion)&&int(expectedSlotVersion)&&
    typeof idempotencyKey==='string'&&/^[A-Za-z0-9_.:@-]{1,160}$/.test(idempotencyKey),'Invalid slot intent');
  const fingerprint=JSON.stringify(['attach-tiffany',slot,expectedVersion,expectedSlotVersion,idempotencyKey]);
  return transaction(async uow=>{
    const mode=await uow.get('blt/atomic-writer-mode'),account=await uow.get('blt/acct/'+uid),vk='blt/slip-version/'+uid,sk='ladder/slots/'+uid;
    need(mode?.mode==='atomic-fixture-v2'&&account?.uid===uid&&!account.frozen,'Virtual entry unavailable');
    const rk='blt/slip-receipt/'+uid+'/'+idempotencyKey;
    const prior=await uow.get(rk);
    if(prior){need(prior.fingerprint===fingerprint,'Request key reused');return prior.receipt}
    need((await uow.get(vk,0))===expectedVersion,'Refresh wallet');
    const slots=await slotState(uow,uid),entry=slots.find(x=>x.slot===slot);
    need(entry?.source==='tiffany_ai'&&entry.version===expectedSlotVersion&&entry.status==='pending'&&entry.waitingFor&&
      entry.stage===1&&entry.lastCompletedLevel===0&&Array.isArray(entry.legs)&&entry.legs.length===0&&int(entry.escrowMinor)&&entry.escrowMinor>0,'Not a waiting fresh entry');
    const now=clock(),p=await loadPublishedPick({uow,entryId:entry.entryId,enteredAt:entry.enteredAt});
    // The published pick is server-authorized and tied to a verified complete
    // official slate. Already-started slate or unknown first tip is never copied.
    if(!p||p.source!=='tiffany_ai'||p.status!=='PENDING'||p.scheduleVerified!==true||p.scheduleComplete!==true||
       typeof p.slateId!=='string'||!Number.isFinite(p.earliestTipAt)||p.earliestTipAt<=Math.max(entry.enteredAt,now)||
       !Array.isArray(p.selections)||![1,2].includes(p.selections.length))return {ok:false,waiting:true};
    const q=await resolveQuote({uow,uid,quoteIds:p.selections.map(x=>x.quoteId),selectionIds:p.selections.map(x=>x.id),combinedQuoteId:p.combinedQuoteId??null});
    if(!q?.verified||!Array.isArray(q.legs)||q.legs.length!==p.selections.length||!Number.isFinite(q.decimalOdds)||q.decimalOdds<1.5||
       q.combinedQuoteId!==(p.combinedQuoteId??null)||q.decimalOdds!==p.decimalOdds)return {ok:false,waiting:true};
    if(q.legs.some((l,i)=>l.open!==true||l.id!==p.selections[i].id||l.quoteId!==p.selections[i].quoteId||
      l.line!==p.selections[i].line||l.decimalOdds!==p.selections[i].decimalOdds||
      !/^\d{10}$/.test(String(l.gameId))||!/^\d+$/.test(String(l.playerId))||
      l.kind!==(q.legs.length===1?'regular':'alt')||!Array.isArray(p.officialGameIds)||!p.officialGameIds.includes(l.gameId)))return {ok:false,waiting:true};
    if(q.legs.length===2&&(!q.combinedQuoteId||q.legs[0].playerId===q.legs[1].playerId||q.legs[0].quoteId===q.legs[1].quoteId))return {ok:false,waiting:true};
    const cutoff=Math.min(p.earliestTipAt,q.expiresAt,...q.legs.map(l=>Math.min(l.tipAt,l.expiresAt)));
    if(!Number.isFinite(cutoff)||clock()>=cutoff)return {ok:false,waiting:true};
    Object.assign(entry,{version:entry.version+1,waitingFor:null,eligibleSlateId:p.slateId,eligibleSlateTipAt:p.earliestTipAt,
      legs:q.legs,decimalOdds:q.decimalOdds,combinedQuoteId:q.combinedQuoteId,pending:{stage:1,status:'PENDING',quoteId:q.combinedQuoteId??q.legs[0].quoteId,quoteVerified:true,decimalOdds:q.decimalOdds,stakeMinor:entry.escrowMinor}});
    uow.put(sk,slots);uow.put(vk,expectedVersion+1);
    const receipt={ok:true,serverCommitted:true,locked:false,receiptId:'attach:'+entry.entryId+':'+entry.version,idempotencyKey,destination:'ladder',slot,
      acknowledgedVersion:expectedVersion+1,acknowledgedSlotVersion:entry.version,acknowledgedDebitCoins:0,
      debits:{proMinor:0,ladderMinor:0,proTxId:null,ladderTxId:null},stage:{slot,entryId:entry.entryId,stage:1,action:'stage',stakeMinor:entry.escrowMinor}};
    uow.put(rk,{fingerprint,receipt});return receipt;
  });
}
export async function settleLadderAttempt({uid,slot,entryId,attemptVersion,transaction,clock,loadOfficialFinal,dynamicRuns=false}){
  need(typeof uid==='string'&&uid&&Number.isInteger(slot)&&slot>=1&&(dynamicRuns||slot<=5)&&Number.isSafeInteger(slot)&&typeof entryId==='string'&&entryId&&int(attemptVersion),'Missing Ladder attempt');
  return transaction(async uow=>{
    const mode=await uow.get('blt/atomic-writer-mode'),account=await uow.get('blt/acct/'+uid),sk='ladder/slots/'+uid,vk='blt/slip-version/'+uid;
    need(mode?.mode==='atomic-fixture-v2'&&account?.uid===uid,'Authoritative ledger unavailable');
    const slots=await slotState(uow,uid),entry=slots.find(x=>x.slot===slot&&x.entryId===entryId);
    need(entry,'Reconcile Ladder entry');
    const rk='blt/ladder-stage-settlement/'+uid+'/'+entryId+'/'+attemptVersion,old=await uow.get(rk);
    if(old)return old;
    need(entry.version===attemptVersion&&entry.status==='pending'&&!entry.waitingFor&&Array.isArray(entry.legs)&&[1,2].includes(entry.legs.length)&&
      int(entry.escrowMinor)&&entry.escrowMinor>0&&entry.stakeMinor===entry.escrowMinor&&int(entry.lastCompletedLevel)&&entry.stage===entry.lastCompletedLevel+1,'Ladder attempt not eligible');
    const results=[];
    for(const leg of entry.legs){
      const raw=await loadOfficialFinal({uow,gameId:leg.gameId});
      if(raw?.source!=='NBA:official-boxscore'||raw.verified!==true)return {settled:false,reason:'Official final unavailable'};
      const r=exactOfficialLegResult(leg,raw.box);if(!r)return {settled:false,reason:'Exact final evidence missing'};results.push(r);
    }
    let outcome,escrow;
    if(results.some(r=>r.result==='LOST')){outcome='LOSS';escrow=0}
    else if(results.every(r=>r.result==='VOID')){outcome='VOID';escrow=entry.stakeMinor}
    else if(results.every(r=>r.result==='WON')){
      if(!Number.isFinite(entry.decimalOdds)||entry.decimalOdds<=1||entry.legs.length===2&&!entry.combinedQuoteId)return {settled:false,reason:'Accepted price missing'};
      outcome='HIT';escrow=Math.round(entry.stakeMinor*entry.decimalOdds);
    }else return {settled:false,reason:'Verified partial-void combined price unavailable'};
    need(int(escrow),'Escrow overflow');
    const receiptId='ladder:'+entryId+':'+attemptVersion,settledAt=new Date(clock()).toISOString();
    const event={receiptId,stage:entry.stage,outcome,stakeMinor:entry.stakeMinor,returnMinor:escrow,decimalOdds:entry.decimalOdds,priceVerified:true,
      settledAt,results:entry.legs.map((l,i)=>({gameId:l.gameId,playerId:l.playerId,...results[i]}))};
    const attempts=Array.isArray(entry.settledAttempts)?entry.settledAttempts:[];
    attempts.push(event);entry.settledAttempts=attempts;
    const history=Array.isArray(entry.settledStages)?entry.settledStages:[];
    // VOID is retained in immutable attempts, but does not advance the completed
    // stage list; retrying the same level cannot duplicate a settled HIT.
    if(outcome!=='VOID'){history.push(event);entry.settledStages=history}
    if(outcome==='HIT')entry.lastCompletedLevel=entry.stage;
    entry.escrowMinor=escrow;entry.settledBalanceMinor=escrow;entry.version++;
    entry.pending=null;entry.legs=[];entry.decimalOdds=null;entry.combinedQuoteId=null;
    entry.status=outcome==='LOSS'?'lost':entry.lastCompletedLevel===10?'completed_pending_release':'ready';
    entry.complete=entry.status==='lost'||entry.lastCompletedLevel===10;
    entry.cashoutEligible=entry.lastCompletedLevel>=4&&escrow>0;
    const version=await uow.get(vk,0);need(int(version)&&version<Number.MAX_SAFE_INTEGER,'Wallet version invalid');
    uow.put(sk,slots);uow.put(vk,version+1);
    // Settlement only changes this entry's reserved escrow, NOT wallet balance.
    // Cashout/completion release remains a distinct idempotent transaction gate.
    const receipt={settled:true,receiptId,entryId,slot,stage:event.stage,outcome,stakeMinor:event.stakeMinor,escrowMinor:escrow,
      acknowledgedVersion:version+1,acknowledgedSlotVersion:entry.version,lastCompletedLevel:entry.lastCompletedLevel,cashoutEligible:entry.cashoutEligible};
    uow.put(rk,receipt);return receipt;
  });
}

