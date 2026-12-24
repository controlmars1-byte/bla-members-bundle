// Staged authenticated official Tiffany Ladder publication registry.
// One durable source for Challenge Center, Bot alerts and final verification.
// No production mount and no member ledger credit/debit. Existing static
// historical days remain immutable, including owner-declared prior attempts.
import {exactOfficialLegResult} from './integrated-pro-settlement.mjs';
const need=(v,m)=>{if(!v)throw Error(m)};
const integer=x=>Number.isSafeInteger(x)&&x>=0;
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_.:@-]{1,160}$/.test(x);
const price=x=>Number.isFinite(x)&&x>1&&x<=1000;
const KEY='ladder/official-publications/v1';
const PUB='ladder/official-publication-receipt/';
const SET='ladder/official-settlement-receipt/';
const empty=()=>({revision:0,records:[]});
function nextDay(baseDone,records){
  if(!Number.isInteger(baseDone)||baseDone<0||baseDone>10)return null;
  let done=baseDone;
  // Only verified HIT from immutable publication can advance. VOID retries same
  // day, LOSS closes the sequence pending a separate owner-approved restart.
  for(const r of records){
    if(r.day!==done+1) return null;
    if(r.status==='HIT')done++;
    else if(r.status==='VOID')continue;
    else if(r.status==='PENDING'||r.status==='LOSS')return {done,day:done+1,blocked:true};
    else return null;
  }
  return {done,day:Math.min(done+1,10),blocked:done>=10};
}
export async function publishOfficialTiffanyPick(request,{actor,transaction,clock,loadBaseProgress,resolveQuote,makeId}){
  need(actor?.owner===true&&id(actor.id),'Owner publication required');
  const {day,idempotencyKey:key,expectedRevision,legs,combinedQuoteId,decimalOdds}=request;
  need(Number.isInteger(day)&&day>=1&&day<=10&&id(key)&&integer(expectedRevision)&&expectedRevision<Number.MAX_SAFE_INTEGER&&Array.isArray(legs)&&[1,2].includes(legs.length)&&price(decimalOdds)&&decimalOdds>=1.5,'Invalid publication intent');
  const multi=legs.length===2;
  need(multi?id(combinedQuoteId):combinedQuoteId===null,'Verified combined price required');
  const selected=legs.map(l=>{need(l&&id(l.id)&&id(l.quoteId)&&Number.isFinite(l.line)&&price(l.decimalOdds),'Invalid publication selection');return [l.id,l.quoteId,l.line,l.decimalOdds]});
  const fingerprint=JSON.stringify([actor.id,day,expectedRevision,key,selected,combinedQuoteId,decimalOdds]);
  return transaction(async uow=>{
    const mode=await uow.get('blt/atomic-writer-mode');need(mode?.mode==='atomic-fixture-v2','Publication storage unavailable');
    const old=await uow.get(PUB+key);
    if(old){need(old.fingerprint===fingerprint,'Publication key reused');return old.receipt}
    const state=await uow.get(KEY,empty);
    need(state&&state.revision===expectedRevision&&Array.isArray(state.records),'Refresh Ladder publication state');
    const base=await loadBaseProgress({uow});
    need(base?.verified===true,'Historical baseline not verified');
    const next=nextDay(base.done,state.records);
    need(next&&!next.blocked&&day===next.day,'Current level not available for new publication');
    const q=await resolveQuote({uow,quoteIds:selected.map(l=>l[1]),selectionIds:selected.map(l=>l[0]),combinedQuoteId});
    need(q?.verified===true&&Array.isArray(q.legs)&&q.legs.length===legs.length&&q.combinedQuoteId===combinedQuoteId&&q.decimalOdds===decimalOdds,'Verified source publication unavailable');
    for(const [i,l] of q.legs.entries()){
      const s=selected[i];
      need(l&&l.open===true&&l.kind===(multi?'alt':'regular')&&id(l.source)&&l.id===s[0]&&l.quoteId===s[1]&&l.line===s[2]&&l.decimalOdds===s[3]&&
        /^\d{10}$/.test(String(l.gameId))&&/^\d+$/.test(String(l.playerId))&&['over','under'].includes(l.side),'Exact source identity not verified');
    }
    need(multi?q.legs[0].playerId!==q.legs[1].playerId&&q.legs[0].quoteId!==q.legs[1].quoteId:decimalOdds===selected[0][3],'Invalid publication legs');
    const cutoff=Math.min(q.expiresAt,...q.legs.map(l=>Math.min(l.tipAt,l.expiresAt)));
    const publishedAt=clock();
    // Server clock only. No postedAt, date, score or result accepted from browser.
    need(Number.isFinite(cutoff)&&Number.isFinite(publishedAt)&&publishedAt<cutoff,'Cannot publish after quote expiry or tip-off');
    const publicationId=makeId();need(id(publicationId),'Publication identity unavailable');
    const attempt=state.records.filter(r=>r.day===day).length+1;
    const record={publicationId,day,attempt,publishedAt:new Date(publishedAt).toISOString(),cutoffAt:new Date(cutoff).toISOString(),publishedBy:actor.id,
      source:'tiffany_ai',legs:q.legs.map(l=>({...l})),combinedQuoteId,decimalOdds,status:'PENDING',receiptVersion:state.revision+1};
    state.records.push(record);state.revision++;
    const receipt={ok:true,publicationId,day,attempt,idempotencyKey:key,publishedAt:record.publishedAt,status:'PENDING',acknowledgedRevision:state.revision};
    uow.put(KEY,state);uow.put(PUB+key,{fingerprint,receipt});return receipt;
  });
}
export async function verifyOfficialTiffanyPublication({actor,publicationId,expectedRevision,transaction,clock,loadOfficialFinal}){
  need(actor?.owner===true&&id(publicationId)&&integer(expectedRevision)&&expectedRevision<Number.MAX_SAFE_INTEGER,'Owner verification required');
  return transaction(async uow=>{
    const mode=await uow.get('blt/atomic-writer-mode');need(mode?.mode==='atomic-fixture-v2','Publication storage unavailable');
    const state=await uow.get(KEY,empty),r=state.records.find(x=>x.publicationId===publicationId);
    if(!r)return {settled:false,reason:'No immutable pre-tip publication'};
    const replay=await uow.get(SET+publicationId);
    if(replay){need(replay.publicationId===r.publicationId&&replay.outcome===r.status,'Reconcile publication receipt');return replay}
    need(state.revision===expectedRevision&&r.status==='PENDING','Refresh publication state');
    const published=Date.parse(r.publishedAt);
    if(!Number.isFinite(published)||!Array.isArray(r.legs)||![1,2].includes(r.legs.length)||r.legs.some(l=>!Number.isFinite(l.tipAt)||published>=l.tipAt))return {settled:false,reason:'Pre-tip evidence missing'};
    const results=[];
    for(const leg of r.legs){
      const raw=await loadOfficialFinal({uow,gameId:leg.gameId});
      if(raw?.verified!==true||raw.source!=='NBA:official-boxscore')return {settled:false,reason:'Official final unavailable'};
      const result=exactOfficialLegResult(leg,raw.box);
      if(!result)return {settled:false,reason:'Exact final evidence missing'};
      results.push({...result,gameId:leg.gameId,playerId:leg.playerId});
    }
    let outcome;
    if(results.some(x=>x.result==='LOST'))outcome='LOSS';
    else if(results.every(x=>x.result==='VOID'))outcome='VOID';
    else if(results.every(x=>x.result==='WON'))outcome='HIT';
    else return {settled:false,reason:'Verified partial-void combined price unavailable'};
    const receipt={settled:true,publicationId,day:r.day,attempt:r.attempt,outcome,verifiedAt:new Date(clock()).toISOString(),source:'Official NBA box score',
      results,acknowledgedRevision:state.revision+1,neverPlacesBets:true,memberLedgerChanged:false};
    r.status=outcome;r.settlement=receipt;state.revision++;
    uow.put(KEY,state);uow.put(SET+publicationId,receipt);return receipt;
  });
}
export function projectOfficialTiffanyRegistry({baseDays,state}){
  // Never replace or alter an existing static day. New records are displayed
  // from the exact same immutable registry used by verification.
  const historical=Array.isArray(baseDays)?baseDays:[];
  let done=0;for(const d of historical){if(d.day===done+1&&(d.result==='WON'||d.statResult==='HIT'))done++;else break}
  const records=Array.isArray(state?.records)?state.records:[],byDay=new Map();
  for(const r of records)if(r.day>done)byDay.set(r.day,r);
  let level=done+1;
  while(byDay.get(level)?.status==='HIT')level++;
  const active=byDay.get(level),pending=active?.status==='PENDING'?{
    publicationId:active.publicationId,day:active.day,status:'PENDING',result:'PENDING',outcome:'PENDING',postedAt:active.publishedAt,
    odds:active.decimalOdds,legs:active.legs,source:'Ai_Tiffany',placeholder:false
  }:null;
  const pendingSlot=level>10?null:active?.status==='LOSS'?{publicationId:active.publicationId,day:active.day,status:'LOSS',result:'LOST',outcome:'LOST',odds:active.decimalOdds,legs:active.legs,placeholder:false,note:'Ladder attempt ended'}:pending||{day:level,status:'PENDING',result:'PENDING',outcome:'PENDING',odds:null,legs:[],placeholder:true,note:'Waiting for Tiffany’s picks'};
  return {level:Math.min(level,10),done:Math.min(level-1,10),history:[...historical,...records.filter(r=>r.status!=='PENDING')],pendingSlot,pendingPicks:pending?[pending]:[],
    alert:pending?{publicationId:pending.publicationId,day:pending.day,postedAt:pending.postedAt,odds:pending.odds,legs:pending.legs,status:'PENDING'}:null};
}
export async function readOfficialTiffanyRegistry({uow,baseDays}){return projectOfficialTiffanyRegistry({baseDays,state:await uow.get(KEY,empty)})}

