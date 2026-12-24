// Staged authenticated adapter and writer-role migration fixture.
// Nothing here is imported by server.mjs. Do not enable before coordinated DB
// cutover, genuine provider/official identity mapping, and official settlement.
import {commitIntegratedVirtualSlip} from './integrated-virtual-slip.mjs';
import {confirmedProDailyGate} from './daily-virtual-exposure.mjs';
const id=x=>typeof x==='string'&&x.trim().length>0;
const integer=n=>Number.isSafeInteger(n);
const goodOdds=n=>Number.isFinite(n)&&n>1&&n<=1000;
const ALLOWED=new Set(['destination','slot','expectedVersion','expectedSlotVersion','idempotencyKey','legs','combinedQuoteId','decimalOdds','proMode','units','ladderAction','ladderEntryCoins','expectedProDebitMinor','expectedLadderDebitMinor']);
const LEG_FIELDS=new Set(['id','quoteId','line','decimalOdds']);
const json=(status,value)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
export function createAuthenticatedVirtualSlipAdapter(deps){
  const {userFrom,sameOrigin,entitled,ready,transaction,resolveQuote,bltPost,clock,makeId,accountingDayStart}=deps;
  return async request=>{
    if(request.method!=='POST')return json(405,{error:'POST only'});
    if(!sameOrigin(request))return json(403,{error:'Origin not allowed'});
    const member=await userFrom(request);
    if(!member?.id||!member.roles?.includes('member'))return json(401,{error:'Member sign-in required'});
    if(!await entitled(member))return json(403,{error:'Active membership required'});
    // A controlled migration gate, never a client flag. No fallback to legacy saves.
    if(!await ready())return json(503,{error:'Authoritative Coin entry unavailable'});
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json(415,{error:'JSON required'});
    try{
      const raw=await request.text();
      if(raw.length>12000)return json(413,{error:'Request too large'});
      const value=JSON.parse(raw);
      if(!value||Array.isArray(value)||Object.keys(value).some(k=>!ALLOWED.has(k))||
         !Array.isArray(value.legs)||value.legs.some(l=>!l||Object.keys(l).some(k=>!LEG_FIELDS.has(k))))return json(400,{error:'Server-controlled fields not accepted'});
      // Native member settings and ledger choice are checked under the same
      // transaction. No silent fallback to another balance or stale user cache.
      const receipt=await commitIntegratedVirtualSlip(value,{uid:member.id,transaction,resolveQuote,bltPost,clock,makeId,requireDailyExposure:true,
        dailyExposureGate:async args=>{const now=clock();return confirmedProDailyGate({...args,now,dayStartMs:typeof accountingDayStart==='function'?accountingDayStart(now):NaN})},
        authorizeAccount:async({uow,uid,account})=>{
          const mode=await uow.get('blt/atomic-writer-mode'),m=await uow.get('members/'+uid);
          const cfg=await uow.get('blt/config');
          return mode?.mode==='atomic-fixture-v2'&&cfg?.enabled===true&&account.linked===true&&m?.id===uid&&
            integer(account.playPct)&&account.playPct>=1&&account.playPct<=5&&Math.abs(m.settings?.unitPct*100-account.playPct)<1e-7;
        }});
      return json(200,receipt);
    }catch{return json(409,{error:'No authoritative Coin receipt. Review/refresh before retrying the same request.'})}
  };
}
// Source records come from an authorized, fresh, server-side provider cache;
// official mapping is a separate authenticated data record, not inferred.
// No timestamp taken from ingestion time. No source or mapping means no quote.
export function serverQuoteResolver({loadQuote,loadOfficialMapping,loadCombination,clock}){
  return async({uow,quoteIds,selectionIds,combinedQuoteId})=>{
    if(!Array.isArray(quoteIds)||![1,2].includes(quoteIds.length)||new Set(quoteIds).size!==quoteIds.length)return null;
    const legs=[];
    for(const [index,quoteId] of quoteIds.entries()){
      const selectionId=selectionIds?.[index];
      const q=await loadQuote({uow,quoteId,selectionId});
      if(!q||q.quoteId!==quoteId||q.source!=='BALLDONTLIE'||!id(q.providerEventId)||!id(q.providerPlayerId)||!id(q.vendor)||
        !id(q.quotedAt)||!Number.isFinite(q.line)||!goodOdds(q.decimalOdds)||!['regular','alt'].includes(q.kind)||!['over','under'].includes(q.side))return null;
      const quoted=Date.parse(q.quotedAt),now=clock(),expires=Math.min(quoted+1800000,Number(q.expiresAt));
      if(!Number.isFinite(quoted)||quoted>now||!Number.isFinite(expires)||expires<=now)return null;
      const map=await loadOfficialMapping({uow,providerEventId:q.providerEventId,providerPlayerId:q.providerPlayerId,quoteId,selectionId});
      if(!map||map.verified!==true||map.providerEventId!==q.providerEventId||map.providerPlayerId!==q.providerPlayerId||
        !/^\d{10}$/.test(String(map.officialGameId))||!/^\d+$/.test(String(map.officialPlayerId))||!id(map.evidence)||
        !Number.isFinite(map.tipAt)||map.tipAt<=now||map.status!=='scheduled')return null;
      legs.push({id:q.selectionId,quoteId:q.quoteId,source:q.source,kind:q.kind,gameId:String(map.officialGameId),playerId:String(map.officialPlayerId),market:q.market,side:q.side,line:q.line,decimalOdds:q.decimalOdds,open:true,tipAt:map.tipAt,expiresAt:expires});
    }
    if(legs.length===1){
      if(combinedQuoteId!==null)return null;
      return {verified:true,combinedQuoteId:null,decimalOdds:legs[0].decimalOdds,expiresAt:legs[0].expiresAt,legs};
    }
    const c=await loadCombination({uow,combinedQuoteId});
    if(!c||c.verified!==true||!id(c.source)||c.quoteId!==combinedQuoteId||!goodOdds(c.decimalOdds)||
       !Array.isArray(c.legQuoteIds)||c.legQuoteIds.length!==2||!quoteIds.every(q=>c.legQuoteIds.includes(q))||
       !Number.isFinite(c.expiresAt)||c.expiresAt<=clock())return null;
    return {verified:true,combinedQuoteId,decimalOdds:c.decimalOdds,expiresAt:c.expiresAt,legs,
      probabilityCalibrated:c.probabilityCalibrated===true,jointProbability:c.jointProbability,probabilitySource:c.probabilitySource};
  };
}
// Staged future-only settings migration: ledger and KV member record agree
// in one durable transaction. User authentication/entitlement and protected
// DB role are checked by server caller; native auth settings cache must be
// switched to authoritative reads before production migration.
export async function changeVirtualUnitPct({uid,pct,expectedVersion,transaction}){
  if(!integer(pct)||pct<1||pct>5||!integer(expectedVersion)||expectedVersion<0||expectedVersion>=Number.MAX_SAFE_INTEGER)throw Error('Invalid unit election');
  return transaction(async uow=>{
    const mode=await uow.get('blt/atomic-writer-mode'),ak='blt/acct/'+uid,mk='members/'+uid,vk='blt/slip-version/'+uid;
    const a=await uow.get(ak),m=await uow.get(mk);
    if(mode?.mode!=='atomic-fixture-v2'||!a||a.uid!==uid||!a.linked||m?.id!==uid||(await uow.get(vk,0))!==expectedVersion)throw Error('Refresh authenticated settings');
    a.playPct=pct;delete a.playPctNext;
    m.settings={...m.settings,maxStakePct:pct,unitPct:pct/100};
    uow.put(ak,a);uow.put(mk,m);uow.put(vk,expectedVersion+1);
    return {pct,acknowledgedVersion:expectedVersion+1};
  });
}
