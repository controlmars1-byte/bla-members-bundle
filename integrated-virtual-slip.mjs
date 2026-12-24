// Staged server-only integration candidate. No production route imports it.
// Only a trusted authenticated server can inject quote, probability and transaction
// adapters. Never use caller-supplied balances, prices, identities or probabilities.
import {regularPropUnitPlan} from './regular-prop-unit-plan.mjs';
const need=(v,m)=>{if(!v)throw Error(m)};
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_.:@-]{1,160}$/.test(v);
const integer=v=>Number.isSafeInteger(v)&&v>=0;
const decimal=v=>Number.isFinite(v)&&v>1&&v<=1000;
const unit100=x=>Number.isFinite(x)&&x>0&&x<=2&&Math.abs(Math.round(x*100)-x*100)<1e-7?Math.round(x*100):null;
const canon=(l)=>[l.gameId,l.playerId,l.market].join('|');
const identity=l=>/^\d{10}$/.test(String(l.gameId||''))&&/^\d+$/.test(String(l.playerId||''))&&['PTS','REB','AST','PRA','PA','PR','RA','STL','BLK','3PM','2PM','DD'].includes(l.market)&&['over','under'].includes(l.side);
const legStake=(balance,pct,u)=>Number(BigInt(balance)*BigInt(pct)*BigInt(u)/10000n);
function parlayPlan({account,mode,units,quote}){
  if(mode==='units'){
    const u=unit100(units);
    need(u!==null,'Parlay units must be between 0 and 2');
    return {stakeMinor:legStake(account.balanceC,account.playPct,u),units:u/100,unitPct:account.playPct,mode};
  }
  need(['kelly-full','kelly-half'].includes(mode)&&units===null,'Invalid virtual stake mode');
  const p=quote.jointProbability;
  need(quote.probabilityCalibrated===true&&id(quote.probabilitySource)&&Number.isFinite(p)&&p>0&&p<1,'Calibrated joint probability unavailable');
  const f=(p*quote.decimalOdds-1)/(quote.decimalOdds-1)*(mode==='kelly-half'?.5:1);
  need(Number.isFinite(f)&&f>0&&f<=1,'No positive virtual Kelly allocation');
  return {stakeMinor:Math.floor(account.balanceC*f),units:null,unitPct:account.playPct,mode};
}
export async function commitIntegratedVirtualSlip(request,context){
  const {uid,transaction,resolveQuote,clock,bltPost,makeId,authorizeAccount,dailyExposureGate,requireDailyExposure,dynamicRuns=false}=context;
  need(id(uid)&&typeof transaction==='function'&&typeof resolveQuote==='function'&&typeof clock==='function'&&typeof bltPost==='function'&&typeof authorizeAccount==='function'&&typeof makeId==='function','Server funding unavailable');
  const {destination,slot,expectedVersion,expectedSlotVersion,idempotencyKey:key,legs,combinedQuoteId,decimalOdds,proMode,units,ladderAction,ladderEntryCoins,expectedProDebitMinor,expectedLadderDebitMinor}=request;
  const pro=destination==='pro'||destination==='both',ladder=destination==='ladder'||destination==='both';
  need((pro||ladder)&&id(key)&&integer(expectedVersion)&&expectedVersion<Number.MAX_SAFE_INTEGER&&integer(expectedProDebitMinor)&&integer(expectedLadderDebitMinor),'Invalid intent');
  need(pro?['units','kelly-full','kelly-half'].includes(proMode):proMode===null&&units===null&&expectedProDebitMinor===0,'Invalid Pro selection');
  need(ladder?(Number.isInteger(slot)&&slot>=1&&(dynamicRuns||slot<=5)&&Number.isSafeInteger(slot)&&integer(expectedSlotVersion)&&expectedSlotVersion<Number.MAX_SAFE_INTEGER&&['fresh','stage'].includes(ladderAction)):slot===null&&expectedSlotVersion===null&&ladderAction===null&&ladderEntryCoins===null&&expectedLadderDebitMinor===0,'Invalid ladder selection');
  need(!ladder||(ladderAction==='fresh'?[50,100,200].includes(ladderEntryCoins):ladderEntryCoins===null),'Invalid ladder entry');
  need(Array.isArray(legs)&&[1,2].includes(legs.length)&&decimal(decimalOdds),'One regular or two alternate legs required');
  need(!ladder||decimalOdds>=1.5,'Ladder accepted price must be at least 1.50');
  const multi=legs.length===2;
  need(multi?id(combinedQuoteId):combinedQuoteId===null,'Combined price unavailable');
  const chosen=legs.map(l=>{need(l&&id(l.id)&&id(l.quoteId)&&Number.isFinite(l.line)&&decimal(l.decimalOdds),'Invalid selected price');return [l.id,l.quoteId,l.line,l.decimalOdds]});
  const fingerprint=JSON.stringify([destination,slot,expectedVersion,expectedSlotVersion,key,chosen,combinedQuoteId,decimalOdds,proMode,units,ladderAction,ladderEntryCoins,expectedProDebitMinor,expectedLadderDebitMinor]);
  return transaction(async uow=>{
    const account=await uow.get('blt/acct/'+uid);
    need(account&&account.uid===uid&&!account.frozen&&integer(account.balanceC)&&Number.isInteger(account.playPct)&&account.playPct>=1&&account.playPct<=5&&await authorizeAccount({uow,uid,account}),'No eligible virtual Coins account');
    const receiptKey='blt/slip-receipt/'+uid+'/'+key,vk='blt/slip-version/'+uid;
    const old=await uow.get(receiptKey);
    if(old){need(old.fingerprint===fingerprint,'Request key reused with changed intent');return old.receipt}
    need((await uow.get(vk,0))===expectedVersion,'Refresh wallet');
    const quote=await resolveQuote({uow,uid,quoteIds:chosen.map(x=>x[1]),selectionIds:chosen.map(x=>x[0]),combinedQuoteId});
    need(quote&&quote.verified===true&&Array.isArray(quote.legs)&&quote.legs.length===legs.length&&quote.decimalOdds===decimalOdds&&quote.combinedQuoteId===combinedQuoteId,'Verified quote changed');
    for(const [i,l] of quote.legs.entries()){
      const c=chosen[i];need(l&&identity(l)&&id(l.source)&&l.id===c[0]&&l.quoteId===c[1]&&l.line===c[2]&&l.decimalOdds===c[3]&&l.kind===(multi?'alt':'regular')&&l.open===true,'Selection changed or identity unavailable');
    }
    need(!multi?decimalOdds===chosen[0][3]:quote.legs[0].playerId!==quote.legs[1].playerId&&canon(quote.legs[0])!==canon(quote.legs[1])&&chosen[0][1]!==chosen[1][1],'Distinct verified alternate legs required');
    const cutoff=Math.min(quote.expiresAt,...quote.legs.map(l=>Math.min(l.tipAt,l.expiresAt)));
    need(Number.isFinite(cutoff)&&clock()<cutoff,'Game/price locked');
    const slipsKey='blt/slips/'+uid,slips=await uow.get(slipsKey,()=>[]);
    let plan=null;
    if(pro){
      if(multi)plan=parlayPlan({account,mode:proMode,units,quote});
      else{
        need(proMode==='units','Regular single is units only');
        const l=quote.legs[0];
        const accepted=slips.filter(x=>x.pro&&x.kind==='single').map(x=>({selection:x.legs?.[0],units:x.pro.units}));
        plan=regularPropUnitPlan({account,selection:{...l,selectionKind:'regular',slipKind:'single'},accepted,units});
        need(plan.eligible,plan.reason);
        plan.mode='units';
      }
      need(integer(plan.stakeMinor)&&plan.stakeMinor>=100&&plan.stakeMinor===expectedProDebitMinor,'Pro stake changed');
    }
    const slotsKey='ladder/slots/'+uid,slots=ladder?await uow.get(slotsKey,()=>[]):[];
    let stage=null,ladderMinor=0;
    if(ladder){
      need(Array.isArray(slots)&&(dynamicRuns||slots.length<=5)&&new Set(slots.map(x=>x.slot)).size===slots.length,'Reconcile slots');
      const existing=slots.find(x=>x.slot===slot);
      if(ladderAction==='fresh'){
        need(expectedSlotVersion===0&&!existing&&(dynamicRuns||slots.length<5),'Slot already occupied');
        ladderMinor=ladderEntryCoins*100;
        stage={slot,entryId:makeId(),version:1,stage:1,action:'fresh',stakeMinor:ladderMinor,escrowMinor:ladderMinor,initialInvestedMinor:ladderMinor,settledBalanceMinor:ladderMinor,netPrincipalAdjustmentMinor:0,lastCompletedLevel:0,historyComplete:true,settledStages:[],settledAttempts:[],complete:false,status:'pending',legs:quote.legs,decimalOdds,combinedQuoteId,pending:{stage:1,status:'PENDING',quoteId:combinedQuoteId??quote.legs[0].quoteId,quoteVerified:true,decimalOdds,stakeMinor:ladderMinor}};
        slots.push(stage);
      }else{
        need(existing&&existing.version===expectedSlotVersion&&existing.status==='ready'&&Number.isInteger(existing.lastCompletedLevel)&&existing.lastCompletedLevel>=0&&existing.lastCompletedLevel<10&&integer(existing.escrowMinor)&&existing.escrowMinor>0,'Running slot not eligible to advance');
        stage={...existing,version:existing.version+1,stage:existing.lastCompletedLevel+1,action:'stage',stakeMinor:existing.escrowMinor,status:'pending',legs:quote.legs,decimalOdds,combinedQuoteId,pending:{stage:existing.lastCompletedLevel+1,status:'PENDING',quoteId:combinedQuoteId??quote.legs[0].quoteId,quoteVerified:true,decimalOdds,stakeMinor:existing.escrowMinor}};
        slots[slots.indexOf(existing)]=stage;
      }
      need(ladderMinor===expectedLadderDebitMinor,'Ladder stake changed');
    }
    const proMinor=plan?.stakeMinor||0,total=proMinor+ladderMinor;
    need(integer(total)&&total<=account.balanceC,'Insufficient virtual Coins for all selected destinations');
    if(pro&&requireDailyExposure===true){
      need(typeof dailyExposureGate==='function','Authoritative daily cap unavailable');
      const daily=await dailyExposureGate({uow,uid,account,proMinor,ladderMinor});
      need(daily?.eligible===true,daily?.reason||'Daily 10% aggregate maximum exceeded');
    }
    need(clock()<cutoff,'Game/price locked');
    const now=new Date(clock()).toISOString(),rid=makeId();
    let proTxId=null,ladderTxId=null;
    if(pro){
      const slipId=makeId();
      const tx=await bltPost(uow,uid,'stake',-proMinor,now,{ref:'funded:'+key+':pro',slipId,audit:{by:uid,source:'Pro Bettor'}});
      need(tx&&id(tx.id)&&tx.amountC===-proMinor&&tx.slipId===slipId,'Pro debit mismatch');proTxId=tx.id;
      // This record is staged, not eligible for the legacy settlement timer.
      // Multi combined quote settlement and official correction rules remain gated.
      slips.push({id:slipId,uid,kind:multi?'parlay':'single',legs:quote.legs,odds:decimalOdds,combinedQuoteId,stakeC:proMinor,status:'open',createdAt:now,pro:{mode:proMode,units:plan.units,unitPct:account.playPct,key},settlementMode:'atomic-pro-v2'});
      uow.put(slipsKey,slips);
    }
    if(ladder){
      if(ladderMinor>0){
        const tx=await bltPost(uow,uid,'stake',-ladderMinor,now,{ref:'funded:'+key+':ladder',slipId:stage.entryId,audit:{by:uid,source:'Ladder entry'}});
        need(tx&&id(tx.id)&&tx.amountC===-ladderMinor&&tx.slipId===stage.entryId,'Ladder debit mismatch');ladderTxId=tx.id;
      }
      uow.put(slotsKey,slots);
    }
    need(!proTxId||!ladderTxId||proTxId!==ladderTxId,'Distinct debits required');
    const receipt={ok:true,serverCommitted:true,locked:false,receiptId:rid,idempotencyKey:key,destination,slot,acknowledgedVersion:expectedVersion+1,acknowledgedSlotVersion:ladder?stage.version:null,acknowledgedDebitCoins:total/100,debits:{proMinor,ladderMinor,proTxId,ladderTxId},stage:ladder?{slot,entryId:stage.entryId,stage:stage.stage,action:stage.action,stakeMinor:stage.stakeMinor}:null};
    uow.put(vk,expectedVersion+1);uow.put(receiptKey,{fingerprint,receipt});
    return receipt;
  });
}
// Same staged transaction primitive as #494, included here so this narrower
// fixture stands alone against current main. Consolidate to one shared module
// before any release. Dedicated PG connection only; no write-behind adapter.
export async function inCoinTransaction(openConnection,work){
  const db=await openConnection();
  try{
    await db.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
    const cache=new Map(),dirty=new Set();
    const uow={
      async get(k,def=null){
        if(!cache.has(k)){const rows=await db.query('SELECT value::text AS value FROM bla_kv WHERE key=$1 FOR UPDATE',[k]);cache.set(k,rows.length?JSON.parse(rows[0].value):typeof def==='function'?def():def)}
        return cache.get(k);
      },
      put(k,v){cache.set(k,v);dirty.add(k)}
    };
    const r=await work(uow);
    for(const k of [...dirty].sort())await db.query('INSERT INTO bla_kv (key,value,updated_at) VALUES ($1,$2::jsonb,now()) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value,updated_at=now()',[k,JSON.stringify(cache.get(k))]);
    await db.query('COMMIT');return r;
  }catch(e){try{await db.query('ROLLBACK')}catch{}throw e}
  finally{await db.close()}
}
