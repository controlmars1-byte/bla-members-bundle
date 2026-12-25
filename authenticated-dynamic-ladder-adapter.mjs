// Staged only, deliberately never mounted. Uses existing native session,
// authoritative ledger, trusted provider/source and migration readiness gates.
import {commitDynamicRun,changeDynamicFutureSource,listDynamicActiveRuns} from './dynamic-ladder-runs.mjs';
import {confirmedProDailyGate} from './daily-virtual-exposure.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:@-]{1,160}$/.test(x);
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const only=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(k=>keys.includes(k));
const json=(status,v)=>new Response(JSON.stringify(v),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
const runKeys=['kind','entryId','slot','expectedVersion','expectedSlotVersion','idempotencyKey','startCoins','slip'];
const slipKeys=['destination','legs','combinedQuoteId','decimalOdds','proMode','units','expectedProDebitMinor','expectedLadderDebitMinor'];
const legKeys=['id','quoteId','line','decimalOdds'];
const sourceKeys=['entryId','slot','expectedVersion','expectedSlotVersion','idempotencyKey','source'];
function validRun(v){
 if(!only(v,runKeys))return false;
 if(v.kind==='join-tiffany')return v.slip===undefined||v.slip===null;
 return ['start-slip','rollover'].includes(v.kind)&&only(v.slip,slipKeys)&&Array.isArray(v.slip.legs)&&v.slip.legs.every(l=>only(l,legKeys));
}
function projection(r){
 const pending=r.pending;
 return {entryId:r.entryId,slot:r.slot,version:r.version,stage:r.stage,status:r.status,waitingFor:r.waitingFor??null,
   initialInvestedMinor:r.initialInvestedMinor,settledBalanceMinor:r.settledBalanceMinor,escrowMinor:r.escrowMinor,
   netPrincipalAdjustmentMinor:r.netPrincipalAdjustmentMinor,lastCompletedLevel:r.lastCompletedLevel,complete:r.complete,
   historyComplete:r.historyComplete,settledStages:r.settledStages??[],nextSource:r.nextSource??null,source:r.source??null,
   pending:pending?{stage:pending.stage,status:pending.status,quoteId:pending.quoteId,quoteVerified:pending.quoteVerified,
       decimalOdds:pending.decimalOdds,stakeMinor:pending.stakeMinor}:null};
}
export function createAuthenticatedDynamicLadderAdapter(deps){
 const {userFrom,sameOrigin,entitled,ready,transaction,resolveQuote,bltPost,clock,makeId,accountingDayStart,loadUpcomingSlates,resolveFutureSource,validateRunSelection}=deps;
 return async req=>{
   const url=new URL(req.url),path=url.pathname;
   const get=req.method==='GET',post=req.method==='POST';
   if(!get&&!post)return json(405,{error:'Unsupported method'});
   if(!sameOrigin(req))return json(403,{error:'Origin not allowed'});
   const member=await userFrom(req);
   if(!id(member?.id)||!member.roles?.includes('member'))return json(401,{error:'Member sign-in required'});
   if(!await entitled(member))return json(403,{error:'Active membership required'});
   if(!await ready())return json(503,{error:'Authoritative Play Coin system unavailable'});
   const uid=member.id;
   const authorizeAccount=async({uow,account})=>{
     const mode=await uow.get('blt/atomic-writer-mode'),m=await uow.get('members/'+uid),cfg=await uow.get('blt/config');
     return mode?.mode==='atomic-fixture-v2'&&cfg?.enabled===true&&account?.uid===uid&&account.linked===true&&!account.frozen&&
        m?.id===uid&&integer(account.balanceC)&&integer(account.playPct)&&account.playPct>=1&&account.playPct<=5&&Math.abs(m.settings?.unitPct*100-account.playPct)<1e-7;
   };
   const dailyExposureGate=async args=>{const now=clock();return confirmedProDailyGate({...args,now,dayStartMs:typeof accountingDayStart==='function'?accountingDayStart(now):NaN})};
   const ctx={uid,transaction,resolveQuote,bltPost,clock,makeId,loadUpcomingSlates,resolveFutureSource,validateRunSelection,authorizeAccount,requireDailyExposure:true,dailyExposureGate};
   try{
     if(get&&path==='/api/test/runs'){
       if([...url.searchParams.keys()].some(k=>k!=='afterSlot')||url.searchParams.getAll('afterSlot').length>1)return json(400,{error:'Invalid cursor parameter'});
       const raw=url.searchParams.get('afterSlot')??'0';
       if(!/^\d+$/.test(raw)||!integer(Number(raw)))return json(400,{error:'Invalid cursor'});
       const result=await transaction(async uow=>{
         const account=await uow.get('blt/acct/'+uid);
         if(!await authorizeAccount({uow,uid,account}))throw Error('Unavailable');
         const rows=await uow.get('ladder/slots/'+uid,()=>[]),version=await uow.get('blt/slip-version/'+uid,0);
         if(!integer(version))throw Error('Invalid version');
         const next=await dailyExposureGate({uow,uid,account,proMinor:0,ladderMinor:0});
         if(!next.eligible)throw Error('Unreconciled daily ledger');
         const page=listDynamicActiveRuns(rows,{afterSlot:Number(raw)});
         return {balanceMinor:account.balanceC,unitPct:account.playPct,unitMinor:Number(BigInt(account.balanceC)*BigInt(account.playPct)/100n),
           version,daily:next,totalActive:page.totalActive,items:page.items.map(projection),nextCursor:page.nextCursor};
       });
       return json(200,result);
     }
     if(get&&path==='/api/test/runs/receipt'){
       const keys=[...url.searchParams.keys()],key=url.searchParams.get('key');if(keys.length!==1||keys[0]!=='key'||!id(key))return json(400,{error:'Invalid receipt key'});
       const result=await transaction(async uow=>{
         const account=await uow.get('blt/acct/'+uid);if(!await authorizeAccount({uow,uid,account}))throw Error('Unavailable');
         const a=await uow.get('ladder/run-intent/'+uid+'/'+key),b=await uow.get('ladder/source-receipt/'+uid+'/'+key);
         if(a){const base=await uow.get('blt/slip-receipt/'+uid+'/'+key);if(base?.receipt?.receiptId!==a.receipt?.receiptId)throw Error('Missing durable receipt');}
         if(a&&b)throw Error('Reconcile receipt');return (a??b)?.receipt??null;
       });
       return result?json(200,result):json(404,{error:'Receipt not found'});
     }
     if(!post||!['/api/test/runs/commit','/api/test/runs/source'].includes(path))return json(404,{error:'No staged route'});
     if(url.search)return json(400,{error:'Unexpected query'});
     if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return json(415,{error:'JSON required'});
     const raw=await req.text();if(raw.length>12000)return json(413,{error:'Request too large'});
     const value=JSON.parse(raw);
     if(path.endsWith('/commit')){
       if(!validRun(value))return json(400,{error:'Server-controlled fields not accepted'});
       return json(200,await commitDynamicRun(value,ctx));
     }
     if(!only(value,sourceKeys)||!only(value.source,['kind','id']))return json(400,{error:'Server-controlled fields not accepted'});
     return json(200,await changeDynamicFutureSource(value,ctx));
   }catch{return json(409,{error:'Authoritative run state unavailable; refresh and review before retrying same intent'})}
 };
}
