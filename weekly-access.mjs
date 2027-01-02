// Opt-in draft. Never use browser flags, a paid game role or an arbitrary trial as weekly proof.
import { summarizeScorecard, formatEtSlateDate } from './site/court-kings/top-group.mjs';
export const weeklyDraft = () => process.env.CK_WEEKLY_DRAFT === '1';
export function premiumAccess({admin=false, legacy=false, plan, proof, now=Date.now()}) {
  if (admin || legacy) return true;
  return Boolean(plan && proof?.planId === plan && proof.active === true &&
    ['active','trialing'].includes(proof.status) && Number.isSafeInteger(proof.until) && now < proof.until);
}
const restricted = /^(?:kingProps?|kingSignal|kingIds?|kingV3.*|king3PM.*|kingBoxStamp|isKingSignal|isQueenAltLine|isAltLine|queenAlt.*|altLines?|altLineProps|bdlAlt.*|alternateLines?|premiumSignals?|regularQueenIds)$/i;
export function standardSlate(slate, queenIds = []) {
  const clean = obj => {
    if (!obj || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.filter(r=>!String(r?.id || '').includes('::alt-') && !r?.isAltLine && !r?.isQueenAltLine && r?.selectionKind !== 'alt').map(clean);
    return Object.fromEntries(Object.entries(obj).filter(([k])=>!restricted.test(k)).map(([k,v])=>
      [k, k==='signals' && Array.isArray(v) ? v.filter(x=>x==='Queen'||x==='Rebound'||x==='Steal'||x==='Block') : clean(v)]));
  };
  const data=clean(slate);
  const ids=new Set(queenIds);
  data.props ??= [];
  data.regularQueenIds=data.props.filter(r=>r.side==='over' && ids.has(r.id)).map(r=>r.id);
  data.premiumSignals=false;
  data.counts={...data.counts,totalProps:data.props.length};
  return data;
}
// The same list as standardSlate gives, made a few hundred rows at a time with a pause in between, so that the server can answer others meanwhile.
export async function standardSlateInParts(slate, queenIds = [], pause = async () => {}) {
  if (!Array.isArray(slate?.props)) return standardSlate(slate, queenIds);
  const rows=[], ids=new Set(queenIds);
  for (let i=0; i<slate.props.length; i+=200) {
    rows.push(...standardSlate({props:slate.props.slice(i,i+200)}).props);
    await pause();
  }
  const data=standardSlate({...slate,props:[]});
  data.props=rows;
  data.regularQueenIds=rows.filter(r=>r.side==='over' && ids.has(r.id)).map(r=>r.id);
  data.counts={...data.counts,totalProps:rows.length};
  return data;
}
export function actualJump(summary,id,now) {
  const h=summary?.header, game=h?.competitions?.[0];
  if (String(h?.id)!==id || String(game?.id)!==id ||
      game?.status?.type?.state!=='in' || !['STATUS_IN_PROGRESS','STATUS_HALFTIME','STATUS_END_PERIOD'].includes(game.status.type.name)) return null;
  const jump=summary?.plays?.find(p=>p.period?.number===1 && p.clock?.displayValue==='12:00' &&
    (p.type?.text==='Jumpball'||p.type?.text==='Jump Ball'));
  const ms=Date.parse(jump?.wallclock);
  return /(?:Z|[+-]\d\d:\d\d)$/.test(jump?.wallclock) && ms<=now && now-ms<12*3600000 ? ms : null;
}
export function makeLookup(fetcher=globalThis.fetch) {
  const cache=new Map();
  return async (id,now)=>{
    if (!/^\d{6,12}$/.test(id)) return null;
    const last=cache.get(id);
    if(last && now>=last.at && now-last.at<10000) return last.task;
    const task=(async()=>{
      try {
        const res=await fetcher('https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event='+id,
          {signal:AbortSignal.timeout(3500),redirect:'error'});
        return res.ok ? actualJump(await res.json(),id,now) : null;
      } catch {return null}
    })();
    if(cache.size>=100) cache.clear();
    cache.set(id,{at:now,task});
    return task;
  };
}
const lookup=makeLookup();
export async function visibleRows(rows,now,read=lookup) {
  const starts=new Map();
  const visible=await Promise.all((rows||[]).map(async r=>{
    if (['hit','miss','void','push'].includes(r.grade)) return r;
    if (r.grade!=='pending'||r.side!=='over'||!r.espnGameId) return null;
    const id=String(r.espnGameId);
    if(!starts.has(id)) starts.set(id,read(id,now));
    const at=await starts.get(id);
    return Number.isSafeInteger(at) && at>0 && now>=at+300000 ? r : null;
  }));
  return visible.filter(Boolean);
}
export async function freeResults(doc,now,read=lookup) {
  const group=allResults=>({allResults,hits:allResults.filter(r=>r.grade==='hit'),summary:summarizeScorecard(allResults)});
  const signalsBreakdown={};
  for (const signal of ['King','Queen']) {
    const list=await visibleRows(doc.signalsBreakdown?.[signal]?.allResults,now,read);
    signalsBreakdown[signal]={signal,available:true,...group(list)};
  }
  return {ok:doc.ok,slateDate:doc.slateDate,availableDates:doc.availableDates,archivedDates:doc.archivedDates,
    signalsAvailable:true,signalsBreakdown,missingSnapshotGames:[],
    ...group(Object.values(signalsBreakdown).flatMap(s=>s.allResults))};
}
export async function freeWeek(doc,now,read=lookup) {
  const [kingHistory,queenHistory]=await Promise.all([doc.kingHistory,doc.queenHistory].map(rows=>visibleRows(rows,now,read)));
  const pendingToday=[...kingHistory,...queenHistory].filter(r=>r.grade==='pending'&&r.date===formatEtSlateDate(now)).length;
  const {kingV3History, king3PMHistory, kingV3, king3PM, ...open} = doc;
  return {...open,kingHistory,queenHistory,pendingToday};
}

// Use the exact public history for live percentages. Keep private pending rows
// separate, so a published final cannot also be counted as waiting.
export function alignWeek(week, settled, now) {
  const out = {...week, liveOnly:false, kingReplay:Boolean(settled.kingReplay), from:settled.from, to:settled.to,
    ...(settled.kingPolicy ? {kingPolicy:settled.kingPolicy} : {}),
    signals:{...week.signals,...settled.signals}};
  const identity = r => JSON.stringify([r.date,r.espnGameId || r.game,r.player,r.market,r.side,r.line]);
  for (const key of ['kingHistory','queenHistory']) {
    const history = settled[key];
    const decided = new Set(history.filter(r=>!r.replay).map(identity));
    const pending = week[key].filter(r=>r.grade==='pending' && !decided.has(identity(r)));
    out[key] = history.concat(pending).sort((a,b)=>b.date.localeCompare(a.date));
  }
  out.pendingToday = [...out.kingHistory,...out.queenHistory]
    .filter(r=>r.grade==='pending' && r.date===formatEtSlateDate(now)).length;
  return out;
}

// Account state is an old string-valued storage mirror. Don't replay cached
// notifications or saved premium selections into a downgraded session.
export function accountView(state,premium) {
  const out = {};
  for (const [k,v] of Object.entries(state||{})) {
    if (/^ck\.(?:member-notify\.|board\.(?:slate|stats)Cache|accounts\.local-snap)/.test(k)) continue;
    if (!premium && k==='ck.universal.props.v1') {
      try {
        const rows = JSON.parse(v);
        if (Array.isArray(rows)) out[k]=JSON.stringify(standardSlate({props:rows}).props);
      } catch { /* Unreadable cached selections stay private. */ }
    } else out[k]=v;
  }
  return out;
}
