// Read-only personal Tracker display. Shared caches contain sports facts, never member entries.
import {normalizePersonalTvEntry,personalTvProgress,espnTrackerPlayers} from './site/tv-tracker/stats.mjs';
const espn='https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary';
const bdl='https://api.balldontlie.io';
const et=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const id=n=>Number.isSafeInteger(n)&&n>0;
const espnId=x=>typeof x==='string'&&/^\d{7,12}$/.test(x);
const timestamp=x=>typeof x==='string'&&/(?:Z|[+-]\d{2}:\d{2})$/i.test(x)?Date.parse(x):NaN;
const clean=x=>typeof x==='string'?x.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase():'';
const alias=Object.freeze({GS:'GSW',NO:'NOP',NY:'NYK',SA:'SAS',UTAH:'UTA',WSH:'WAS',PHO:'PHX',BRK:'BKN',CHO:'CHA'});
const team=x=>typeof x==='string'&&/^[A-Z]{2,4}$/.test(x)?alias[x]??x:null;
const numeric=x=>Number.isSafeInteger(x)&&x>=0&&x<=999?x:null;
const posMin=x=>typeof x==='string'&&/^\d{1,3}(?::[0-5]\d)?$/.test(x)&&/[1-9]/.test(x);
const utcDay=x=>new Date(x).toISOString().slice(0,10);
const etDay=x=>Object.fromEntries(et.formatToParts(x).map(r=>[r.type,r.value]));
export const scheduleDays=t=>{const p=etDay(t);return [...new Set([p.year+'-'+p.month+'-'+p.day,utcDay(t)])].sort()};
const unavailable=e=>({id:e.id,phase:'unavailable',state:'waiting-for-feed',actual:null});
const routePlayer=e=>normalizePersonalTvEntry(e)&&/^[a-z0-9-]{8,80}$/i.test(e?.id??'');
const integerStats=['pts','reb','ast','blk','stl','fgm','fga','fg3m','fg3a'];
const liveStates=new Set(['in_progress','final']);

