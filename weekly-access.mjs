// Opt-in draft. Never use browser flags, a paid game role or an arbitrary trial as weekly proof.
import { summarizeScorecard, formatEtSlateDate } from './site/court-kings/top-group.mjs';
export const weeklyDraft = () => process.env.CK_WEEKLY_DRAFT === '1';
export const WEEKLY_DEFAULT_PLAN_ID = 'plan_a2HuOFGPmz2BB';
export const WEEKLY_DEFAULT_PROMO_CODE = 'KINGZWEEK2';
// Old monthly plan deleted (zero members); KINGZMONTH2 is untargeted and flagged for separate retirement in Whop.
export const RETIRED_PROMO_CODES = new Set(['KINGZMONTH2']);
export const RETIRED_PLAN_IDS = new Set([
  'plan_prd0NULF05CV0', 'plan_uuDafwEap311V', 'plan_mf4OfqPB3FNgB',
  'plan_D5sWx7m44aqTI', 'plan_jKZMb0qknNC6N', 'plan_xMdXNopVjP0Wc',
  'plan_HZ4SCbTGa16Ci', 'plan_eqnD51i2LEK8T', 'plan_gb2hOfVGp2CgH'
]);
export function weeklyCheckoutUrl(env = process.env) {
  const planId = String(env?.CK_WEEKLY_PLAN_ID || '').trim();
  if (!/^plan_[A-Za-z0-9]+$/.test(planId) || RETIRED_PLAN_IDS.has(planId)) return null;
  const rawPromo = String(env?.CK_WEEKLY_PROMO_CODE || '').trim();
  if (rawPromo && (RETIRED_PROMO_CODES.has(rawPromo.toUpperCase()) || !/^[A-Za-z0-9_-]{2,40}$/.test(rawPromo))) return null;
  const rawUrl = String(env?.CK_WEEKLY_CHECKOUT_URL || '').trim();
  if (rawUrl) {
    try {
      const u = new URL(rawUrl);
      if (u.protocol !== 'https:' || !['whop.com', 'www.whop.com'].includes(u.hostname)) return null;
      const segs = u.pathname.split('/').filter(Boolean);
      if (segs[0] !== 'checkout' || segs[1] !== planId || segs.length !== 2) return null;
      const urlPromo = String(u.searchParams.get('promoCode') || '').trim();
      if (urlPromo && RETIRED_PROMO_CODES.has(urlPromo.toUpperCase())) return null;
      if (rawPromo && !urlPromo) u.searchParams.set('promoCode', rawPromo);
      return u.toString();
    } catch {
      return null;
    }
  }
  const u = new URL(`https://whop.com/checkout/${planId}/`);
  const promo = rawPromo || (planId === WEEKLY_DEFAULT_PLAN_ID ? WEEKLY_DEFAULT_PROMO_CODE : '');
  if (promo) {
    if (RETIRED_PROMO_CODES.has(promo.toUpperCase())) return null;
    u.searchParams.set('promoCode', promo);
  }
  return u.toString();
}
export function weeklyCheckoutReady(env = process.env) {
  if (env?.CK_WEEKLY_DRAFT !== '1' || env?.CK_WEEKLY_CHECKOUT_OPEN !== '1') return false;
  if (!weeklyCheckoutUrl(env)) return false;
  if (String(env?.WHOP_WEBHOOK_SECRET || '').trim().length < 16) return false;
  if (String(env?.SESSION_SECRET || '').trim().length < 32) return false;
  const hasIdentityProvider = Boolean(String(env?.WHOP_CLIENT_ID || '').trim() || String(env?.WHOP_API_KEY || '').trim());
  if (!hasIdentityProvider) return false;
  const acct = String(env?.CK_WEEKLY_ACCOUNT_ID || '').trim();
  if (acct && !/^biz_[A-Za-z0-9]+$/.test(acct)) return false;
  const prod = String(env?.CK_WEEKLY_PRODUCT_ID || '').trim();
  if (prod && !/^prod_[A-Za-z0-9]+$/.test(prod)) return false;
  return true;
}
export function parseWhopTimeMs(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v <= 0) return null;
    const ms = Math.trunc(v < 1e12 ? v * 1000 : v);
    return Number.isSafeInteger(ms) && ms > 0 ? ms : null;
  }
  if (typeof v === 'string') {
    const s = v.trim();
    if (!s) return null;
    if (/^\d{9,13}$/.test(s)) {
      const n = Number(s);
      const ms = Math.trunc(n < 1e12 ? n * 1000 : n);
      return Number.isSafeInteger(ms) && ms > 0 ? ms : null;
    }
    const ms = Date.parse(s);
    return Number.isSafeInteger(ms) && ms > 0 ? ms : null;
  }
  return null;
}
const tagId = v => typeof v === 'string' ? v.trim() : (v && typeof v === 'object' && typeof v.id === 'string' ? v.id.trim() : '');
const uniqueTags = list => [...new Set(list.map(tagId).filter(Boolean))];
export function parseWeeklyWhopReceipt(event, { planId, accountId = '', productId = '', normEmail = s => String(s || '').trim().toLowerCase() } = {}) {
  const wantPlan = String(planId || '').trim();
  if (!wantPlan || !event || typeof event !== 'object' || Array.isArray(event)) return { matched: false, valid: false, reason: 'invalid_envelope' };
  const data = event.data;
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { matched: false, valid: false, reason: 'missing_data' };
  const variants = uniqueTags([
    data.variant_id, data.variant, data.plan_id, data.plan,
    data.membership?.variant_id, data.membership?.variant, data.membership?.plan_id, data.membership?.plan
  ]);
  if (!variants.length) return { matched: false, valid: false, reason: 'missing_variant' };
  if (variants.length > 1) return { matched: variants.includes(wantPlan), valid: false, conflict: true, reason: 'conflicting_variant' };
  if (variants[0] !== wantPlan) return { matched: false, valid: false, reason: 'other_plan' };

  const type = String(event.type || event.action || '').trim();
  if (!/^membership\./.test(type)) return { matched: true, valid: false, reason: 'non_membership_event' };
  const isRevokeEvent = /^membership\.(?:deactivated|went_invalid|cancel(?:ed|led)|expired|deleted)$/.test(type);
  const isStateEvent = /^membership\.(?:activated|updated|went_valid)$/.test(type);
  if (!isRevokeEvent && !isStateEvent) return { matched: true, valid: false, reason: 'ignored_event_type' };

  const accounts = uniqueTags([event.account_id, event.company_id, data.account_id, data.company_id, data.account, data.company]);
  if (accounts.length > 1) return { matched: true, valid: false, conflict: true, reason: 'conflicting_account' };
  if (accounts.length === 1 && !/^biz_[A-Za-z0-9]+$/.test(accounts[0])) return { matched: true, valid: false, reason: 'invalid_account_id' };
  const wantAccount = String(accountId || '').trim();
  if (wantAccount && (accounts.length !== 1 || accounts[0] !== wantAccount)) return { matched: true, valid: false, reason: 'account_mismatch' };

  const products = uniqueTags([data.product_id, data.product, data.membership?.product_id, data.membership?.product]);
  if (products.length > 1) return { matched: true, valid: false, conflict: true, reason: 'conflicting_product' };
  if (products.length === 1 && !/^prod_[A-Za-z0-9]+$/.test(products[0])) return { matched: true, valid: false, reason: 'invalid_product_id' };
  const wantProduct = String(productId || '').trim();
  if (wantProduct && (products.length !== 1 || products[0] !== wantProduct)) return { matched: true, valid: false, reason: 'product_mismatch' };

  const membershipId = tagId(data.id);
  if (membershipId && !/^mem_[A-Za-z0-9_-]+$/.test(membershipId)) return { matched: true, valid: false, reason: 'invalid_membership_id' };

  const hasTs = event.timestamp != null && event.timestamp !== '';
  const hasCreated = event.created_at != null && event.created_at !== '';
  const tsMs = hasTs ? parseWhopTimeMs(event.timestamp) : null;
  const createdMs = hasCreated ? parseWhopTimeMs(event.created_at) : null;
  if ((hasTs && tsMs === null) || (hasCreated && createdMs === null)) return { matched: true, valid: false, reason: 'invalid_timestamp' };
  if (tsMs !== null && createdMs !== null && tsMs !== createdMs) return { matched: true, valid: false, conflict: true, reason: 'conflicting_timestamp' };
  const at = tsMs ?? createdMs;
  if (!Number.isSafeInteger(at) || at <= 0) return { matched: true, valid: false, reason: 'missing_timestamp' };

  const userIds = uniqueTags([
    data.user_id, data.user, data.member?.user_id, data.member?.user,
    data.membership?.user_id, data.membership?.user
  ]);
  if (userIds.length > 1) return { matched: true, valid: false, conflict: true, reason: 'conflicting_user_id' };
  const whopUserId = userIds[0] || '';
  if (whopUserId && !/^user_[A-Za-z0-9]+$/.test(whopUserId)) return { matched: true, valid: false, reason: 'invalid_user_id' };

  const rawEmails = [
    data.email, data.user_email, data.user?.email,
    data.member?.email, data.member?.user?.email, data.membership?.user?.email
  ].filter(v => v != null && String(v).trim() !== '');
  const emails = [];
  for (const raw of rawEmails) {
    const norm = normEmail(raw);
    if (!norm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(norm)) return { matched: true, valid: false, reason: 'invalid_email' };
    if (!emails.includes(norm)) emails.push(norm);
  }
  if (emails.length > 1) return { matched: true, valid: false, conflict: true, reason: 'conflicting_email' };
  const email = emails[0] || '';
  if (!whopUserId && !email) return { matched: true, valid: false, reason: 'missing_identity' };

  for (const [k, raw] of [['current_period_end', data.current_period_end], ['renewal_period_end', data.renewal_period_end], ['expires_at', data.expires_at], ['cancels_at', data.cancels_at]]) {
    if (raw != null && raw !== '' && parseWhopTimeMs(raw) === null) return { matched: true, valid: false, reason: 'invalid_' + k };
  }
  const cpe = parseWhopTimeMs(data.current_period_end);
  const rpe = parseWhopTimeMs(data.renewal_period_end);
  if (cpe !== null && rpe !== null && cpe !== rpe) return { matched: true, valid: false, conflict: true, reason: 'conflicting_period_end' };
  const exp = parseWhopTimeMs(data.expires_at);
  const canAt = parseWhopTimeMs(data.cancels_at);
  const bounds = [cpe ?? rpe, exp, ...(data.cancel_at_period_end === true && canAt !== null ? [canAt] : [])].filter(x => x !== null);
  const until = bounds.length ? Math.min(...bounds) : null;

  const rawStatus = String(data.status ?? '').trim().toLowerCase();
  const grantableStatus = rawStatus === 'active' || rawStatus === 'trialing';
  if (!isRevokeEvent && isStateEvent && !rawStatus) return { matched: true, valid: false, reason: 'missing_status' };
  if (!isRevokeEvent && isStateEvent && grantableStatus && (!Number.isSafeInteger(until) || until <= 0)) {
    return { matched: true, valid: false, reason: 'missing_period_end' };
  }
  const active = !isRevokeEvent && isStateEvent && grantableStatus && Number.isSafeInteger(until) && until > 0;
  const status = isRevokeEvent && grantableStatus ? 'deactivated' : (rawStatus || 'deactivated');
  return {
    matched: true,
    valid: true,
    type,
    whopUserId,
    email,
    proof: {
      planId: wantPlan,
      ...(membershipId ? { membershipId } : {}),
      ...(whopUserId ? { whopUserId } : {}),
      ...(accounts[0] ? { accountId: accounts[0] } : {}),
      ...(products[0] ? { productId: products[0] } : {}),
      status,
      until: active ? until : (until ?? 0),
      at,
      active
    }
  };
}
export function selectLatestWeeklyProof({ emailProof = null, userProof = null, boundWhopUserId = '' } = {}) {
  const wantUser = String(boundWhopUserId || '').trim();
  const safeEmail = emailProof && typeof emailProof === 'object' && (!wantUser || !emailProof.whopUserId || emailProof.whopUserId === wantUser) ? emailProof : null;
  const safeUser = userProof && typeof userProof === 'object' && (!wantUser || !userProof.whopUserId || userProof.whopUserId === wantUser) ? userProof : null;
  if (safeEmail && safeUser) {
    const eAt = Number(safeEmail.at) || 0;
    const uAt = Number(safeUser.at) || 0;
    if (uAt > eAt) return safeUser;
    if (eAt > uAt) return safeEmail;
    return safeUser.active === false ? safeUser : safeEmail.active === false ? safeEmail : safeUser;
  }
  return safeUser || safeEmail || null;
}
export function premiumAccess({admin=false, legacy=false, plan, proof, now=Date.now()}) {
  if (admin || legacy) return true;
  return Boolean(plan && proof?.planId === plan && proof.active === true &&
    ['active','trialing'].includes(proof.status) && Number.isSafeInteger(proof.until) && now < proof.until);
}
const restricted = /^(?:kingProps?|kingSignal|kingIds?|isKingSignal|isQueenAltLine|isAltLine|queenAlt.*|altLines?|altLineProps|bdlAlt.*|alternateLines?|premiumSignals?|regularQueenIds)$/i;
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
  return {...doc,kingHistory,queenHistory,pendingToday};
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
