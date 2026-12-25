// Server-only, ephemeral, read-only evidence from responses the existing
// pipeline already fetched. No network calls, credentials, persistence, member
// data or production authorization; deliberately not included in public slate.
const pos=n=>Number.isSafeInteger(n)&&n>0;
const iso=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(s)&&Number.isFinite(Date.parse(s));
const tri=s=>typeof s==='string'&&/^[A-Z]{3}$/.test(s);
const plain=s=>typeof s==='string'&&s.trim().length>0;
const fresh=(v,now,max)=>v&&Number.isFinite(now)&&Number.isFinite(v.capturedAt)&&v.capturedAt<=now&&now-v.capturedAt<max;
const direct=r=>r?.ok===true&&r.status===200&&Array.isArray(r.json?.data);
const authorizedError=r=>r?.status===401||r?.status===403;
const complete=r=>direct(r)&&r.json.meta&&Object.hasOwn(r.json.meta,'next_cursor')&&r.json.meta.next_cursor===null;
function gameRow(x){
 if(!pos(x?.id)||!iso(x.datetime)||!tri(x.visitor_team?.abbreviation)||!tri(x.home_team?.abbreviation)||x.visitor_team.abbreviation===x.home_team.abbreviation)return null;
 return {id:x.id,datetime:x.datetime,visitor_team:{abbreviation:x.visitor_team.abbreviation},home_team:{abbreviation:x.home_team.abbreviation},status_state:x.status_state,postponed:x.postponed};
}
function playerRow(x){
 if(!pos(x?.id)||!plain(x.first_name)||!plain(x.last_name)||!tri(x.team?.abbreviation))return null;
 return {id:x.id,first_name:x.first_name,last_name:x.last_name,team:{abbreviation:x.team.abbreviation}};
}
function offerRow(x){
 if(!pos(x?.id)||!pos(x.game_id)||!pos(x.player_id))return null;
 return {id:x.id,game_id:x.game_id,player_id:x.player_id,vendor:x.vendor,updated_at:x.updated_at,prop_type:x.prop_type,line_value:x.line_value,
   market:{type:x.market?.type,over_odds:x.market?.over_odds,under_odds:x.market?.under_odds,odds:x.market?.odds}};
}
function unique(rows){return rows.every(Boolean)&&new Set(rows.map(r=>r.id)).size===rows.length;}
export function createBdlHydrationEvidence({clock=()=>Date.now()}={}){
 let games=null,players=null;const odds=new Map();
 const clear=()=>{games=null;players=null;odds.clear()};
 const observeGames=response=>{
   if(authorizedError(response)){clear();return}
   const at=clock();
   if(!complete(response)||!Number.isFinite(at)||response.json.data.length>50){games=null;odds.clear();return}
   const rows=response.json.data.map(gameRow);
   if(!rows.length||!unique(rows)){games=null;odds.clear();return}
   games={source:'BALLDONTLIE:/v1/games',capturedAt:at,rows};
   for(const k of odds.keys())if(!rows.some(r=>r.id===k))odds.delete(k);
 };
 const observePlayerPages=pages=>{
   if(!Array.isArray(pages)||pages.length<1||pages.length>8){players=null;return}
   if(pages.some(x=>authorizedError(x.response))){clear();return}
   const rows=[],seen=new Set();let cursor=null;
   for(let i=0;i<pages.length;i++){
     const {requestedCursor,response,capturedAt}=pages[i];
     if(!direct(response)||!Number.isFinite(capturedAt)||capturedAt>clock()||requestedCursor!==cursor||response.json.data.length>100||
        !response.json.meta||!Object.hasOwn(response.json.meta,'next_cursor')){players=null;return}
     rows.push(...response.json.data.map(playerRow));const next=response.json.meta.next_cursor;
     if(next===null){if(i!==pages.length-1){players=null;return}cursor=null;break}
     if(!['string','number'].includes(typeof next)||!String(next)||seen.has(String(next))||i===pages.length-1){players=null;return}
     seen.add(String(next));cursor=String(next);
   }
   if(cursor!==null||!rows.length||!unique(rows)){players=null;return}
   players={source:'BALLDONTLIE:/v1/players/active',capturedAt:Math.min(...pages.map(p=>p.capturedAt)),complete:true,rows};
 };
 const observeOdds=(gameId,response)=>{
   if(authorizedError(response)){clear();return}
   const at=clock();
   if(!pos(gameId)||!direct(response)||response.json.meta?.next_cursor!=null||!Number.isFinite(at)||response.json.data.length>10000||
     !games?.rows.some(r=>r.id===gameId)){odds.delete(gameId);return}
   const rows=response.json.data.map(offerRow);
   if(!rows.length||!unique(rows)||rows.some(r=>r.game_id!==gameId)){odds.delete(gameId);return}
   if(odds.size>=16&&!odds.has(gameId)){odds.clear();return}
   odds.set(gameId,{source:'BALLDONTLIE:/v2/odds/player_props',capturedAt:at,gameId,rows});
 };
 function read(){
   const now=clock();
   if(!fresh(games,now,1800000)||!fresh(players,now,21600000)||!players.complete)return null;
   const providerOdds=[...odds.values()].filter(o=>fresh(o,now,1800000)&&games.rows.some(g=>g.id===o.gameId));
   if(!providerOdds.length)return null;
   return structuredClone({providerGames:games,providerPlayers:players,providerOdds});
 }
 return {observeGames,observePlayerPages,observeOdds,read,clear};
}
