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
    if(!Array.isArray(quoteIds)||![1,2].includes(quoteIds.length)||new Set(quoteIds).size!==quoteIds.length||!Array.isArray(selectionIds)||selectionIds.length!==quoteIds.length||new Set(selectionIds).size!==selectionIds.length||selectionIds.some(x=>!id(x)))return null;
    const legs=[],sourceSelections=[];
    for(const [index,quoteId] of quoteIds.entries()){
      const selectionId=selectionIds?.[index];
      const q=await loadQuote({uow,quoteId,selectionId});
      if(!q||q.quoteId!==quoteId||q.selectionId!==selectionId||q.source!=='BALLDONTLIE'||!id(q.providerEventId)||!id(q.providerPlayerId)||!id(q.vendor)||
        !id(q.quotedAt)||!Number.isFinite(q.line)||!goodOdds(q.decimalOdds)||!['regular','alt'].includes(q.kind)||!['over','under'].includes(q.side))return null;
      const quoted=Date.parse(q.quotedAt),now=clock(),expires=Math.min(quoted+1800000,Number(q.expiresAt));
      if(!Number.isFinite(quoted)||quoted>now||!Number.isFinite(expires)||expires<=now)return null;
      const map=await loadOfficialMapping({uow,providerEventId:q.providerEventId,providerPlayerId:q.providerPlayerId,quoteId,selectionId});
      if(!map||map.verified!==true||map.providerEventId!==q.providerEventId||map.providerPlayerId!==q.providerPlayerId||
        !/^\d{10}$/.test(String(map.officialGameId))||!/^\d+$/.test(String(map.officialPlayerId))||!id(map.evidence)||
        !Number.isFinite(map.tipAt)||map.tipAt<=now||map.status!=='scheduled')return null;
      sourceSelections.push({selectionId:q.selectionId,quoteId:q.quoteId,providerEventId:q.providerEventId,providerPlayerId:q.providerPlayerId,vendor:q.vendor,market:q.market,side:q.side,line:q.line,decimalOdds:q.decimalOdds,quotedAt:q.quotedAt});
      legs.push({id:q.selectionId,quoteId:q.quoteId,source:q.source,kind:q.kind,gameId:String(map.officialGameId),playerId:String(map.officialPlayerId),market:q.market,side:q.side,line:q.line,decimalOdds:q.decimalOdds,open:true,tipAt:map.tipAt,expiresAt:expires});
    }
    if(legs.length===1){
      if(combinedQuoteId!==null)return null;
      return {verified:true,combinedQuoteId:null,decimalOdds:legs[0].decimalOdds,expiresAt:legs[0].expiresAt,legs};
    }
    // A pair price is its own trusted provider record. A raw prop ID can
    // cover both Over and Under, so quote IDs alone never prove the pair.
    if(!id(combinedQuoteId)||legs.some(l=>l.kind!=='alt')||legs[0].playerId===legs[1].playerId)return null;
    const c=await loadCombination({uow,combinedQuoteId,sourceSelections});
    const now=clock(),quoted=Date.parse(c?.quotedAt),expires=Math.min(quoted+1800000,Number(c?.expiresAt),...legs.map(l=>l.expiresAt));
    if(!c||c.verified!==true||c.priceEvidence!=='provider-combined'||!id(c.source)||!id(c.evidenceId)||!id(c.vendor)||c.quoteId!==combinedQuoteId||!goodOdds(c.decimalOdds)||
       !Number.isFinite(quoted)||quoted>now||!Number.isFinite(expires)||expires<=now||
       !Array.isArray(c.legSelections)||c.legSelections.length!==2||new Set(c.legSelections.map(l=>l?.selectionId)).size!==2||
       !sourceSelections.every(l=>l.vendor===c.vendor&&c.legSelections.some(m=>m&&Object.keys(l).every(k=>m[k]===l[k]))))return null;
    // Kelly is an optional separate calibrated joint estimate bound to the
    // exact pair quote; a caller's estimate/independence product is never used.
    const p=c.probabilityEvidence,calibrated=p?.calibrated===true&&id(p.source)&&id(p.evidenceId)&&p.combinedQuoteId===combinedQuoteId&&
       p.decimalOdds===c.decimalOdds&&Array.isArray(p.selectionIds)&&p.selectionIds.length===2&&new Set(p.selectionIds).size===2&&selectionIds.every(id=>p.selectionIds.includes(id))&&
       Number.isFinite(p.jointProbability)&&p.jointProbability>0&&p.jointProbability<1&&Number.isFinite(Date.parse(p.asOf))&&Date.parse(p.asOf)<=now&&Date.parse(p.asOf)>=now-1800000;
    return {verified:true,combinedQuoteId,decimalOdds:c.decimalOdds,expiresAt:expires,legs,
      probabilityCalibrated:calibrated===true,jointProbability:calibrated?p.jointProbability:null,probabilitySource:calibrated?p.source:null};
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
