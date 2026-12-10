// COURT KINGZ matchup research, based solely on completed BALLDONTLIE NBA box scores.
// Separate from player form, picks, settlement and odds.
import { normalizePropMarket } from './bdl-prop-stats.mjs';
const fields={pts:['pts'],reb:['reb'],ast:['ast'],fg3m:['fg3m'],fgm:['fgm'],
  pra:['pts','reb','ast'],pa:['pts','ast'],pr:['pts','reb']};
const id=n=>Number.isSafeInteger(n)&&n>0;
const stat=n=>Number.isSafeInteger(n)&&n>=0;
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s);
const mid=x=>{const a=[...x].sort((a,b)=>a-b),k=Math.floor(a.length/2);return a.length%2?a[k]:(a[k-1]+a[k])/2;};
const position=x=>typeof x==='string'?({G:'G',PG:'G',SG:'G',F:'F',SF:'F',PF:'F',C:'C'}[x.trim().toUpperCase()]??null):null;
function profile(r){
  const m=typeof r?.min==='string'&&/^\d{1,2}(?::[0-5]\d)?$/.test(r.min)?r.min.split(':').map(Number):[];
  const minutes=(m[0]??0)+(m[1]??0)/60;
  if(minutes<=0||minutes>75||!['fga','fta','turnover','ast'].every(k=>stat(r[k])))return null;
  return {minutes,usage:(r.fga+.44*r.fta+r.turnover)*36/minutes,passing:r.ast*36/minutes};
}
function gameOK(g,b){
  return date(g?.date)&&g.date<b.date&&id(g.id)&&g.id!==b.gameId&&g.season===b.season&&
    g.status_state==='final'&&g.postseason===false&&g.postponed===false&&
    !['preseason','playoffs','playin'].includes(g.season_type)&&g.ist_stage!=='Championship'&&
    (g.season_type!=='ist'||typeof g.ist_stage==='string');
}
export function calculateCkMatchupGrade(b,source){
  const stats=fields[normalizePropMarket(b?.market)], pos=position(b?.position);
  if(!stats||!pos||![b.playerId,b.opponentId,b.gameId].every(id)||
    !date(b.date)||!Number.isSafeInteger(b.season)||!stat(b.threshold*2)||
    typeof b.threshold!=='number'||!['over','under'].includes(b.side)||
    source?.source!=='balldontlie'||source.complete!==true||
    ![source.targetRows,source.opponentGames,source.comparisonRows].every(Array.isArray))return null;
  const {targetRows,opponentGames,comparisonRows}=source;
  const target=targetRows.filter(r=>r.player?.id===b.playerId&&gameOK(r.game,b))
    .sort((a,b)=>b.game.date.localeCompare(a.game.date)).slice(0,10);
  if(target.length!==10||new Set(target.map(r=>r.game.date)).size!==10)return null;
  const forms=target.map(profile);
  if(forms.some(x=>x===null))return null;
  const p=Object.fromEntries(['minutes','usage','passing'].map(k=>[k,mid(forms.map(x=>x[k]))]));
  const games=opponentGames.filter(g=>gameOK(g,b)&&[g.home_team?.id,g.visitor_team?.id].includes(b.opponentId))
    .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
  if(games.length!==10||new Set(games.map(g=>g.date)).size!==10||new Set(games.map(g=>g.id)).size!==10)return null;
  const analyzed=[];
  for(const game of games){
    const ids=[game.home_team?.id,game.visitor_team?.id];
    if(!ids.every(id)||ids[0]===ids[1])return null;
    const rival=ids.find(i=>i!==b.opponentId);
    const rows=comparisonRows.filter(r=>r.game?.id===game.id&&r.team?.id===rival);
    if(!rows.length||new Set(rows.map(r=>r.player?.id)).size!==rows.length)return null;
    const eligible=[];
    for(const r of rows){
      if(!id(r.player?.id)||r.player.id===b.playerId||position(r.player.position)!==pos)continue;
      const x=profile(r); if(!x||x.minutes<28||!stats.every(k=>stat(r[k])))continue;
      const min=Math.abs(x.minutes-p.minutes), usage=Math.abs(x.usage-p.usage), pass=Math.abs(x.passing-p.passing);
      if(min>6||usage>6||pass>3)continue;
      const value=stats.reduce((sum,k)=>sum+r[k],0);if(!stat(value))return null;
      eligible.push({id:r.player.id,distance:min/6+usage/6+pass/3,value});
    }
    const nearest=eligible.sort((a,b)=>a.distance-b.distance||a.id-b.id).slice(0,2);
    const decisions=nearest.filter(x=>x.value!==b.threshold);
    if(decisions.length)analyzed.push({date:game.date,played:nearest.length,decisions:decisions.length,
      hits:decisions.filter(x=>b.side==='over'?x.value>b.threshold:x.value<b.threshold).length});
  }
  const split=xs=>({games:xs.length,comparables:xs.reduce((n,x)=>n+x.decisions,0),
    rate:xs.length?xs.reduce((sum,x)=>sum+x.hits/x.decisions,0)/xs.length:null});
  const l5=split(analyzed.filter(r=>r.date>=games[4].date)),l10=split(analyzed);
  // Use actual recent evidence and historical support together. Unknown never means C.
  if(l5.games<4||l5.comparables<6||l10.games<8||l10.comparables<12)return null;
  const grade=l5.rate>=.75&&l10.rate>=.70?'A':l5.rate<.45&&l10.rate<.45?'C':'B';
  return {grade,method:'court-kingz-similar-role-v1',l5,l10};
}

// A bounded read for one verified fixture. The caller shares the existing paced
// provider client. Historical team fields and game IDs come from the schedule.
export async function readOneCkMatchupGrade(binding,targetRows,query){
  if(typeof query!=='function'||!date(binding?.date)||!id(binding.opponentId)||!position(binding.position))return null;
  const days=35*86400000;
  const start=new Date(Date.parse(binding.date)-days).toISOString().slice(0,10);
  const n=g=>g?.status_state==='final'&&g?.postponed==null?{...g,postponed:false}:g;
  try{
    const schedule=await query('/v1/games',{team_ids:[binding.opponentId],seasons:[binding.season],start_date:start,end_date:binding.date});
    if(!Array.isArray(schedule))return null;
    const games=schedule.map(n).filter(g=>gameOK(g,binding)&&
      [g.home_team?.id,g.visitor_team?.id].includes(binding.opponentId))
      .sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
    if(games.length!==10||new Set(games.map(g=>g.id)).size!==10)return null;
    const comparisonRows=await query('/v1/stats',{game_ids:games.map(g=>g.id).sort((a,b)=>a-b)});
    return calculateCkMatchupGrade(binding,{source:'balldontlie',complete:true,
      targetRows:targetRows.map(r=>({...r,game:n(r.game)})),opponentGames:games,comparisonRows});
  }catch{return null;}
}
