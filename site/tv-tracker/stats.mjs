const statKeys=Object.freeze({PTS:['pts'],REB:['reb'],AST:['ast'],BLK:['blk'],STL:['stl'],FG3M:['fg3m'],FG2M:['fgm','fg3m'],FG2A:['fga','fg3a'],DD:['pts','reb','ast','stl','blk'],PR:['pts','reb'],PA:['pts','ast'],RA:['reb','ast'],PRA:['pts','reb','ast']});
const gameId=x=>typeof x==='string'&&/^\d{7,12}$/.test(x);
const playerId=x=>typeof x==='string'&&/^\d{1,12}$/.test(x);
const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const notes=x=>typeof x==='string'?x.trim().slice(0,140):'';
export function normalizePersonalTvEntry(input){
 if(!input||typeof input!=='object'||!gameId(input.gameId))return null;
 const title=notes(input.title);
 if(!Object.hasOwn(statKeys,input.market)||!playerId(input.playerId)||
   !['over','under','at-least'].includes(input.side)||!num(input.line)||input.line>300||
   !Number.isInteger(input.line*2)||(input.side==='at-least'&&!Number.isInteger(input.line))||
   (input.market==='DD'&&(input.side!=='at-least'||input.line!==2)))return null;
 return {gameId:input.gameId,playerId:input.playerId,market:input.market,side:input.side,line:input.line,...(title?{title}:{})};
}
export function personalTvProgress(entry,feed){
 const e=normalizePersonalTvEntry(entry);
 if(!e)return {state:'invalid',actual:null};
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

const stat = value => {
 const normalized=String(value??'').trim();
 return /^\d{1,4}$/.test(normalized) ? Number(normalized) : null;
};
const shot = value => {
 const pair=/^(\d{1,3})-(\d{1,3})$/.exec(String(value??''));
 return pair && Number(pair[1])<=Number(pair[2]) ? [Number(pair[1]),Number(pair[2])] : [null,null];
};
export function espnTrackerPlayers(summary,expectedId){
 const competition=summary?.header?.competitions?.[0];
 if(String(competition?.id??'')!==String(expectedId))return [];
 const result=[];
 for(const team of summary?.boxscore?.players??[]){
 for(const group of team.statistics??[]){
  const keys=Array.isArray(group.keys)?group.keys:[];
  for(const row of group.athletes??[]){
   const id=String(row.athlete?.id??''), name=String(row.athlete?.displayName??'').trim();
   if(!playerId(id)||!name)continue;
   const get=key=>row.stats?.[keys.indexOf(key)];
   const [fgm,fga]=shot(get('fieldGoalsMade-fieldGoalsAttempted'));
   const [fg3m,fg3a]=shot(get('threePointFieldGoalsMade-threePointFieldGoalsAttempted'));
   const minutes=String(get('minutes')??'').trim();
   const stats={pts:stat(get('points')),reb:stat(get('rebounds')),ast:stat(get('assists')),
    blk:stat(get('blocks')),stl:stat(get('steals')),fgm,fga,fg3m,fg3a};
   const appeared=row.didNotPlay===true?false:(/^\d{1,3}(?::[0-5]\d)?$/.test(minutes)&&/[1-9]/.test(minutes)||
    Object.values(stats).some(v=>v>0)||row.active===true)?true:null;
   result.push({id,name,team:String(team.team?.abbreviation??''),appeared,stats});
  }
 }
 }
 return result;
}
export function trackedGameStatus(game){
 if(game?.state==='pre')return 'pregame';
 if(game?.state==='in')return 'live';
 if(game?.completed===true&&/^STATUS_FINAL(?:_OT)?$/.test(game.status??''))return 'final';
 return 'unavailable';
}