// A failed or unavailable refresh never returns stale statistics as live.
function sharedTtl(load,{now,ttl,max=256}){
 const cache=new Map();
 return function read(key,input){
  const hit=cache.get(key);
  if(hit?.task)return hit.task;
  if(hit&&hit.until>now())return Promise.resolve(hit.value);
  if(!hit&&cache.size>=max){
   const first=[...cache].find(([,v])=>!v.task);
   if(!first)return Promise.resolve(null);
   cache.delete(first[0]);
  }
  const slot={};
  cache.set(key,slot);
  slot.task=Promise.resolve().then(()=>load(input)).catch(()=>null).then(value=>{
   slot.observedAt=now();slot.until=slot.observedAt+ttl(value);
   slot.value=value;slot.task=null;return value;
  });
  return slot.task;
 };
}
export function getESPNIdentity(payload,gameId){
 const games=payload?.header?.competitions;
 if(String(payload?.header?.id??gameId)!==gameId||!Array.isArray(games)||games.length!==1)return null;
 const g=games[0],tip=timestamp(g.date),ordered=g.competitors?.map(x=>[x.homeAway,team(x?.team?.abbreviation)]);
 if(String(g?.id??'')!==gameId||!Number.isFinite(tip)||ordered?.length!==2)return null;
 const a=ordered.filter(x=>x[0]==='away'),h=ordered.filter(x=>x[0]==='home');
 if(a.length!==1||h.length!==1||!a[0][1]||!h[0][1]||a[0][1]===h[0][1])return null;
 const players=espnTrackerPlayers(payload,gameId).map(p=>({id:p.id,name:clean(p.name),team:team(p.team)}));
 return {tip,away:a[0][1],home:h[0][1],players};
}
export function exactGame(games,identity,days){
 const matches=games.filter(g=>days.includes(g?.date)&&timestamp(g.datetime)===identity.tip&&
  team(g.visitor_team?.abbreviation)===identity.away&&team(g.home_team?.abbreviation)===identity.home);
 if(matches.length!==1)return null;
 const g=matches[0],a=g.visitor_team.id,h=g.home_team.id;
 return [g.id,a,h].every(id)&&a!==h&&Number.isSafeInteger(g.season)&&g.postponed===false
  ?{id:g.id,a,h,date:g.date,season:g.season,state:g.status_state}:null;
}
function normalizedSnapshot(rows,g,observedAt){
 if(!rows.length||rows.length>100)return null;
 const phases=new Set(),players=[];
 for(const r of rows){
  const game=r?.game;
  if(game?.id!==g.id||game.date!==g.date||game.season!==g.season||
     game.home_team_id!==g.h||game.visitor_team_id!==g.a||game.postponed!==false||
     !liveStates.has(game.status_state))return null;
  phases.add(game.status_state);
  const playerName=clean([r.player?.first_name??'',r.player?.last_name??''].join(' '));
  if(!playerName||!id(r.player?.id)||![g.h,g.a].includes(r.team?.id))continue;
  const stats=Object.fromEntries(integerStats.map(k=>[k,numeric(r[k])]));
  if(stats.fgm!=null&&stats.fga!=null&&stats.fgm>stats.fga)stats.fgm=stats.fga=null;
  if(stats.fg3m!=null&&stats.fg3a!=null&&stats.fg3m>stats.fg3a)stats.fg3m=stats.fg3a=null;
  players.push({id:r.player.id,name:playerName,teamId:r.team.id,appeared:posMin(r.min)?true:null,stats});
 }
 if(phases.size!==1)return null;
 return {phase:phases.has('final')?'final':'live',players,observedAt};
}
function projectPlayer(entry,identity,g,snapshot){
 const phase=snapshot.phase;
 if(phase==='pregame')return {id:entry.id,phase,state:'not-started',actual:null,source:'balldontlie',observedAt:snapshot.observedAt};
 const player=identity.players.filter(p=>p.id===entry.playerId);
 if(player.length!==1||![identity.home,identity.away].includes(player[0].team))return {...unavailable(entry),phase};
 const p=player[0];
 // Names are compared exactly after Unicode, whitespace and case normalization; team
 // and fixture must match. Ambiguity never resolves by last name, a guessed ID or rank.
 if(identity.players.filter(x=>x.name===p.name&&x.team===p.team).length!==1)return {...unavailable(entry),phase};
 const teamId=p.team===identity.home?g.h:g.a;
 const candidates=snapshot.players.filter(x=>x.name===p.name&&x.teamId===teamId);
 if(candidates.length!==1||snapshot.players.filter(x=>x.id===candidates[0].id).length!==1)return {...unavailable(entry),phase};
 const mapped=candidates[0];
 const result=personalTvProgress(entry,{gameId:entry.gameId,state:phase,players:[{...mapped,id:p.id}]});
 return {id:entry.id,phase,state:result.state,actual:result.actual,source:result.actual===null?null:'balldontlie',observedAt:snapshot.observedAt};
}
export function createBdlTrackerFeed(key,{request=fetch,now=()=>Date.now(),liveTtl=8000}={}){
 const token=typeof key==='string'?key.trim():'';
 async function get(url,auth=false){
  const headers=auth?{Accept:'application/json',Authorization:token}:{Accept:'application/json'};
  const r=await request(url,{headers,redirect:'error',signal:AbortSignal.timeout(4500)});
  return r.ok?await r.json():null;
 }
 const schedule=sharedTtl(async days=>{
  const url=new URL('/v1/games',bdl);
  for(const day of days)url.searchParams.append('dates[]',day);
  url.searchParams.set('per_page','100');
  const j=await get(url,true);
  return Array.isArray(j?.data)&&j.data.length<=100&&j.meta?.next_cursor==null?j.data:null;
 },{now,ttl:v=>v?120000:6000,max:32});
 const identity=sharedTtl(async gameId=>{
  const url=new URL(espn);url.searchParams.set('event',gameId);
  return getESPNIdentity(await get(url),gameId);
 },{now,ttl:v=>v?20000:6000});
 const stats=sharedTtl(async g=>{
  const url=new URL('/v1/stats',bdl);
  url.searchParams.set('per_page','100');url.searchParams.set('game_ids[]',String(g.id));
  const j=await get(url,true);
  return Array.isArray(j?.data)&&j.meta?.next_cursor==null?normalizedSnapshot(j.data,g,new Date(now()).toISOString()):null;
 },{now,ttl:v=>v?.phase==='final'?600000:v?liveTtl:6000});
 async function game(espnGameId){
  if(!token||!espnId(espnGameId))return null;
  const i=await identity(espnGameId,espnGameId);
  // Saved games can still be resolved independently of the rolling ESPN TV slate.
  const age=i?now()-i.tip:NaN;
  if(!i||age>120*86400000||age< -7*86400000)return null;
  const days=scheduleDays(i.tip);
  const games=await schedule(days.join(','),days);
  const g=games&&exactGame(games,i,days);
  if(!g||!['scheduled','in_progress','final'].includes(g.state))return null;
  // After scheduled tip, ask the stats endpoint even while the schedule cache lags.
  const snap=g.state==='scheduled'&&now()<i.tip
    ?{phase:'pregame',observedAt:null}:await stats(g.id,g);
  return snap?{identity:i,game:g,snapshot:snap}:null;
 }
 // Each result is derived only for the caller's server-read entries.
 return async function project(entries){
  const own=Array.isArray(entries)?entries.filter(routePlayer).slice(0,25):[];
  const group=[...new Set(own.map(e=>e.gameId))];
  const map=new Map(await Promise.all(group.map(async gameId=>[gameId,await game(gameId).catch(()=>null)])));
  return own.map(entry=>{
   const value=map.get(entry.gameId);
   return value?projectPlayer(entry,value.identity,value.game,value.snapshot):unavailable(entry);
  });
 };
}
