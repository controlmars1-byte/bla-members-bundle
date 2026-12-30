// Member challenges track nonredeemable Coins. This module cannot post a wallet transaction: server.mjs does that.
import { availableOffer, mediumFor, mediumId, pairIssue } from './site/court-kings/prop-choices.mjs';
export { pairIssue };
export const dayOf = t => new Intl.DateTimeFormat('en-CA', {timeZone:process.env.BLA_PLAY_DAY_TZ || 'Australia/Sydney',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(t));
const round = n => Math.round(n * 100) / 100;
function fail(message) { throw new Error(message); }
export function copyWindow(games, now) {
  const onDay = day => games.filter(g => Number.isFinite(Date.parse(g.tipUTC)) && dayOf(g.tipUTC) === day);
  let today = onDay(dayOf(now));
  // A day with no games is open until the next game day's first tip.
  if (!today.length) { const next = games.map(g => Date.parse(g.tipUTC)).filter(t => t > +now); if (next.length) today = onDay(dayOf(Math.min(...next))); }
  if (!today.length) return {locked:true, reason:'Schedule unavailable', tip:null};
  const tip = Math.min(...today.map(g => Date.parse(g.tipUTC)));
  const locked = +now >= tip || today.some(g => g.status !== 1);
  return {locked,reason:locked?'Locked until tomorrow':null,tip:new Date(tip).toISOString()};
}
// A sportsbook price on a scheduled game is enough. Nothing here is guessed: with no book, game or price, it is refused.
const coinsReady = p => p.coinEligible===true || !!(p.espnGameId && p.bookmaker && Number.isFinite(p.decimalOdds));
export const samePick = (a,b) => a.gameId===b.gameId && a.player===b.player && a.market===b.market;
// One published prop as a priced leg. The price, line and game always come from the current slate, never the browser.
export function slateLeg(id, props, games, now, marketOf) {
  // An ALT line is saved as "<prop id>::alt-<line>". It must still be on that prop, at its own listed price.
  const [base,altLine,extra]=String(id).split('::alt-');
  if (extra!==undefined) fail('Invalid ALT selection');
  const matches=props.filter(p=>p.id===base && coinsReady(p) && !p.stale && !p.oddsStale);
  if(matches.length!==1) fail('Choose a current Coins-ready prop');
  let p=matches[0];
  let medium = null;
  if (altLine?.includes(':m:')) {
    medium=mediumFor(p);
    if (!medium || mediumId(base,medium)!==id) fail('The Medium offer changed. Choose the current line and price again.');
    p={...p,line:medium.line,decimalOdds:medium.decimalOdds,bookmaker:medium.bookmaker};
  } else if(altLine!==undefined) {
    const alt=[p.queenAltLine,...(p.altLines||[])].find(a=>availableOffer(a) && Number(a.line)===Number(altLine) && (a.side||'over')===p.side);
    if(!alt || altLine==='') fail('That ALT line is no longer listed. Remove it and add it again.');
    p={...p,line:Number(alt.line),decimalOdds:alt.decimalOdds};
  }
  const tip=Date.parse(p.tipISO), market=marketOf(p.bltMarket || p.market);
  const events=games.filter(g=>g.away===p.away && g.home===p.home && Date.parse(g.tipUTC)===tip && /^\d{10}$/.test(g.gameId));
  if(events.length!==1 || events[0].status!==1 || !(tip>+now)) fail('Game unavailable or past tip-off');
  if (!market || !['under','over'].includes(p.side) || !p.player || !Number.isFinite(p.decimalOdds) || p.decimalOdds<=1 || !Number.isFinite(p.line) || p.line<0) fail('Missing verified price or line');
  return {id, ...(medium?{altTier:'medium',bookmaker:medium.bookmaker,quoteId:medium.quoteId}:{}), gameId:events[0].gameId, tipUTC:events[0].tipUTC, player:p.player,...(p.espnPlayerId?{espnId:String(p.espnPlayerId)}:{}),market,side:p.side,lineNum:p.line,odds:p.decimalOdds};
}
export function lockPick(run, ids, props, games, now, marketOf, shared=false) {
  if (!run || run.finished || run.pick?.status === 'PENDING') fail('No open ladder day');
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 2 || new Set(ids).size !== ids.length || ids.some(x=>typeof x !== 'string' || x.length>250)) fail('Choose one or two different props');
  const legs = ids.map(id => slateLeg(id, props, games, now, marketOf));
  const day=dayOf(legs[0].tipUTC);
  if(legs.some(l=>dayOf(l.tipUTC)!==day) || (run.lastPickDay && day<=run.lastPickDay)) fail('One entry per game day');
  if(new Set(legs.map(l=>JSON.stringify([l.gameId,l.player,l.market]))).size!==legs.length) fail('Choose different player markets');
  const issue = pairIssue(...legs);
  if (issue) fail(issue);
  const alts=ids.filter(x=>x.includes('::alt-')).length;
  if(alts && alts!==2) fail('An ALT line needs a second ALT line');
  const odds=round(legs.reduce((n,l)=>n*l.odds,1));
  const minOdds=legs.length===2?1.27:1.35;
  if(odds<minOdds) fail('Combined odds must be at least '+minOdds.toFixed(2));
  return {...run,lastPickDay:day,pick:{day,level:run.level,status:'PENDING',postedAt:now.toISOString(),stake:run.stake,shared:shared===true,odds,legs}};
}
const statKeys={PTS:['points'],REB:['reboundsTotal'],AST:['assists'],STL:['steals'],BLK:['blocks'], '3PM':['threePointersMade'], '2PM':['fieldGoalsMade','threePointersMade'],PRA:['points','reboundsTotal','assists'],PA:['points','assists'],PR:['points','reboundsTotal'],RA:['reboundsTotal','assists'],DD:['points','reboundsTotal','assists','steals','blocks']};
const normalized=s=>String(s||'').normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase().replace(/[^a-z0-9]/g,'');
export async function grade(run, getBox, resultOf) {
  const p=run?.pick;
  if(!p || p.status!=='PENDING') return run;
  const results=await Promise.all(p.legs.map(async leg=>{
    const box=await getBox(leg.gameId);
    if(!box || String(box.gameId)!==leg.gameId || Number(box.gameStatus)!==3) return null;
    const players=[...(box.awayTeam?.players||[]),...(box.homeTeam?.players||[])].filter(x=>normalized(x.name || [x.firstName,x.familyName].join(' '))===normalized(leg.player) || (leg.espnId && x.espnId===leg.espnId));
    // ESPN's finished box lists everyone who dressed, so a missing player did not play.
    if(!players.length && box.source==='espn') return {result:'VOID'};
    if(players.length!==1 || !['0','1'].includes(String(players[0].played))) return null;
    if(String(players[0].played)==='0') return {result:'VOID'};
    let required=statKeys[leg.market];const stats=players[0].statistics;
    if(leg.market==='2PM' && stats?.twoPointersMade!=null) required=['twoPointersMade'];
    if(!required || !required.every(k=>typeof stats?.[k]==='number' && Number.isFinite(stats[k]))) return null;
    return resultOf(leg,box);
  }));
  if(results.some(x=>!x)) return run;
  const status=results.some(x=>x.result==='LOST')?'MISS':results.some(x=>x.result==='WON')?'HIT':'VOID';
  const odds=round(p.legs.reduce((n,l,i)=>n*(results[i].result==='WON'?l.odds:1),1));
  return {...run,pick:{...p,status},level:status==='HIT'?Math.min(10,run.level+1):status==='MISS'?1:run.level,finished:status==='HIT'&&run.level===10,stake:status==='HIT'?round(p.stake*odds):status==='MISS'?run.startCoins:run.stake};
}
export function memberAlert(pick, target) {
  if(pick?.shared!==true || pick.status!=='PENDING') return null;
  const stake=playCoinStake(pick.stake);
  return {id:JSON.stringify([target,pick.day,pick.postedAt]),source:target,postedAt:pick.postedAt,player:pick.legs.map(x=>x.player).join(' + '),prop:pick.legs.map(x=>x.market).join(' + '),line:pick.legs.map(x=>x.side+' '+x.lineNum).join(' + '),odds:pick.odds,stake,stakeUnit:stake===null?null:'Coins'};
}


