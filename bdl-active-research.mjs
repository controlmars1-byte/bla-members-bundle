// Enrich only pre-existing AI Watching cards. Credentials remain server-side.
// No new odds, matchup grades, chart eligibility, posts, or persistent writes.
import { derivePropEvidence, normalizePropMarket, propSummaryForCard } from './bdl-prop-stats.mjs';
import { excludeProvenNbaAbsences, requestedAbsenceDates } from './bdl-nba-absence-verification.mjs';

const code = x => typeof x==='string' && /^[A-Z]{2,3}$/.test(x);
const id = x => Number.isSafeInteger(x)&&x>0;
const safeName = x=>typeof x==='string'?x.normalize('NFC').trim().replace(/\s+/g,' '):'';
const safeMatch = new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const utcDay = t=>new Date(t).toISOString().slice(0,10);
function easternDay(t){
  const m=Object.fromEntries(safeMatch.formatToParts(t).map(x=>[x.type,x.value]));
  return m.year+'-'+m.month+'-'+m.day;
}
export const cardFingerprint = c=>JSON.stringify([c?.id,c?.player,c?.game,c?.market,c?.line,c?.tipAEDT]);
export function parseActiveCard(row,now){
  const name=safeName(row?.player), cols=name.split(' '),market=normalizePropMarket(row?.market);
  const t=typeof row?.tipAEDT==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(row.tipAEDT)?Date.parse(row.tipAEDT):NaN;
  const fixture=typeof row?.game==='string'?row.game.trim().toUpperCase().match(/^([A-Z]{2,3})\s*(?:@|AT)\s*([A-Z]{2,3})$/):null;
  const prop=typeof row?.line==='string'?row.line.toLowerCase().trim().match(/^(over|under|o|u)\s*(\d{1,3}(?:\.[05])?)(?:\s+([a-z0-9][a-z0-9 _+\/-]{0,36}))?$/):null;
  const suffix=prop?.[3] ? normalizePropMarket(prop[3]) : null;
  if(typeof row?.id!=='string'||!row.id||!market||cols.length<2||name.length>80||!Number.isFinite(t)||t<=now||
     !fixture||!code(fixture[1])||!code(fixture[2])||fixture[1]===fixture[2]||!prop||(prop[3]&&suffix!==market))return null;
  return {name,market,tip:t,away:fixture[1],home:fixture[2],side:/^o/.test(prop[1])?'over':'under',threshold:Number(prop[2]),dates:[...new Set([easternDay(t),utcDay(t)])]};
}

function selectFixture(c,games){
  const hits=games.filter(g=>c.dates.includes(g?.date)&&g?.home_team?.abbreviation===c.home&&
    g?.visitor_team?.abbreviation===c.away&&Date.parse(g?.datetime)===c.tip);
  if(hits.length!==1)return null;
  const g=hits[0];
  return id(g.id)&&id(g.home_team.id)&&id(g.visitor_team.id)&&g.home_team.id!==g.visitor_team.id&&
    Number.isSafeInteger(g.season)&&g.status_state==='scheduled'&&g.postponed!==true&&!g.postseason?g:null;
}
// A card can omit accents. Still require a unique name and the verified fixture team.
const rosterNameKey = name => safeName(name).normalize('NFD').replace(/\p{M}+/gu,'').toLowerCase().replace(/\b(jr|sr)\.$/,'$1');
const tracked = new Map([['scottie barnes','barnes'],['giannis antetokounmpo','giannis'],['alperen sengun','sengun'],['donovan mitchell','donovan'],['michael porter jr','porter'],['james harden','harden'],['rj barrett','barrett'],['zion williamson','zion'],['davion mitchell','davion'],['yaxel lendeborg','lendeborg'],['joel embiid','embiid']]);
function selectPlayer(c,g,x){
  const name=rosterNameKey(c.name);
  const matches=x.filter(p=>rosterNameKey([p?.first_name,p?.last_name].join(' '))===name);
  if(matches.length!==1)return null;
  const p=matches[0],team=p?.team;
  return id(p?.id)&&[g.home_team,g.visitor_team].some(t=>t.id===team?.id&&t.abbreviation===team?.abbreviation)?p:null;
}

