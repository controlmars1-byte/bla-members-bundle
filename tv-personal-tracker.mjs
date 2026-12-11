// Private, read-only TV tracking for already placed personal entries.
// Does not place, settle or edit any wager, Coins, bankroll or shared pick.
const statKeys=Object.freeze({PTS:['pts'],REB:['reb'],AST:['ast'],BLK:['blk'],STL:['stl'],FG3M:['fg3m'],FG2M:['fgm','fg3m'],FG2A:['fga','fg3a'],DD:['pts','reb','ast','stl','blk'],PR:['pts','reb'],PA:['pts','ast'],RA:['reb','ast'],PRA:['pts','reb','ast']});
const gameId=x=>typeof x==='string'&&/^\d{7,12}$/.test(x);
const playerId=x=>typeof x==='string'&&/^\d{1,12}$/.test(x);
const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const notes=x=>typeof x==='string'?x.trim().slice(0,140):'';
export function privateTrackerScope(memberId){
 if(typeof memberId!=='string'||!/^[-A-Za-z0-9_:]{1,120}$/.test(memberId))return null;
 return 'tv-personal-watch:'+memberId;
}
export function normalizePersonalTvEntry(input){
 if(!input||typeof input!=='object'||!gameId(input.gameId))return null;
 const title=notes(input.title);
 if(input.market==='OTHER')return title?{market:'OTHER',gameId:input.gameId,title}:null;
 if(!Object.hasOwn(statKeys,input.market)||!playerId(input.playerId)||
   !['over','under','at-least'].includes(input.side)||!num(input.line)||input.line>300||
   !Number.isInteger(input.line*2)||(input.side==='at-least'&&!Number.isInteger(input.line))||
   (input.market==='DD'&&(input.side!=='at-least'||input.line!==2)))return null;
 return {gameId:input.gameId,playerId:input.playerId,market:input.market,side:input.side,line:input.line,...(title?{title}:{})};
}
export function personalTvProgress(entry,feed){
 const e=normalizePersonalTvEntry(entry);
 if(!e)return {state:'invalid',actual:null};
 if(e.market==='OTHER')return {state:'manual',actual:null};
 if(feed?.gameId!==e.gameId||!Array.isArray(feed.players))return {state:'waiting-for-feed',actual:null};
 const hits=feed.players.filter(p=>p?.id===e.playerId);
 if(hits.length!==1)return {state:'waiting-for-player',actual:null};
 const p=hits[0];
 if(p.appeared===false)return {state:feed.state==='final'?'did-not-play':'waiting-for-player',actual:null};
 const values=statKeys[e.market].map(key=>p.stats?.[key]);
 if(p.appeared!==true||values.some(x=>!num(x)||!Number.isInteger(x)))return {state:'waiting-for-feed',actual:null};
 const actual=e.market==='FG2M'||e.market==='FG2A'?values[0]-values[1]:
   e.market==='DD'?values.filter(v=>v>=10).length:values.reduce((a,b)=>a+b,0);
 if(actual<0)return {state:'waiting-for-feed',actual:null};
 const meets=e.side==='over'?actual>e.line:e.side==='under'?actual<e.line:actual>=e.line;
 const state=feed.state!=='final'?'tracking':meets?'met':e.side!=='at-least'&&actual===e.line?'equal':'not-met';
 return {state,actual,meets};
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
   const row={id,...v,addedAt:now().toISOString()};
   await kv.set(key,{entries:[row,...entries]});
   return {ok:true,entry:row};
  });
 };
}
