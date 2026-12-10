// Local-only shadow spike. This module has no server route/overlay/storage hook.
import {runOnBdlRateGate} from "./bdl-card-counts.mjs";
import {collectBdlMemberShotChart} from "./bdl-shot-window-collector.mjs";
const provider="https://api.balldontlie.io";
const SHOT_PATH="/nba/v1/shot_charts";
const reasons=new Set([
  "both-windows-green","market-ineligible","source-not-approved","identity-unverified",
  "stats-coverage-incomplete","stats-row-mismatch","stats-participation-or-attempts-unverified",
  "last-five-not-confirmed","head-to-head-not-confirmed","no-head-to-head-in-window",
  "request-budget","fixture-join-mismatch","shot-pagination-budget","shot-page-invalid",
  "shot-row-mismatch","shot-box-total-mismatch","last-five-no-green","head-to-head-no-green",
  "provider-unavailable","shadow-unavailable"
]);
export const SHADOW_SOURCE=Object.freeze({source:"balldontlie",provider,phase:"shadow-only",
  endpoints:Object.freeze(["/v1/games/{id}",SHOT_PATH]),metric:"court_zone_fg_v1",
  displayLabel:"Zone FG%",lookback:"same-season per verified context",rawMemberData:false});
const validId=/^[1-9]\d{0,14}$/;
const budget=(n,d,max)=>Number.isSafeInteger(n)&&n>0&&n<=max?n:d;
const report=(reason, requests=0, http=null, eligibility=false)=>Object.freeze({
  phase:"shadow-only",source:SHADOW_SOURCE.source,eligible:eligibility,
  reason:reasons.has(reason)?reason:"shadow-unavailable",requests,http
});
async function safeJson(response){
  const limit=524288;
  const size=Number(response.headers?.get?.("content-length"));
  if(size>limit||!response.body?.getReader)throw new Error("provider payload unavailable");
  const reader=response.body.getReader(), decoder=new TextDecoder();
  let bytes=0,out="";
  try {
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>limit)throw new Error("provider payload unavailable");
      out+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(out+decoder.decode());
  } finally { void reader.cancel().catch(()=>{}); }
}
function validate(path,params){
  if(!(params instanceof URLSearchParams))throw new Error("provider query unavailable");
  if(path!==SHOT_PATH){
    if(!/^\/v1\/games\/[1-9]\d{0,14}$/.test(path)||params.size)
      throw new Error("provider query unavailable");
  }else{
    const games=params.getAll("game_ids[]"),players=params.getAll("player_ids[]");
    const pages=params.getAll("per_page"),cursors=params.getAll("cursor");
    if(games.length<1||games.length>8||new Set(games).size!==games.length||
      players.length!==1||pages.length!==1||pages[0]!=="100"||cursors.length>1||
      ![...games,...players,...cursors].every(x=>validId.test(x))||
      params.size!==games.length+players.length+pages.length+cursors.length)
      throw new Error("provider query unavailable");
  }
  const url=new URL(path,provider);
  url.search=params.toString();
  return url;
}
/**
 * Create per-candidate query. Actual attempts (including gate retries) count
 * against <=12 and share the existing application rate gate. No key logs.
 * A deadline or operator abort prevents queued gate work from issuing HTTP.
 */
export function createShadowShotQuery(key,{deadlineMs,maxAttempts,now=Date.now,request=fetch,
    gate=runOnBdlRateGate}={}){
  const deadline=now()+budget(deadlineMs,180000,210000), max=budget(maxAttempts,12,12);
  let attempts=0,http=null;
  async function query(path,params){
    if(typeof key!=="string"||!key.trim())throw new Error("provider unavailable");
    const url=validate(path,params);
    const remaining=Math.ceil(deadline-now());
    if(remaining<=0||attempts>=max)throw new Error("provider unavailable");
    const wall=AbortSignal.timeout(remaining);
    let rejectWait;
    const stopped=new Promise((_,reject)=>{rejectWait=()=>reject(new Error("provider unavailable"));});
    wall.addEventListener("abort",rejectWait,{once:true});
    try {
      const pending=gate(async()=>{
        const before=Math.ceil(deadline-now());
        if(wall.aborted||before<=0||attempts>=max)throw new Error("provider unavailable");
        attempts++;
        const signal=AbortSignal.any([wall,AbortSignal.timeout(Math.min(before,7500))]);
        const res=await request(url,{headers:{Authorization:key.trim()},redirect:"error",signal});
        http=[200,401,403,429].includes(res.status)?res.status:null;
        if(!res.ok){
          void res.body?.cancel().catch(()=>{});
          return res;
        }
        // Consume/size/parse successful responses inside the serialization gate.
        // Gate still sees status and Retry-After for failed responses.
        const json=await safeJson(res);
        return {ok:true,status:res.status,headers:res.headers,json:()=>json};
      });
      const res=await Promise.race([pending,stopped]);
      if(!res?.ok)throw new Error("provider unavailable");
      return await res.json();
    } finally {wall.removeEventListener("abort",rejectWait);}
  }
  return Object.assign(query,{summary:()=>({attempts,http})});
}
/** Strict single object; never reports card, raw stats, zone values, IDs or keys. */
export async function readApprovedChartCandidate(context,query,acceptVerifiedInputs){
  if(!context||Array.isArray(context)||typeof query!=="function"||
    context.approvedSourceId!==SHADOW_SOURCE.source)
    return report("source-not-approved");
  try{
    let logical=0;
    const bounded=(path,params)=>{
      if(logical>=12)throw new Error("provider unavailable");
      logical++;
      return query(path,params);
    };
    const result=await collectBdlMemberShotChart({...context,sourceId:SHADOW_SOURCE.source,query:bounded});
    const info=typeof query.summary==="function"?query.summary():{};
    const attempts=Number.isSafeInteger(info.attempts)&&info.attempts>=0&&info.attempts<=12?
      info.attempts:Math.min(12,result.requests);
    if(result.eligible===true&&result.shotChartInputs&&typeof acceptVerifiedInputs==="function")acceptVerifiedInputs(result.shotChartInputs);
    return report(result.reason,attempts,[200,401,403,429].includes(info.http)?info.http:null,result.eligible===true);
  }catch{return report("shadow-unavailable");}
}
