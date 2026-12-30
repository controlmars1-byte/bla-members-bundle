// Staged server component; deliberately not mounted on any HTTP route.
// Callers must provide a new dedicated PG connection, authenticated/session-derived
// uid, and the existing bltPost + destination rules. Never accept these from HTTP.
// Not safe to enable beside legacy async write-behind writers without coordination.
const check=(ok,message)=>{if(!ok) throw new Error(message)};
const id=s=>typeof s==='string' && /^[A-Za-z0-9_.:@-]{1,160}$/.test(s);
const cents=n=>Number.isSafeInteger(n)&&n>0;
const price=n=>Number.isFinite(n)&&n>1&&n<=1000;
export async function inCoinTransaction(openConnection,work){
  const db=await openConnection();
  // openConnection owns opening the dedicated connection. Never pass the shared DB client.
  try{
    await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    const cache=new Map(),dirty=new Set();
    const uow={
      async get(k,def=null){
        if(!cache.has(k)){
          const rows=await db.query('SELECT value::text AS value FROM bla_kv WHERE key=$1 FOR UPDATE',[k]);
          cache.set(k,rows.length?JSON.parse(rows[0].value):typeof def==='function'?def():def);
        }
        return cache.get(k);
      },
      put(k,v){cache.set(k,v);dirty.add(k)}
    };
    const receipt=await work(uow);
    for(const key of [...dirty].sort()){
      await db.query('INSERT INTO bla_kv (key,value,updated_at) VALUES ($1,$2::jsonb,now()) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()',[key,JSON.stringify(cache.get(key))]);
    }
    await db.query('COMMIT');
    return receipt;
  }catch(err){
    try{await db.query('ROLLBACK')}catch{}
    throw err;
  }finally{await db.close()}
}
export async function commitCoinSlip(request,ctx){
  const {uid,transaction,resolveQuote,prepareDestination,bltPost,clock}=ctx;
  check(id(uid)&&typeof transaction==='function'&&typeof bltPost==='function'&&typeof resolveQuote==='function'&&typeof prepareDestination==='function'&&typeof clock==='function','Funding unavailable');
  const {destination,slot,idempotencyKey:key,expectedVersion:version,debitMinor,combinedQuoteId,decimalOdds,legs}=request;
  check(id(key)&&['pro','ladder','both'].includes(destination)&&Number.isSafeInteger(version)&&version>=0&&version<Number.MAX_SAFE_INTEGER&&cents(debitMinor),'Invalid funded intent');
  check(destination==='pro'?slot===null:Number.isInteger(slot)&&slot>=1&&slot<=5,'Invalid slot');
  check(Array.isArray(legs)&&[1,2].includes(legs.length)&&price(decimalOdds),'Invalid selections');
  const multi=legs.length===2;
  check(multi?id(combinedQuoteId):combinedQuoteId===null,'Invalid combined quote');
  const selected=legs.map(l=>{
    check(l&&id(l.id)&&id(l.quoteId)&&Number.isFinite(l.line)&&price(l.decimalOdds),'Invalid selection');
    return [l.id,l.quoteId,l.line,l.decimalOdds];
  });
  check(!multi||(selected[0][0]!==selected[1][0]&&selected[0][1]!==selected[1][1]),'Duplicate selection');
  const signature=JSON.stringify([destination,slot,version,debitMinor,combinedQuoteId,decimalOdds,selected]);
  const receiptKey='blt/slip-receipt/'+uid+'/'+key;
  const versionKey='blt/slip-version/'+uid;
  return transaction(async uow=>{
    // Read balance before any other shared mutable keys. A replay never makes a new stake.
    const account=await uow.get('blt/acct/'+uid);
    const old=await uow.get(receiptKey);
    if(old){check(old.signature===signature,'Idempotency key belongs to a different request');return old.receipt}
    check(account&&!account.frozen&&Number.isSafeInteger(account.balanceC)&&account.balanceC>=debitMinor,'Coins account unavailable');
    check((await uow.get(versionKey,0))===version,'Refresh wallet version');
    const quote=await resolveQuote({uow,uid,ids:selected.map(l=>l[1]),combinedQuoteId});
    check(quote&&quote.verified===true&&id(quote.source)&&Array.isArray(quote.legs)&&quote.legs.length===selected.length&&price(quote.decimalOdds)&&quote.decimalOdds===decimalOdds,'Verified price unavailable');
    check(multi?quote.combinedQuoteId===combinedQuoteId:quote.decimalOdds===selected[0][3],'Quoted price changed');
    for(const [i,l] of quote.legs.entries()){
      const s=selected[i];
      check(l&&l.id===s[0]&&l.quoteId===s[1]&&l.line===s[2]&&l.decimalOdds===s[3]&&id(l.playerId)&&id(l.eventId)&&l.open===true&&l.kind===(multi?'alt':'regular'),'Quoted selection changed');
    }
    check(!multi||quote.legs[0].playerId!==quote.legs[1].playerId,'Select two different players');
    // Trusted destination adapter uses only this transaction for all reads/writes.
    // It must compute eligibility, caps, selected slot ownership/version and debit.
    const dest=await prepareDestination({uow,uid,destination,slot,account,quote,requestedMinor:debitMinor});
    check(dest&&dest.destination===destination&&dest.slot===slot&&dest.locked===false&&cents(dest.debitMinor)&&dest.debitMinor===debitMinor&&id(dest.slipId)&&typeof dest.stage==='function','Destination or stake unavailable');
    const cutoff=Math.min(quote.expiresAt,...quote.legs.map(l=>Math.min(l.tipAt,l.expiresAt)));
    check(Number.isFinite(cutoff)&&Number.isFinite(clock())&&cutoff>clock(),'Quote expired or game locked');
    await dest.stage(uow);
    const now=clock();
    check(Number.isFinite(now)&&now<cutoff,'Quote expired or game locked');
    const tx=await bltPost(uow,uid,'stake',-debitMinor,new Date(now).toISOString(),{slipId:dest.slipId,ref:'funded:'+key,audit:{by:uid,source:'funded-slip'}});
    check(tx&&id(tx.id)&&tx.uid===uid&&tx.amountC===-debitMinor&&tx.slipId===dest.slipId,'Ledger did not acknowledge exact debit');
    const receipt={ok:true,serverCommitted:true,locked:false,receiptId:tx.id,idempotencyKey:key,destination,slot,acknowledgedVersion:version+1,acknowledgedDebitCoins:debitMinor/100};
    uow.put(versionKey,version+1);
    uow.put(receiptKey,{signature,receipt});
    return receipt;
  });
}

