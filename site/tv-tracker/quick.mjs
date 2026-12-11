import {normalizePersonalTvEntry,trackedGameStatus} from './stats.mjs';
const cleanName=text=>typeof text==='string'?text.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase():'';
const marketText=text=>text.normalize('NFC').toLowerCase().replace(/[‐‑−]/g,'-').trim()
 .replace(/\s*\+\s*/g,'+').replace(/\s+/g,' ');
const aliases=new Map();
for(const [market,names] of Object.entries({
 PTS:['points','pts'],REB:['rebounds','reb'],AST:['assists','ast'],STL:['steals','stl'],BLK:['blocks','blk'],
 FG3M:['threes','3s','3pm','3-pointers','3-pointers made','three-pointers','three-pointers made','three pointer makes'],
 FG2M:['2pm','two-pointers made','two point makes','two-point makes','2-pointers made'],
 FG2A:['2pa','two-point attempts','two-point field goal attempts','2-point attempts','2pt attempts'],
 PR:['pr','points+rebounds','points and rebounds'],PA:['pa','points+assists','points and assists'],
 RA:['ra','rebounds+assists','rebounds and assists','assists+rebounds','assists and rebounds'],
 PRA:['pra','points+rebounds+assists','points, rebounds and assists']
}))for(const name of names)aliases.set(name,market);

export function parseTrackerQuickEntry(text){
 if(typeof text!=='string'||text.length>170||/[\r\n]/.test(text))return null;
 const parts=text.split(/[·|—]/);
 if(parts.length!==2)return null;
 const playerName=parts[0].normalize('NFC').trim().replace(/\s+/g,' ');
 if(playerName.length>75||!/^\p{L}[\p{L}\p{M} .’'-]*$/u.test(playerName)||!playerName.includes(' '))return null;
 const prop=marketText(parts[1]);
 let market,side,line;
 if(['double-double','double double','dd'].includes(prop)){
  market='DD';side='at-least';line=2;
 }else{
  const suffix=/^(\d{1,3})\+\s*([a-z].*|[23][a-z-].*)$/.exec(prop);
  const explicit=/^(over|under|at least) (\d{1,3}(?:\.0|\.5)?) (.+)$/.exec(prop);
  if(suffix){market=aliases.get(suffix[2]);side='at-least';line=Number(suffix[1]);}
  else if(explicit){market=aliases.get(explicit[3]);side=explicit[1]==='at least'?'at-least':explicit[1];line=Number(explicit[2]);}
  else return null;
 }
 if(!normalizePersonalTvEntry({gameId:'900000001',playerId:'1',market,side,line}))return null;
 return {playerName,market,side,line};
}
const isActive=g=>{const s=trackedGameStatus(g);return s==='pregame'||s==='live'};
const rosterCoverage=(game,players)=>{
 if(!Array.isArray(players)||!game?.home||!game.away||game.home===game.away)return false;
 return [game.home,game.away].every(team=>players.some(p=>p?.team===team&&/^\d{1,12}$/.test(p.id)&&cleanName(p.name)));
};
/** Uses known active-game player lists, and only on explicit fill optionally
 * loads missing rosters via existing lookup with strict caps. An incomplete
 * or ambiguous candidate set never auto-selects a fixture/player. */
export async function resolveTrackerQuickPlayer(name,slate,getLineup,{timeoutMs=6000,stopped=()=>false}={}){
 const active=Array.isArray(slate)?slate.filter(isActive):[];
 if(!active.length||active.length>24||active.some(g=>!/^\d{7,12}$/.test(String(g.id)))||
   new Set(active.map(g=>String(g.id))).size!==active.length)return {reason:'use-selectors'};
 const wanted=cleanName(name);
 if(!wanted)return {reason:'use-selectors'};
 const plans=active.map(game=>({game,players:game.trackerPlayers}));
 const missing=plans.filter(p=>!rosterCoverage(p.game,p.players));
 if(missing.length>6||(missing.length&&typeof getLineup!=='function'))return {reason:'use-selectors'};
 if(missing.length){
  let i=0,expired=false,timer;
  const wait=new Promise(resolve=>{timer=setTimeout(()=>{expired=true;resolve()},timeoutMs)});
  const work=async()=>{
   while(i<missing.length&&!expired&&!stopped()){
    const next=missing[i++];
    try{next.players=await getLineup(next.game);}catch{next.players=null;}
   }
  };
  await Promise.race([Promise.all([work(),work()]),wait]);
  clearTimeout(timer);
  if(expired||stopped())return {reason:'use-selectors'};
 }
 if(plans.some(p=>!rosterCoverage(p.game,p.players)))return {reason:'use-selectors'};
 const hits=[];
 for(const {game,players} of plans){
  const variants=new Map();
  for(const p of players){
   if(cleanName(p?.name)!==wanted)continue;
   if(!/^\d{1,12}$/.test(p.id)||![game.home,game.away].includes(p.team))return {reason:'use-selectors'};
   const sameId=players.filter(row=>row?.id===p.id);
   if(sameId.some(q=>cleanName(q.name)!==wanted||q.team!==p.team))return {reason:'use-selectors'};
   variants.set(p.id,p);
  }
  for(const p of variants.values())hits.push({playerId:p.id,gameId:String(game.id),players});
 }
 return hits.length===1?{...hits[0],reason:'exact'}:{reason:hits.length?'ambiguous':'not-found'};
}
export function liveTrackerTargetReached(entry,progress,now=Date.now()){
 const e=normalizePersonalTvEntry(entry),n=progress?.actual;
 const at=typeof progress?.observedAt==='string'?Date.parse(progress.observedAt):NaN;
 if(!e||e.side==='under'||progress?.phase!=='live'||progress.state!=='tracking'||
  !['balldontlie','espn'].includes(progress.source)||!Number.isSafeInteger(n)||n<0||!Number.isFinite(at)||
  at>now+5000||now-at>30000)return false;
 return e.side==='over'?n>e.line:n>=e.line;
}
