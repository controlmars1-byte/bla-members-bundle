import { cardFingerprint } from './bdl-active-research.mjs';

const KEY='ck_bdl_verified_display_snapshot_v1';
const ttl=6*60*60*1000;
const whole=Number.isSafeInteger;
const validPct=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=100;

function displayFields(x){
  const fields={}, exactSplits={}, statSamples={};
  for(const [k,n] of [['l5',5],['l10',10]]){
    const z=x?.exactSplits?.[k],q=x?.statSamples?.[k];
    if(!whole(z?.hit)||!whole(z.of)||z.hit<0||z.of<1||z.of>n||z.hit>z.of||
       q?.games!==n||q.pushes!==n-z.of)continue;
    exactSplits[k]={hit:z.hit,of:z.of};statSamples[k]={games:n,pushes:q.pushes};
  }
  if(Object.keys(exactSplits).length){fields.exactSplits=exactSplits;fields.statSamples=statSamples;}
  for(const [key,sample] of [['seasonPct','seasonSample'],['h2h','h2hSample']]){
    if(validPct(x?.[key])&&whole(x?.[sample])&&x[sample]>0&&x[sample]<=200){
      fields[key]=x[key];fields[sample]=x[sample];
    }
  }
  return Object.keys(fields).length?fields:null;
}
function activeRows(rows,now){
  const map=new Map(),duplicates=new Set();
  for(const r of rows.slice(0,60)){
    if(typeof r?.id!=='string'||!r.id||r.id.length>100||!(Date.parse(r.tipAEDT)>now))continue;
    if(map.has(r.id))duplicates.add(r.id);
    map.set(r.id,cardFingerprint(r));
  }
  for(const k of duplicates)map.delete(k);
  return map;
}
function readRows(snapshot,rows,now){
  const live=activeRows(rows,now),out=new Map(), seen=new Set();
  if(snapshot?.version!==1||!Array.isArray(snapshot.entries)||snapshot.entries.length>60)return out;
  for(const x of snapshot.entries){
    if(seen.has(x?.id)){out.delete(x?.id);continue;}
    seen.add(x?.id);
    if(!live.has(x?.id)||x.fingerprint!==live.get(x.id)||!whole(x.verifiedAt)||
       x.verifiedAt>now||now-x.verifiedAt>ttl)continue;
    const fields=displayFields(x.fields);
    if(fields)out.set(x.id,{fingerprint:x.fingerprint,fields,verifiedAt:x.verifiedAt});
  }
  return out;
}

/** Private display cache only. Never imported into card records or made public. */
export async function refreshStatSnapshot({store,rows,refresh,install,now=()=>Date.now(),durable=false}){
  let retained=new Map();
  if(durable){
    try{retained=readRows(await store.get(KEY),rows,now());}catch{/* storage outage does not block provider */}
  }
  const restored=retained.size;
  if(restored)install(retained);
  const result=await refresh();
  const checked=now(), live=activeRows(rows,checked), archive=[];
  for(const [id,e] of result.cards){
    const fields=displayFields(e.fields);
    if(fields&&live.get(id)===e.fingerprint){
      archive.push({id,fingerprint:e.fingerprint,fields,verifiedAt:checked});
      retained.delete(id);
    }
  }
  for(const [id,e] of retained){
    if(live.get(id)!==e.fingerprint||checked-e.verifiedAt>ttl)continue;
    if(!result.cards.has(id))result.cards.set(id,e);
    archive.push({id,...e});
  }
  install(result.cards);
  let stored=0;
  if(durable&&archive.some(x=>x.verifiedAt===checked)){
    try{await store.set(KEY,{version:1,entries:archive.slice(0,60)});stored=Math.min(archive.length,60);}catch{/* display still works */}
  }
  return {...result.summary,restored,stored};
}
