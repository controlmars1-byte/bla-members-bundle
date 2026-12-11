// Private, read-only TV tracking for already placed personal entries.
// Does not place, settle or edit any wager, Coins, bankroll or shared pick.
const statKeys=Object.freeze({PTS:['pts'],REB:['reb'],AST:['ast'],BLK:['blk'],STL:['stl'],FG3M:['fg3m'],PR:['pts','reb'],PA:['pts','ast'],RA:['reb','ast'],PRA:['pts','reb','ast']});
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
   !Number.isInteger(input.line*2)||(input.side==='at-least'&&!Number.isInteger(input.line)))return null;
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
 const actual=values.reduce((a,b)=>a+b,0);
 const meets=e.side==='over'?actual>e.line:e.side==='under'?actual<e.line:actual>=e.line;
 const state=feed.state!=='final'?'tracking':meets?'met':e.side!=='at-least'&&actual===e.line?'equal':'not-met';
 return {state,actual,meets};
}