// First supported server destination: one regular Pro pick. The caller must supply
// an account-scoped, approved unit plan; no unit value is taken from the browser.
// Ladder, Both, and multi stay closed until their own settlement/storage exists.
export function regularProDestination({loadApprovedPlan,makeSlip,clock}){
  return async ({uow,uid,destination,slot,account,quote,requestedMinor})=>{
    check(destination==='pro'&&slot===null&&quote.legs.length===1,'Only single Pro is supported');
    const [l]=quote.legs;
    check(l.kind==='regular'&&l.settlementLeg?.playerId===l.playerId&&l.settlementLeg.gameId===l.eventId&&l.settlementLeg.lineNum===l.line&&l.settlementLeg.odds===quote.decimalOdds,'Missing settlement identity');
    const sl=l.settlementLeg;
    check(typeof sl.player==='string'&&sl.player&&typeof sl.market==='string'&&sl.market&&['over','under'].includes(sl.side),'Incomplete settlement leg');
    const cfg=await uow.get('blt/config');
    check(cfg?.enabled===true&&account?.uid===uid&&!account.frozen,'Coins unavailable');
    const plan=await loadApprovedPlan({uow,uid,account,quote,requestedMinor});
    check(plan?.eligible===true&&cents(plan.stakeMinor)&&cents(plan.capMinor)&&plan.stakeMinor<=plan.capMinor&&plan.stakeMinor<=account.balanceC&&Number.isFinite(plan.units)&&plan.units>0,'Stake outside current coin plan');
    const key='props/picks/'+uid,sk='blt/slips/'+uid;
    const picks=await uow.get(key,()=>[]),slips=await uow.get(sk,()=>[]),open=await uow.get('blt/open',()=>[]);
    // Owner policy: at most two accepted Pro slips per play day, checked in the
    // trusted current-balance plan. Pending slips retain their original stake.
    const now=clock(),slip=makeSlip(uid,[structuredClone(sl)],plan.stakeMinor,now);
    check(slip?.uid===uid&&id(slip.id)&&slip.status==='open'&&slip.stakeC===plan.stakeMinor&&slip.odds===quote.decimalOdds,'Invalid ledger slip');
    const pick={id:slip.id,ledgerSlipId:slip.id,kind:'single',player:sl.player,market:sl.market,side:sl.side,line:l.line,game:sl.game||'',odds:slip.odds,stakeMode:'units',stakeValue:plan.units,units:plan.units,stakeMinor:plan.stakeMinor,result:'PENDING',createdAt:slip.createdAt};
    return {destination,slot,locked:false,debitMinor:plan.stakeMinor,slipId:slip.id,stage:async tx=>{
      tx.put(key,[...picks,pick]);tx.put(sk,[...slips,slip]);tx.put('blt/open',[...open,{uid,slipId:slip.id,games:[l.eventId],at:slip.createdAt}]);
    }};
  };
}
