// Verified fourth-quarter playing time for finished games. Read-only context for the results page:
// it never grades, settles or explains anything. No proof means no record (shown as unknown).
import {getESPNIdentity,exactGame,scheduleDays} from './bdl-tv-tracker-feed.mjs';
const espn='https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary';
const bdl='https://api.balldontlie.io';
const clean=x=>typeof x==='string'?x.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase():'';
const TEAM_QUARTER_SECONDS=5*12*60;
const DAY=86400000;

// The provider sends either exact "MM:SS" or a rounded whole minute. Only MM:SS can prove zero seconds.
export function exactSeconds(min){
 const m=typeof min==='string'?/^(\d{1,3}):([0-5]\d)$/.exec(min.trim()):null;
 return m?Number(m[1])*60+Number(m[2]):null;
}
function rowsByPlayer(rows,g){
 if(!Array.isArray(rows)||!rows.length)return null;
 const out=new Map();
 for(const r of rows){
  const x=r?.game;
  if(x?.id!==g.id||x.date!==g.date||x.season!==g.season||x.home_team_id!==g.h||x.visitor_team_id!==g.a)return null;
  if(!Number.isSafeInteger(r.player?.id)||![g.h,g.a].includes(r.team?.id)||out.has(r.player.id))return null;
  out.set(r.player.id,{name:clean(`${r.player.first_name??''} ${r.player.last_name??''}`),teamId:r.team.id,min:r.min});
 }
 return out;
}
/** Pure: ESPN player ID -> verified record. `full` is period 0 and `fourth` is period 4 of the same final. */
export function quarterRecords({espnGameId,identity,game,full,fourth}){
 const all=rowsByPlayer(full,game),q4=rowsByPlayer(fourth,game),out=new Map();
 // Overtime minutes would hide inside the full-game total, so those games stay unknown.
 if(!all||!q4||game.period!==4)return out;
 // A missing fourth-quarter row proves nothing alone. It does once that team's rows fill all 60 player-minutes.
 const accounted=teamId=>{
  let sum=0;
  for(const r of q4.values())if(r.teamId===teamId){const s=exactSeconds(r.min);if(s===null)return false;sum+=s;}
  return sum===TEAM_QUARTER_SECONDS;
 };
 for(const p of identity.players){
  if(identity.players.filter(x=>x.name===p.name&&x.team===p.team).length!==1)continue;
  const teamId=p.team===identity.home?game.h:p.team===identity.away?game.a:null;
  const found=[...all].filter(([,r])=>r.name===p.name&&r.teamId===teamId);
  if(found.length!==1)continue;
  const [bdlId,row]=found[0],total=exactSeconds(row.min),last=q4.get(bdlId);
  if(total===null||(last&&last.teamId!==teamId))continue;
  const q4Seconds=last?exactSeconds(last.min):accounted(teamId)?0:null;
  if(q4Seconds===null||q4Seconds>720||q4Seconds>total)continue;
  out.set(String(p.id),{gameId:espnGameId,playerId:String(p.id),q1ToQ3Seconds:total-q4Seconds,q4Seconds,source:'balldontlie_box_quarter'});
 }
 return out;
}
export function createBdlQuarterMinutes(key,{request=fetch,now=()=>Date.now(),waitMs=2500}={}){
 const token=typeof key==='string'?key.trim():'',cache=new Map();
 let queue=Promise.resolve();
 async function get(url,auth){
  const r=await request(url,{headers:auth?{Accept:'application/json',Authorization:token}:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(4500)});
  return r.ok?await r.json():null;
 }
 const page=j=>Array.isArray(j?.data)&&j.data.length<=100&&j.meta?.next_cursor==null?j.data:null;
 async function load(espnGameId){
  const e=new URL(espn);e.searchParams.set('event',espnGameId);
  const identity=getESPNIdentity(await get(e,false),espnGameId);
  if(!identity)return null;
  const days=scheduleDays(identity.tip),s=new URL('/v1/games',bdl);
  for(const d of days)s.searchParams.append('dates[]',d);
  s.searchParams.set('per_page','100');
  const games=page(await get(s,true)),g=games&&exactGame(games,identity,days);
  if(!g||g.state!=='final')return null;
  const stats=async period=>{
   const u=new URL('/v1/stats',bdl);
   u.searchParams.set('per_page','100');u.searchParams.set('game_ids[]',String(g.id));u.searchParams.set('period',String(period));
   return page(await get(u,true));
  };
  const full=await stats(0),fourth=await stats(4);
  if(!full||!fourth)return null;
  return quarterRecords({espnGameId,identity,game:{...g,period:games.find(x=>x.id===g.id)?.period},full,fourth});
 }
 // One game at a time keeps this well behind the live feeds that share the same data plan.
 function read(id){
  const hit=cache.get(id);
  if(hit&&(hit.task||hit.until>now()))return hit;
  if(!hit&&cache.size>=300)cache.delete(cache.keys().next().value);
  const slot={value:null,until:0,task:null};
  cache.set(id,slot);
  slot.task=queue=queue.then(()=>load(id)).catch(()=>null).then(v=>{slot.value=v;slot.until=now()+(v?.size?DAY:600000);slot.task=null;});
  return slot;
 }
 // Late answers are kept for the next refresh rather than holding the results page up.
 async function quarterMinutes(eventIds){
  const ids=token?[...new Set(eventIds)].filter(x=>/^\d{7,12}$/.test(x)).slice(0,20):[];
  const slots=ids.map(id=>[id,read(id)]),busy=slots.map(([,s])=>s.task).filter(Boolean);
  if(busy.length){let t;await Promise.race([Promise.all(busy),new Promise(r=>{t=setTimeout(r,waitMs);})]);clearTimeout(t);}
  return new Map(slots.filter(([,s])=>s.value).map(([id,s])=>[id,s.value]));
 }
 // Guest reads cannot queue a provider request or await in-flight work.
 quarterMinutes.cached = eventIds => new Map(eventIds.filter(id=>cache.get(id)?.value).map(id=>[id,cache.get(id).value]));
 return quarterMinutes;
}
