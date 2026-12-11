// Private, read-only TV tracking for already placed personal entries.
// Does not place, settle or edit any wager, Coins, bankroll or shared pick.
import {normalizePersonalTvEntry} from "./site/tv-tracker/stats.mjs";
export {normalizePersonalTvEntry,personalTvProgress} from "./site/tv-tracker/stats.mjs";
export function privateTrackerScope(memberId){
 if(typeof memberId!=='string'||!/^[-A-Za-z0-9_:]{1,120}$/.test(memberId))return null;
 return 'tv-personal-watch:'+memberId;
}
export function privateTvWatchStore(kv,{makeId,now=()=>new Date(),pending=new Map()}={}){
 const max=25;
 const denied=reason=>({ok:false,reason});
 const locked=(key,fn)=>{
  const inFlight=(pending.get(key)??Promise.resolve()).then(fn);
  const tail=inFlight.catch(()=>{});pending.set(key,tail);
  void tail.then(()=>{if(pending.get(key)===tail)pending.delete(key)});
  return inFlight;
 };
 const read=async key=>{
  const data=await kv.get(key);
  return Array.isArray(data?.entries)?data.entries:[];
 };
 return async function act({signedMemberId,op,value}={}){
  const key=privateTrackerScope(signedMemberId);
  if(!key)return denied('not-authenticated');
  if(!['list','add','remove'].includes(op))return denied('unsupported-action');
  if(op==='list')return {ok:true,entries:await read(key)};
  return locked(key,async()=>{
   const entries=await read(key);
   if(op==='remove'){
    if(typeof value!=='string'||!entries.some(e=>e.id===value))return denied('unknown-entry');
    const items=entries.filter(e=>e.id!==value);
    await kv.set(key,{entries:items});return {ok:true,entries:items};
   }
   const v=normalizePersonalTvEntry(value);
   if(!v)return denied('unsupported-or-invalid-entry');
   if(entries.length>=max)return denied('tracker-full');
   if(typeof makeId!=='function')return denied('tracker-unavailable');
   const id=makeId();
   if(typeof id!=='string'||!/^[-0-9a-z]{8,80}$/i.test(id)||entries.some(e=>e.id===id))return denied('tracker-unavailable');
   const labels={};
   for(const key of ['gameLabel','playerLabel']){
    if(typeof value[key]==='string'&&value[key].trim())labels[key]=value[key].trim().slice(0,110);
   }
   const row={id,...v,...labels,addedAt:now().toISOString()};
   await kv.set(key,{entries:[row,...entries]});
   return {ok:true,entry:row};
  });
 };
}
