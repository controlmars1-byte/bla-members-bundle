const K = {pts:['pts'],reb:['reb'],ast:['ast'],fg3m:['fg3m'],fgm:['fgm'],pra:['pts','reb','ast'],pa:['pts','ast'],pr:['pts','reb']};
const aliases = new Map(Object.entries({
points:'pts',pts:'pts',rebounds:'reb',reb:'reb',assists:'ast',ast:'ast',
'3pm':'fg3m',threes:'fg3m',threepointers:'fg3m','3pointers':'fg3m','3ptmade':'fg3m',threesmade:'fg3m',threepointersmade:'fg3m',threepointmakes:'fg3m','3pointmakes':'fg3m','3pointersmade':'fg3m',
fgm:'fgm',fieldgoalsmade:'fgm',fieldgoalmade:'fgm',fieldgoalmakes:'fgm',
pra:'pra',par:'pra',ptsrebast:'pra',pointsreboundsassists:'pra',pointsreboundsandassists:'pra',
pa:'pa',ptsast:'pa',pointsassists:'pa',pointsandassists:'pa',pr:'pr',ptsreb:'pr',pointsrebounds:'pr',pointsandrebounds:'pr',
}));
export const normalizePropMarket = s => typeof s==='string'
  ? aliases.get(s.toLowerCase().trim().replace(/[\s_+\/-]+/g,'').replace(/^(alternate|alt)/,''))??null:null;
const id = x=>Number.isSafeInteger(x)&&x>0;
const day = s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s);
const played = m=>typeof m==='string'&&/^\d{1,3}(?::[0-5]\d)?$/.test(m)&&m.split(':').some(x=>Number(x)>0);
const stat = x=>Number.isSafeInteger(x)&&x>=0;
// The provider's minutes can be absent or rounded to zero. A positive in-play
// event proves participation; a zero or blank never proves that a player sat out.
const recordedPlay = r=>played(r?.min)||((r?.min==null||r.min===''||r.min==='0')&&['fga','fgm','oreb','dreb','reb','ast','stl','blk'].some(k=>stat(r?.[k])&&r[k]>0));


/**
 * Uses exact fixture resolver binding plus market. Caller must attest complete pagination,
 * season coverage, and explicit inclusive H2H coverage as applicable. No provider IO here.
 */
export function derivePropEvidence(b,rows,{rowsComplete=false,seasonComplete=false,h2hComplete=false,h2hFrom=null,onMissing=()=>{}}={}){
  const market=normalizePropMarket(b?.market);
  if(!market||!rowsComplete||!Array.isArray(rows)||![b.playerId,b.teamId,b.opponentId,b.gameId].every(id)||
    b.teamId===b.opponentId||!day(b.date)||!Number.isFinite(b.tip)||!Number.isSafeInteger(b.season)||
    !Number.isSafeInteger(b.threshold*2)||b.threshold<0||typeof b.threshold!=='number'||!['over','under'].includes(b.side))return null;
  const h2h=h2hComplete&&day(h2hFrom)&&h2hFrom<b.date;
  const games=new Map();
  for(const r of rows){
    if(r?.player?.id!==b.playerId)continue;
    const g=r.game;
    if(!g||!day(g.date)||!id(g.id)||!Number.isSafeInteger(g.season))return null;
    if(g.id===b.gameId||g.date>=b.date||g.postseason===true||g.postponed===true||
      g.ist_stage==='Championship'||['preseason','playoffs','playin'].includes(g.season_type))continue;
    if(g.season!==b.season&&(!h2h||g.date<h2hFrom))continue;
    const t=g.datetime==null?Date.parse(g.date):typeof g.datetime==='string'&&/(?:Z|[+-]\d\d:\d\d)$/i.test(g.datetime)?Date.parse(g.datetime):NaN;
    if(!Number.isFinite(t)||t>=b.tip||g.status_state!=='final'||g.postseason!==false||g.postponed!==false||
      (g.season_type==='ist'&&typeof g.ist_stage!=='string')||
      ![r.team?.id,g.home_team_id,g.visitor_team_id].every(id)||g.home_team_id===g.visitor_team_id||
      ![g.home_team_id,g.visitor_team_id].includes(r.team.id)||games.has(g.id))return null;
    games.set(g.id,r);
  }
  const history=[...games.values()].sort((a,b)=>b.game.date.localeCompare(a.game.date));
  const current=history.filter(r=>r.game.season===b.season);
  const opposition=h2h?history.filter(r=>r.game.date>=h2hFrom&&r.team.id!==b.opponentId&&
    [r.game.home_team_id,r.game.visitor_team_id].includes(b.opponentId)):[];
  const split=(xs,required,window)=>{
    if(!xs.length||(required&&xs.length!==required)){onMissing(window,'short-sample');return null;}
    if(new Set(xs.map(r=>r.game.date)).size!==xs.length){onMissing(window,'ambiguous-date');return null;}
    const blockers=xs.filter(r=>!recordedPlay(r)||K[market].some(k=>!stat(r[k])));
    if(blockers.length){
      for(const r of blockers.slice(0,6))onMissing(window,!recordedPlay(r)?'participation-unverified':'stat-absent',r.game.date);
      return null;
    }
    const v=xs.map(r=>K[market].reduce((sum,k)=>sum+r[k],0));
    if(!v.every(stat))return null;
    const sample=v.length,pushes=v.filter(s=>s===b.threshold).length,of=sample-pushes;
    const hit=v.filter(s=>b.side==='over'?s>b.threshold:s<b.threshold).length;
    return {hit,of,sample,pushes,pct:of?Math.round(hit/of*1000)/10:null};
  };
  return {source:'balldontlie',market,last5:split(current.slice(0,5),5,"l5"),last10:split(current.slice(0,10),10,"l10"),
    season:seasonComplete?split(current,0,"season"):null,headToHead:h2h?split(opposition,0,"h2h"):null};
}

/** Display fields only. Counts use decisions as denominator; sample metadata retains pushes. */
export function propSummaryForCard(e){
  const out={},exactSplits={},statSamples={};
  for(const [slot,key] of [['last5','l5'],['last10','l10'],['season','season'],['headToHead','h2h']]){
    const w=e?.[slot];if(!w)continue;
    statSamples[key]={games:w.sample,decisions:w.of,pushes:w.pushes};
    if(w.pct===null)continue;
    if(key==='season'){out.seasonPct=w.pct;out.seasonSample=w.of;}
    else if(key==='h2h'){out.h2h=w.pct;out.h2hSample=w.of;}
    else exactSplits[key]={hit:w.hit,of:w.of};
  }
  if(Object.keys(exactSplits).length)out.exactSplits=exactSplits;
  if(Object.keys(statSamples).length)out.statSamples=statSamples;
  return out;
}
