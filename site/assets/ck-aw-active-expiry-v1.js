// AI Watching display only. Never derive an end time from a card, a scheduled tip or the wall clock.
const HOUR=3600000;
const FRESH_STATUS_MS=120000;
const melbourne=new Intl.DateTimeFormat("sv-SE",{timeZone:"Australia/Melbourne",year:"numeric",month:"2-digit",day:"2-digit"});
const aliases={NY:"NYK",WSH:"WAS",UTAH:"UTA",SA:"SAS",GS:"GSW",NO:"NOP"};
const team=v=>typeof v==="string"?(aliases[v.toUpperCase()]??v.toUpperCase()):"";
const officialId=v=>typeof v==="string"&&/^\d{7,12}$/.test(v);
const time=v=>typeof v==="string"&&day(v.slice(0,10))===v.slice(0,10)&&/^\d{4}-\d\d-\d\dT\d\d:\d\d(?:\:\d\d(?:\.\d{3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(v)?Date.parse(v):NaN;
const day=v=>typeof v==="string"&&/^\d{4}-\d\d-\d\d$/.test(v)&&new Date(v+"T00:00:00Z").toJSON()?.slice(0,10)===v?v:"";
const dateFor=ms=>Number.isFinite(ms)?melbourne.format(ms):"";
const pre=new Set(["STATUS_SCHEDULED"]);
const live=new Set(["STATUS_IN_PROGRESS","STATUS_HALFTIME","STATUS_END_PERIOD"]);
const held=()=>({card:false,game:false,reason:"unverified",fixture:null});

// The provider's last successful refresh validates status freshness only. It cannot be an end time.
export function ckAwFreshSlate(slate,lastUpdated,error,now){
  if(!Array.isArray(slate))return [];
  if(!error&&Number.isFinite(lastUpdated)&&Number.isFinite(now)&&lastUpdated<=now&&now-lastUpdated<=FRESH_STATUS_MS)return slate;
  // An outage cannot keep a stale scheduled/live status in active view. Explicit final proofs can still be evaluated.
  return slate.filter(game=>game?.state==="post");
}

// Bring a visible tab to the scheduled deadline without relying on the periodic UI refresh.
export function ckAwNextDeadline(slate,lastUpdated,error,now){
  const fresh=ckAwFreshSlate(slate,lastUpdated,error,now);
  if(fresh!==slate||!Number.isFinite(lastUpdated))return null;
  const edges=[lastUpdated+FRESH_STATUS_MS+1];
  for(const g of fresh){
    const start=time(g?.start);
    if(g?.state==="pre"&&pre.has(g.status)&&g.completed!==true&&start>now)edges.push(start);
  }
  return Math.min(...edges);
}

export function ckAwExposure(row,slate,now) {
  if(!row||!Array.isArray(slate)||!Number.isFinite(now))return held();
  const match=/^([a-z]{2,4})\s*(?:@|\bat\b)\s*([a-z]{2,4})$/i.exec(typeof row.game==="string"?row.game.trim():"");
  const eventId=row.espnEventId;
  const date=day(row.gameDate)||dateFor(time(row.tipAEDT)); // Identity only, never used for expiry.
  if(!date||!match)return held();
  if(eventId!==undefined&&eventId!==null&&!officialId(eventId))return held();
  const away=team(match[1]),home=team(match[2]);
  const matches=slate.filter(g=>officialId(g?.id)&&(!eventId||g.id===eventId)&&team(g.away)===away&&team(g.home)===home&&dateFor(time(g.start))===date);
  if(matches.length!==1)return held();
  const g=matches[0],start=time(g.start);
  if(g.state==="pre"&&pre.has(g.status)&&g.completed!==true&&start>now)return {card:true,game:true,reason:"upcoming",fixture:g};
  // A verified live status removes the prop access even if the provider's scheduled time is still in the future.
  if(g.state==="in"&&live.has(g.status)&&g.completed!==true)return {card:false,game:true,reason:"live",fixture:g};
  if(g.state!=="post"||g.status!=="STATUS_FINAL"||g.completed!==true)return held();
  // Supplied only by an authoritative score adapter after verifying the official end record.
  // Current ESPN slate has no verified end marker; in that case leave this absent and fail closed.
  const proof=g.verifiedFinalEnd,ended=time(proof?.endedAt);
  if(proof?.source!=="official-espn-final-record"||proof?.eventId!==g.id||proof?.verified!==true||!(ended>start&&ended<=now))return held();
  const age=now-ended;
  return {card:false,game:age<24*HOUR,reason:age<24*HOUR?"final":"expired",fixture:g};
}

export function ckAwRecentFinalGames(rows,slate,now) {
  const groups=new Map();
  for(const row of rows){
    const view=ckAwExposure(row,slate,now);
    if(view.reason!=="final"||!view.game||view.card)continue;
    const {id,away,home}=view.fixture;
    if(!groups.has(id))groups.set(id,{id,game:team(away)+" @ "+team(home)});
  }
  return [...groups.values()];
}