// Official NBA injury report: 2026-11-28 ORL at WAS, Davis was Out.
// This allows only the confirmed matching zero-minute, zero-stat row to be skipped.
async function removeVerifiedAbsence(rows,b,player,query){
  const date='2026-11-28';
  if(safeName([player.first_name,player.last_name].join(' '))!=='Anthony Davis'||b.season!==2026||
     !rows.some(r=>r?.game?.date===date&&r.pts===0&&[0,'0','0:00'].includes(r.min)))return rows;
  const found=(await query('/v1/games',{dates:[date]})).filter(g=>g?.date===date&&g?.home_team?.id===b.teamId&&
    g?.home_team?.abbreviation==='WAS'&&g?.visitor_team?.abbreviation==='ORL'&&
    (g.status_state==='final'||g.status==='Final')&&id(g.id));
  if(found.length!==1)return rows;
  return rows.filter(r=>!(r.game?.id===found[0].id&&r.pts===0&&[0,'0','0:00'].includes(r.min)&&
    ['reb','ast','fg3m','fgm'].every(k=>r[k]==null||r[k]===0)));
}

export function applyVerifiedDisplay(row,entry,now=Date.now()){
  if(!entry||entry.fingerprint!==cardFingerprint(row)||!(Date.parse(row.tipAEDT)>now))return row;
  const summary=entry.fields, exactSplits={...row.exactSplits};const out={...row};
  let changed=false;
  for(const [k,m] of [['l5',5],['l10',10]]){
    const d=summary.exactSplits?.[k],w=summary.statSamples?.[k];
    if(!d||w?.games!==m||!Number.isInteger(d.hit)||!Number.isInteger(d.of)||d.hit<0||
       d.of<1||d.of>m||d.hit>d.of||w.pushes!==m-d.of)continue;
    if(exactSplits[k]?.of===m&&exactSplits[k]?.hit!==d.hit)continue; // don't silently replace a conflicting exact count
    exactSplits[k]={hit:d.hit,of:d.of};
    out[k]=Math.round(1000*d.hit/d.of)/10;changed=true;
  }
  if(changed)out.exactSplits=exactSplits;
  for(const [k,s] of [['seasonPct','seasonSample'],['h2h','h2hSample']]){
    const n=summary[k], sample=summary[s];
    if(Number.isFinite(n)&&n>=0&&n<=100&&id(sample)){
      if(k==='h2h'){if(out.exactSplits?.h2h)continue;out.h2hSample=sample;}
      out[k]=n;changed=true;
    }
  }
  return changed?out:row;
}

