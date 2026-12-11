/** One dated sportsbook slate. Views never copy or transfer records at midnight. */
const weekdays=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'});
const known=new Set(['PTS','REB','AST','3PM','PRA','PA','PR','RA','FGM','2PM','DD']);
const minute=60000;
function ymd(d){return d.toISOString().slice(0,10);}
export function easternDay(now=Date.now()){
 if(!Number.isFinite(now))return null;
 const p=Object.fromEntries(weekdays.formatToParts(now).map(x=>[x.type,x.value]));
 return [p.year,p.month,p.day].join('-');
}
function nextDay(day){return ymd(new Date(Date.parse(day+'T00:00:00Z')+86400000));}
export function nextEasternMidnight(now=Date.now()){
 const day=easternDay(now);if(!day)return null;
 let lo=Math.floor(now), hi=lo+27*3600000;
 // A binary search finds the time-zone boundary without assuming a 24h local day.
 while(hi-lo>1){const mid=Math.floor((lo+hi)/2);if(easternDay(mid)===day)lo=mid;else hi=mid;}
 return hi;
}
const str=x=>typeof x==='string'&&x.trim().length<=90?x.trim():'';
const code=x=>str(x).toUpperCase();
const finiteTip=x=>typeof x==='string'&&/(?:Z|[+-]\d{2}:\d{2})$/i.test(x)?Date.parse(x):NaN;
const dec=x=>typeof x==='number'&&Number.isFinite(x)&&x>1&&x<=1000?x:null;
/** Accept only exact server-verified, display-authorized main lines from explicitly approved sources. */
export function datedPropsView(rows,{now=Date.now(),approvedSources=[],maxQuoteAgeMs=15*minute}={}){
 const today=easternDay(now); if(!today)return null;
 const tomorrow=nextDay(today), raw=Array.isArray(rows)?rows:[];
 const sources=new Set(approvedSources), byDate=new Map([[today,new Map()],[tomorrow,new Map()]]);
 for(const r of raw){
  if(!r||!sources.has(r.source)||r.mainMarket!==true||r.verified!==true||r.state!=='scheduled'||
    !str(r.gameId)||!str(r.playerId)||!str(r.player)||!str(r.game)||!str(r.book)||
    !known.has(code(r.market))||!['over','under','at-least','yes'].includes(r.side)||
    !Number.isFinite(r.line)||r.line<0||r.line>300)continue;
  const tip=finiteTip(r.tipUTC);
  if(!Number.isFinite(tip)||tip<=now)continue;
  const sheet=byDate.get(easternDay(tip));if(!sheet)continue;
  const key=JSON.stringify([r.gameId,r.playerId,code(r.market),r.side,r.line,r.book.toLowerCase()]);
  const verifiedAt=finiteTip(r.verifiedAt);
  if(!Number.isFinite(verifiedAt)||verifiedAt>now)continue;
  const odds=now-verifiedAt<=maxQuoteAgeMs?dec(r.odds):null;
  const row={gameId:r.gameId,playerId:r.playerId,game:r.game,player:r.player,market:code(r.market),side:r.side,
    line:r.line,book:r.book,odds,tipUTC:r.tipUTC,verifiedAt:r.verifiedAt,quoteExpiresAt:verifiedAt+maxQuoteAgeMs,quoteStatus:odds===null?'unavailable':'verified'};
  if(!sheet.has(key)||verifiedAt>sheet.get(key).time)sheet.set(key,{row,time:verifiedAt});
 }
 const list=d=>[...byDate.get(d).values()].map(x=>x.row).sort((a,b)=>
  Date.parse(a.tipUTC)-Date.parse(b.tipUTC)||a.player.localeCompare(b.player)||a.market.localeCompare(b.market)||a.line-b.line||a.book.localeCompare(b.book));
 return {today:{date:today,rows:list(today)},tomorrow:{date:tomorrow,rows:list(tomorrow)},nextBoundaryAt:nextEasternMidnight(now)};
}

/** Observer for an open page. Recheck on focus/visibility; one flip per date, no database writes. */
export function observeEasternMidnight(onDate, {now=Date.now,setTimer=setTimeout,clearTimer=clearTimeout}={}){
 let active=true, timer=null, generation=0, current=easternDay(now());
 const check=()=>{
  if(!active)return;
  clearTimer(timer);
  const t=now(), day=easternDay(t), change=day&&day!==current;
  current=day??current;
  const turn=++generation, boundary=nextEasternMidnight(t);
  if(boundary!==null)timer=setTimer(()=>{if(turn===generation)check()},Math.max(1,boundary-t));
  if(change)onDate(day,boundary);
 };
 check();
 return {recheck:check,stop(){active=false;generation++;clearTimer(timer);}};
}