// Staged native-auth endpoint adapter, never mounted by existing server.
// The caller derives actor from existing signed session and owner role check.
export function createOfficialTiffanyPublicationAdapter(deps){
  const {userFrom,isOwner,sameOrigin,ready,transaction,clock,loadBaseProgress,resolveQuote,makeId,loadOfficialFinal}=deps;
  const json=(code,value)=>new Response(JSON.stringify(value),{status:code,headers:{'content-type':'application/json','cache-control':'no-store'}});
  return async(req,operation)=>{
    if(req.method!=='POST')return json(405,{error:'POST only'});
    if(!sameOrigin(req))return json(403,{error:'Origin not allowed'});
    const user=await userFrom(req);
    if(!user?.id)return json(401,{error:'Sign in required'});
    if(!await isOwner(user))return json(403,{error:'Owner only'});
    if(!await ready())return json(503,{error:'Authoritative publication unavailable'});
    if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||''))return json(415,{error:'JSON required'});
    try{
      const raw=await req.text();if(raw.length>12000)return json(413,{error:'Request too large'});const v=JSON.parse(raw);
      const allowed=operation==='publish'?['day','idempotencyKey','expectedRevision','legs','combinedQuoteId','decimalOdds']:operation==='verify'?['publicationId','expectedRevision']:[];
      if(!v||Array.isArray(v)||!allowed.length||Object.keys(v).some(k=>!allowed.includes(k)))return json(400,{error:'Only publication identity fields allowed'});
      if(operation==='publish'&&(!Array.isArray(v.legs)||v.legs.some(l=>!l||Object.keys(l).some(k=>!['id','quoteId','line','decimalOdds'].includes(k)))))return json(400,{error:'Source-controlled leg fields only'});
      const actor={id:user.id,owner:true};
      const result=operation==='publish'?await publishOfficialTiffanyPick(v,{actor,transaction,clock,loadBaseProgress,resolveQuote,makeId}):
        await verifyOfficialTiffanyPublication({...v,actor,transaction,clock,loadOfficialFinal});
      return json(200,result);
    }catch{return json(409,{error:'No authoritative publication or settlement receipt'})}
  }
}
