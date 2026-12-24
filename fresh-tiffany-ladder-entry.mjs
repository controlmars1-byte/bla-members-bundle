// Staged new Tiffany Ladder entry only. No production route imports this.
// Joining reserves exact virtual Coins even while no new eligible pick exists.
// An entry has no inherited official day/price, only its own Level 1 + escrow.
const need=(v,m)=>{if(!v)throw Error(m)};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:@-]{1,160}$/.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
export function nextEligibleTiffanySlate({slates,enteredAt,now}){
  if(!Array.isArray(slates)||!Number.isFinite(enteredAt)||!Number.isFinite(now))return null;
  const cutoff=Math.max(enteredAt,now);
  // All games and exact source slate identity must be authoritative, not a
  // Melbourne midnight/date heuristic. If completeness unknown, fail closed.
  const good=[];
  for(const slate of slates){
    if(!slate||!id(slate.slateId)||slate.scheduleVerified!==true||slate.scheduleComplete!==true||!Array.isArray(slate.games)||!slate.games.length)continue;
    if(new Set(slate.games.map(g=>g?.gameId)).size!==slate.games.length||
       slate.games.some(g=>!g||!/^\d{10}$/.test(String(g.gameId))||g.status!=='scheduled'||!Number.isFinite(g.tipAt)||g.tipAt<=cutoff))continue;
    const earliest=Math.min(...slate.games.map(g=>g.tipAt));
    good.push({slateId:slate.slateId,earliestTipAt:earliest});
  }
  good.sort((a,b)=>a.earliestTipAt-b.earliestTipAt||a.slateId.localeCompare(b.slateId));
  if(good.length>1&&good[0].earliestTipAt===good[1].earliestTipAt)return null;
  return good[0]||null;
}
export async function commitFreshTiffanyEntry(request,context){
  const {uid,transaction,clock,bltPost,makeId,authorizeAccount,loadUpcomingSlates,dynamicRuns=false}=context;
  const {slot,startCoins,idempotencyKey,expectedVersion,expectedSlotVersion,source}=request;
  need(id(uid)&&id(idempotencyKey)&&source==='tiffany_ai'&&Number.isInteger(slot)&&slot>=1&&(dynamicRuns||slot<=5)&&Number.isSafeInteger(slot)&&[50,100,200].includes(startCoins)&&integer(expectedVersion)&&expectedVersion<Number.MAX_SAFE_INTEGER&&expectedSlotVersion===0,'Invalid fresh Ladder entry');
  need(typeof transaction==='function'&&typeof clock==='function'&&typeof authorizeAccount==='function'&&typeof bltPost==='function'&&typeof makeId==='function'&&typeof loadUpcomingSlates==='function','Ladder entry unavailable');
  const fingerprint=JSON.stringify(['fresh-tiffany',slot,startCoins,idempotencyKey,expectedVersion,expectedSlotVersion,source]);
  const rk='blt/slip-receipt/'+uid+'/'+idempotencyKey,vk='blt/slip-version/'+uid,sk='ladder/slots/'+uid;
  return transaction(async uow=>{
    const account=await uow.get('blt/acct/'+uid);
    need(account&&account.uid===uid&&!account.frozen&&integer(account.balanceC)&&await authorizeAccount({uow,uid,account}),'Virtual Coin account unavailable');
    const replay=await uow.get(rk);
    if(replay){need(replay.fingerprint===fingerprint,'Request key already used');return replay.receipt}
    need((await uow.get(vk,0))===expectedVersion,'Refresh wallet');
    const slots=await uow.get(sk,()=>[]);
    need(Array.isArray(slots)&&(dynamicRuns||slots.length<5)&&!slots.some(x=>x.slot===slot),'Slot unavailable');
    const stakeMinor=startCoins*100;
    need(account.balanceC>=stakeMinor,'Not enough virtual Coins for exact entry');
    const enteredAt=clock();need(Number.isFinite(enteredAt),'Entry timestamp unavailable');
    // Feed outage does not fabricate a pick or prevent a valid waiting join.
    // On feed failure keep nullable candidate, not a stale slate.
    let candidate=null;
    try{candidate=nextEligibleTiffanySlate({slates:await loadUpcomingSlates({uow,uid}),enteredAt,now:clock()})}catch{}
    const entryId=makeId(),receiptId=makeId();
    need(id(entryId)&&id(receiptId),'Receipt unavailable');
    const tx=await bltPost(uow,uid,'stake',-stakeMinor,new Date(enteredAt).toISOString(),{ref:'fresh-tiffany:'+idempotencyKey,slipId:entryId,audit:{by:uid,source:'Ladder Challenge'}});
    need(tx&&id(tx.id)&&tx.uid===uid&&tx.amountC===-stakeMinor&&tx.slipId===entryId,'Exact entry debit unavailable');
    // Initial personal escrow is not profit. No global official Day 6/7
    // state, historical price, leg, settlement or leaderboard is altered.
    const stage={slot,entryId,version:1,stage:1,source,enteredAt,action:'fresh',stakeMinor,escrowMinor:stakeMinor,initialInvestedMinor:stakeMinor,
      settledBalanceMinor:stakeMinor,netPrincipalAdjustmentMinor:0,lastCompletedLevel:0,historyComplete:true,settledStages:[],complete:false,
      status:'pending',waitingFor:'Tiffany’s picks',eligibleSlateId:candidate?.slateId||null,eligibleSlateTipAt:candidate?.earliestTipAt||null,
      legs:[],decimalOdds:null,pending:null};
    slots.push(stage);uow.put(sk,slots);
    const receipt={ok:true,serverCommitted:true,locked:false,receiptId,idempotencyKey,destination:'ladder',slot,acknowledgedVersion:expectedVersion+1,acknowledgedSlotVersion:1,acknowledgedDebitCoins:stakeMinor/100,
      debits:{proMinor:0,ladderMinor:stakeMinor,proTxId:null,ladderTxId:tx.id},
      stage:{slot,entryId,stage:1,action:'fresh',stakeMinor,status:'pending',waitingFor:stage.waitingFor,eligibleSlateId:stage.eligibleSlateId}};
    uow.put(vk,expectedVersion+1);uow.put(rk,{fingerprint,receipt});
    return receipt;
  });
}

