// Draft-only 10% daily virtual exposure gate. Latest owner allows unlimited
// pick count, but aggregate maximum 10%. Denominator, Ladder inclusion and
// VOID treatment are unresolved: never silently choose a production default.
const integer=n=>Number.isSafeInteger(n)&&n>=0;
const validTime=x=>typeof x==='string'&&Number.isFinite(Date.parse(x));
export function dailyExposureDecision({policy,currentSettledMinor,openingSettledMinor,dayStartMs,now,accepted,proMinor,ladderMinor}={}){
  if(policy?.verified!==true||!['opening-settled','current-settled'].includes(policy.denominator)||
      !['pro-only','pro-and-fresh-ladder'].includes(policy.scope)||!['retain-accepted','exclude-verified-void'].includes(policy.voidTreatment))return {eligible:false,reason:'Daily policy confirmation required'};
  const balance=policy.denominator==='opening-settled'?openingSettledMinor:currentSettledMinor;
  if(!integer(balance)||!integer(currentSettledMinor)||!integer(proMinor)||!integer(ladderMinor)||!Number.isFinite(dayStartMs)||!Number.isFinite(now)||dayStartMs>now||!Array.isArray(accepted))return {eligible:false,reason:'Authoritative daily balance or history unavailable'};
  const capMinor=Number(BigInt(balance)/10n);
  const receipts=new Set();let usedMinor=0,acceptedCount=0;
  for(const x of accepted){
    if(!x||typeof x.receiptId!=='string'||!x.receiptId||!validTime(x.acceptedAt)||!integer(x.proMinor)||!integer(x.ladderMinor)||!['PENDING','HIT','LOSS','VOID'].includes(x.outcome))return {eligible:false,reason:'Accepted exposure needs reconciliation'};
    if(receipts.has(x.receiptId))return {eligible:false,reason:'Duplicate accepted receipt'};
    receipts.add(x.receiptId);
    const at=Date.parse(x.acceptedAt);
    if(at<dayStartMs)continue;
    if(at>now)return {eligible:false,reason:'Future exposure record'};
    if(x.outcome==='VOID'&&policy.voidTreatment==='exclude-verified-void'){
      if(x.voidVerified!==true)return {eligible:false,reason:'Unverified VOID treatment'};
      continue;
    }
    const amount=x.proMinor+(policy.scope==='pro-and-fresh-ladder'?x.ladderMinor:0);
    if(amount>0){usedMinor+=amount;acceptedCount++}
  }
  const nextMinor=proMinor+(policy.scope==='pro-and-fresh-ladder'?ladderMinor:0);
  if(!integer(usedMinor)||!integer(nextMinor))return {eligible:false,reason:'Exposure overflow'};
  if(proMinor+ladderMinor>currentSettledMinor)return {eligible:false,reason:'Insufficient settled virtual balance'};
  const remainingMinor=Math.max(0,capMinor-usedMinor);
  return {eligible:nextMinor<=remainingMinor,capMinor,usedMinor,nextMinor,remainingMinor,acceptedCount,
    reason:nextMinor<=remainingMinor?null:'Daily 10% aggregate maximum exceeded'};
}
// The server must invoke the gate under the SAME wallet transaction after
// idempotency replay detection and before either debit or slot write.
// No production route imports this module until policy terms are approved.

export const CONFIRMED_PRO_DAILY_POLICY=Object.freeze({verified:true,denominator:'opening-settled',scope:'pro-only',voidTreatment:'retain-accepted'});
// Current owner rule: fixed opening settled balance, no daily pick-count cap,
// all accepted Pro stake amounts count, even after win/refund/VOID. Ladder
// escrow stays separate. Accounting day must come from existing site clock.
export async function readProDailyLedger({uow,uid,account,dayStartMs,now}){
  if(!account||account.uid!==uid||!integer(account.balanceC)||!Array.isArray(account.months)||new Set(account.months).size!==account.months.length)return null;
  let current=0,opening=0,seenStart=false;const ids=new Set(),all=[];
  for(const month of [...account.months].sort()){
    if(!/^\d{4}-\d{2}$/.test(month))return null;
    const rows=await uow.get('blt/tx/'+uid+'/'+month);
    if(!Array.isArray(rows))return null;
    for(const tx of rows){
      if(!tx||tx.uid!==uid||typeof tx.id!=='string'||ids.has(tx.id)||!Number.isSafeInteger(tx.amountC)||!integer(tx.prevC)||!integer(tx.newC)||
        tx.prevC!==current||tx.newC!==tx.prevC+tx.amountC||!validTime(tx.at)||tx.at.slice(0,7)!==month||Date.parse(tx.at)>now)return null;
      ids.add(tx.id);all.push(tx);
      const at=Date.parse(tx.at);
      if(at<dayStartMs)opening=tx.newC;
      if(tx.type==='start'){
        if(seenStart||current!==0||all.length!==1||tx.amountC<0)return null;
        seenStart=true;
        // First account opening during this day establishes that day's fixed
        // starting balance; later promo/adjust/refund cannot replenish it.
        if(at>=dayStartMs)opening=tx.newC;
      }
      current=tx.newC;
    }
  }
  if(current!==account.balanceC)return null;
  const slips=await uow.get('blt/slips/'+uid,()=>[]);
  if(!Array.isArray(slips))return null;
  const accepted=[],matched=new Set();
  for(const sl of slips.filter(x=>x?.pro)){
    if(sl.uid!==uid||!integer(sl.stakeC)||sl.stakeC<=0||!validTime(sl.createdAt)||typeof sl.id!=='string')return null;
    const debits=all.filter(t=>t.type==='stake'&&t.slipId===sl.id);
    if(debits.length!==1||debits[0].amountC!==-sl.stakeC||matched.has(debits[0].id)||debits[0].at!==sl.createdAt)return null;
    matched.add(debits[0].id);
    accepted.push({receiptId:debits[0].id,acceptedAt:debits[0].at,proMinor:sl.stakeC,ladderMinor:0,
      outcome:sl.status==='won'?'HIT':sl.status==='lost'?'LOSS':sl.status==='void'?'VOID':'PENDING'});
  }
  if(all.some(t=>t.type==='stake'&&t.audit?.source==='Pro Bettor'&&!matched.has(t.id)))return null;
  return {openingSettledMinor:opening,accepted};
}
export async function confirmedProDailyGate({uow,uid,account,proMinor,ladderMinor,dayStartMs,now}){
  const history=await readProDailyLedger({uow,uid,account,dayStartMs,now});
  if(!history)return {eligible:false,reason:'Authoritative daily ledger history unavailable'};
  return dailyExposureDecision({policy:CONFIRMED_PRO_DAILY_POLICY,currentSettledMinor:account.balanceC,
    openingSettledMinor:history.openingSettledMinor,dayStartMs,now,accepted:history.accepted,proMinor,ladderMinor});
}
