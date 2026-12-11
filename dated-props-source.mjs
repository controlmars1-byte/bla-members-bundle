import {datedPropsView} from './site/daily-props/slate.mjs';

/**
 * One owner-configured, display-cleared main-market slate. Never query or infer book
 * availability from a provider tier, and never copy official picks or personal legs.
 */
export function createDatedPropsSource(raw,approvedRaw){
 let records=[];
 const approved=typeof approvedRaw==='string'?approvedRaw.split(',').map(s=>s.trim()).filter(s=>/^[a-z0-9][a-z0-9_-]{2,60}$/i.test(s)):[];
 if(approved.length&&typeof raw==='string'&&raw.length<=1000000){
  try{
   const parsed=JSON.parse(raw);
   if(Array.isArray(parsed)&&parsed.length<=5000)records=parsed;
  }catch{/* absent or invalid source fails closed */}
 }
 return (now=Date.now())=>{
  const view=datedPropsView(records,{now,approvedSources:approved});
  return view?{...view,sourceConfigured:approved.length>0&&records.length>0,generatedAt:new Date(now).toISOString()}:null;
 };
}