// A review alert is only actionable while all its exact scheduled events are
// still open. Do not revive unverifiable legacy picks or ended publications.
export function openAlertPublication(postedAt, legs, games, now) {
  const posted=Date.parse(postedAt);
  if(typeof postedAt!=='string' || !/T/.test(postedAt) || !(posted<=+now) || +now-posted>48*60*60*1000) return false;
  return Array.isArray(legs) && legs.length>0 && legs.every(leg=>{
    const tip=Date.parse(leg.tipUTC || leg.tipISO || leg.tipAEDT);
    if(!(tip>+now) || tip-posted>48*60*60*1000) return false;
    const gameId=String(leg.gameId||'');
    const teams=String(leg.game||'').trim().toUpperCase().match(/^([A-Z]{2,3})\s*(?:@|vs\.?)\s*([A-Z]{2,3})$/i);
    const matches=games.filter(g=>Date.parse(g.tipUTC)===tip && (gameId
      ? /^\d{10}$/.test(gameId) && g.gameId===gameId
      : teams && g.away===teams[1] && g.home===teams[2]));
    return matches.length===1 && matches[0].status===1;
  });
}
export const playCoinStake = n => Number.isFinite(n) && n>0 ? n : null;

export function tiffanyReviewAlert(type, card, origin, games, now) {
  if(!card || !['ladder','unit'].includes(type) || origin?.publishToMembers!==true) return null;
  const rawLegs=origin.slipLegs || origin.trackingLegs || origin.legs;
  const legs=Array.isArray(rawLegs) && rawLegs.length ? rawLegs : [origin];
  // Event and timestamp may be on the card for a single. A parlay must
  // identify and timestamp each of its own legs, not inherit the first tip.
  const scheduleKeys=legs.map(l=>legs.length===1?{...origin,...l}:l);
  if (!openAlertPublication(origin.postedAt,scheduleKeys,games,now)) return null;
  const player=card.player || origin.player || legs.map(l=>l.player).filter(Boolean).join(' + ');
  const prop=card.market || origin.prop || legs.map(l=>l.market || l.prop).filter(Boolean).join(' + ');
  const line=card.line ?? origin.line ?? legs.map(l=>l.line).filter(l=>l!=null).join(' + ');
  const odds=card.odds;
  if (!player || !prop || line==null || line==='' || !Number.isFinite(odds) || odds<=1) return null;
  const stake=playCoinStake(origin.stakeCoins);
  return {player,prop,line,odds,stake,stakeUnit:stake===null?null:'Coins'};
}