export async function collectVerifiedCards(cards,query,now,{maxCards=60,workerCount=2,approveMemberChart=null}={}){
  // Read during boot, independent of page visits. Each lookup key is coalesced.
  const eligible=Array.isArray(cards)?cards.slice(0,Math.min(60,maxCards)):[];
  const seen=new Map(), cache=new Map(), output=new Map(), candidates=[];
  let inspected=0, fixtures=0, histories=0, windows=0, index=0, requests=0;
  const nbaProven=new Set();
  for(const c of eligible)seen.set(c?.id,1+(seen.get(c?.id)??0));
  const read=(path,params)=>{
    const k=JSON.stringify([path,params]);
    if(!cache.has(k)){
      if(++requests>160)throw Error('research lookup budget exhausted');
      cache.set(k,Promise.resolve().then(()=>query(path,params)).then(x=>{
        if(!Array.isArray(x))throw Error('provider result unavailable');return x;
      }));
    }
    return cache.get(k);
  };
  const focus=Object.fromEntries([...tracked.values()].map(k=>[k,{cards:0,parsed:0,fixture:0,roster:0,history:0,l5:0,l10:0,h2h:0,season:0,gradeOnCard:0}]));
  const tally=(row,key)=>{const k=tracked.get(rosterNameKey(row?.player));if(k)focus[k][key]++;};
  const gaps={};
  const rememberGap=(row,window,reason,d)=>{
    const k=tracked.get(rosterNameKey(row.player));if(!k)return;
    const x=gaps[k]??={};const name=window+':'+reason;
    const r=x[name]??={count:0,days:[]};r.count++;
    if(typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&r.days.length<6&&!r.days.includes(d))r.days.push(d);
  };
  const result=()=>({cards:output,summary:{inspected,fixtures,histories,windows,ready:output.size,officialAbsences:nbaProven.size,focus,gaps}});
  const possible=[];
  for(const row of eligible){
    tally(row,'cards');
    if(typeof row?.matchupGrade==='string'&&/^[ABC][+-]?$/.test(row.matchupGrade))tally(row,'gradeOnCard');
    const c=parseActiveCard(row,now);
    if(!c||seen.get(row.id)!==1)continue;
    tally(row,'parsed');possible.push({row,c});
  }
  inspected=possible.length;
  if(!inspected)return result();
  let games, roster;
  const dates=[...new Set(possible.flatMap(x=>x.c.dates))].sort();
  try{games=await read('/v1/games',{dates});}catch{return result();}
  const scheduled=possible.map(x=>({...x,game:selectFixture(x.c,games)})).filter(x=>x.game);
  fixtures=scheduled.length;
  for(const {row} of scheduled)tally(row,'fixture');
  const team_ids=[...new Set(scheduled.flatMap(x=>[x.game.home_team.id,x.game.visitor_team.id]))].sort((a,b)=>a-b);
  if(!team_ids.length)return result();
  try{roster=await read('/v1/players/active',{team_ids});}catch{return result();}
  const matched=scheduled.map(x=>({...x,player:selectPlayer(x.c,x.game,roster)})).filter(x=>x.player);
  for(const {row} of matched)tally(row,'roster');
  const groups=new Map();
  for(const x of matched){const k=x.game.season+':'+x.game.date;(groups.get(k)??groups.set(k,[]).get(k)).push(x);}
  const feeds=new Map();
  for(const [k,xs] of groups){
    const ids=[...new Set(xs.map(x=>x.player.id))].sort((a,b)=>a-b);
    for(let j=0;j<ids.length;j+=8){
      const player_ids=ids.slice(j,j+8), s=xs[0].game;
      try{
        const log=await read('/v1/stats',{player_ids,seasons:[s.season],end_date:s.date});
        for(const i of player_ids)feeds.set(k+':'+i,log.filter(x=>x?.player?.id===i));
      }catch{ /* do not use partial paginated feeds */ }
    }
  }
  // One shared paced, paginated schedule read for the entire batch, not per player.
  const absenceDays=requestedAbsenceDates(matched.map(({game,player})=>({
    player,rows:feeds.get(game.season+':'+game.date+':'+player.id)
  })));
  let confirmedAbsenceFixtures=[];
  if(absenceDays.length){
    try{confirmedAbsenceFixtures=await read('/v1/games',{dates:absenceDays});}
    catch{/* coverage missing: do not discard any game */}
  }
  const one=async ({row,game,player,c})=>{
    const teamId=player.team.id,opponentId=teamId===game.home_team.id?game.visitor_team.id:game.home_team.id;
    const b={playerId:player.id,teamId,opponentId,gameId:game.id,date:game.date,tip:c.tip,
      market:row.market,season:game.season,threshold:c.threshold,side:c.side};
    const logs=feeds.get(game.season+':'+game.date+':'+player.id);
    if(!logs?.length)return;histories++;tally(row,'history');
    const beforeOfficial=await removeVerifiedAbsence(logs,b,player,read);
    const confirmed=excludeProvenNbaAbsences(beforeOfficial,player,confirmedAbsenceFixtures);
    if(confirmed!==beforeOfficial&&confirmed.length<beforeOfficial.length){
      const kept=new Set(confirmed);
      for(const x of beforeOfficial)if(!kept.has(x))nbaProven.add(player.id+':'+x.game.id);
    }
    const normalized=confirmed.map(r=>r.game?.postponed==null&&r.game?.status_state==='final'?
      {...r,game:{...r.game,postponed:false}}:r);
    const fromDate=game.season+'-07-01';
    const evidence=derivePropEvidence(b,normalized,{rowsComplete:true,seasonComplete:true,h2hComplete:true,h2hFrom:fromDate,onMissing:(w,r,d)=>rememberGap(row,w,r,d)});
    if(typeof query.readOneChartShadow==='function'&&['pts','pra','pa','pr'].includes(c.market)&&evidence?.last5&&evidence.headToHead){
      const eligibleRows=normalized.filter(r=>r?.game?.postseason!==true&&r?.game?.postponed!==true&&
        !['preseason','playoffs','playin'].includes(r?.game?.season_type)&&r?.game?.ist_stage!=='Championship');
      candidates.push({card:row,approvedSourceId:'balldontlie',rows:eligibleRows,
        target:{...b,verified:true,cardId:row.id,player:row.player,game:row.game,tipAt:new Date(c.tip).toISOString(),
          providerDate:game.date,homeTeamId:game.home_team.id,awayTeamId:game.visitor_team.id},
        coverage:{complete:true,scope:'same-season',endpoint:'/v1/stats',period:0,playerId:player.id,
          season:game.season,fromDate,throughDate:game.date}});
    }
    const fields=propSummaryForCard(evidence);
    if(!fields.exactSplits&&fields.seasonPct===undefined&&fields.h2h===undefined)return;
    windows++;
    const e={fingerprint:cardFingerprint(row),fields};
    const display=applyVerifiedDisplay(row,e,now);
    if(display.exactSplits?.l5)tally(row,'l5');
    if(display.exactSplits?.l10)tally(row,'l10');
    if(Number.isFinite(display.h2h)||display.exactSplits?.h2h)tally(row,'h2h');
    if(Number.isFinite(display.seasonPct))tally(row,'season');
    if(display!==row)output.set(row.id,e);
  };
  const worker=async()=>{while(index<matched.length){const a=matched[index++];try{await one(a);}catch{ /* preserve old card */ }}};
  await Promise.all(Array.from({length:Math.max(1,Math.min(2,workerCount))},worker));
  if(candidates.length){
    const c=candidates.sort((x,y)=>Date.parse(x.card.tipAEDT)-Date.parse(y.card.tipAEDT)||
      x.card.id.localeCompare(y.card.id))[0];
    // Fire after the stats are ready; an unavailable chart can't delay the cards.
    const accept=typeof approveMemberChart==='function'?inputs=>{
      const fingerprint=cardFingerprint(c.card);
      if(!(Date.parse(c.card.tipAEDT)>Date.now())||c.card.shotChart)return;
      const e=output.get(c.card.id);
      if(e?.fingerprint!==fingerprint)return;
      const shotChart=approveMemberChart(inputs,c.card);
      if(!shotChart)return;
      output.set(c.card.id,{...e,memberShotChart:shotChart});
      console.log('BALLDONTLIE AI Watching member chart: verified-overlay');
    }:undefined;
    void Promise.resolve().then(()=>query.readOneChartShadow(c,accept))
      .then(result=>console.log('BALLDONTLIE AI Watching chart sample: '+JSON.stringify(result)))
      .catch(()=>console.log('BALLDONTLIE AI Watching chart sample: unavailable'));
  }
  return result();
}