// Staged native auth wrapper, no live mount. Source/amount/slot/version are
// the only accepted browser values. No caller can submit a historical pick.
export function createAuthenticatedFreshTiffanyAdapter(deps){
  const {sameOrigin,userFrom,entitled,ready,transaction,clock,bltPost,makeId,loadUpcomingSlates}=deps;
  const json=(status,value)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
  const allowed=new Set(['slot','startCoins','idempotencyKey','expectedVersion','expectedSlotVersion','source']);
  return async req=>{
    if(req.method!=='POST')return json(405,{error:'POST only'});
    if(!sameOrigin(req))return json(403,{error:'Origin not allowed'});
    const member=await userFrom(req);
    if(!member?.id||!member.roles?.includes('member'))return json(401,{error:'Member sign-in required'});
    if(!await entitled(member))return json(403,{error:'Active membership required'});
    if(!await ready())return json(503,{error:'Authoritative Ladder entry unavailable'});
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return json(415,{error:'JSON required'});
    try{
      const raw=await req.text();if(raw.length>2000)return json(413,{error:'Request too large'});
      const v=JSON.parse(raw);
      if(!v||Array.isArray(v)||Object.keys(v).some(k=>!allowed.has(k)))return json(400,{error:'Only fresh Ladder entry fields allowed'});
      const r=await commitFreshTiffanyEntry(v,{uid:member.id,transaction,clock,bltPost,makeId,loadUpcomingSlates,authorizeAccount:async({uow,uid,account})=>{
        const mode=await uow.get('blt/atomic-writer-mode'),cfg=await uow.get('blt/config'),m=await uow.get('members/'+uid);
        return mode?.mode==='atomic-fixture-v2'&&cfg?.enabled===true&&account.linked===true&&m?.id===uid;
      }});
      return json(200,r);
    }catch{return json(409,{error:'No Ladder receipt. Refresh before retrying with the same key.'})}
  }
}

