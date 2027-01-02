// Observations stay with the actual server objects. JSON and clones cannot
// turn an old slip, client flag or synthetic research row into fresh evidence.
const histories = new WeakMap(), quotes = new WeakMap(), joined = new WeakMap();
const numericId = value => /^[1-9]\d*$/.test(String(value));
const dec = x => Number.isFinite(x) && x > 1;
const day = date => Date.parse(date + 'T00:00:00Z') / 86400000;
const regular = row => row && ['pts','fg3m'].includes(row.market) &&
  ['over','under'].includes(row.side) && Number.isFinite(row.line) && row.line > 0 &&
  dec(row.decimalOdds) && !row.stale && !row.oddsStale && !row.unauthorized &&
  !row.isQueenAltLine && !row.isAltLine && row.selectionKind !== 'alt';
export function observeEnabled() {
  return typeof process !== 'undefined' &&
    (process.env.CK_KING_V3_ENABLED === '1' || process.env.CK_KING_3PM_ENABLED === '1');
}

// Persist only the compact starter lists on the server's completed-game
// cache. A pre-upgrade cache without a lineup is never proof of a start.
export function finalLineups(summary, eventId, normalizeTeam) {
  const match = summary?.header?.competitions?.[0];
  const groups = summary?.boxscore?.players;
  if (String(match?.id) !== String(eventId) || match?.status?.type?.completed !== true ||
      !Array.isArray(groups) || groups.length !== 2) return null;
  const teams = Object.create(null), ids = new Set();
  for (const g of groups) {
    const team = normalizeTeam(g?.team?.abbreviation || '');
    const rows = g?.statistics?.[0]?.athletes;
    if (!team || teams[team] || !Array.isArray(rows)) return null;
    const first = [];
    for (const r of rows) {
      const id = String(r?.athlete?.id || '');
      if (!numericId(id) || ids.has(id)) return null;
      ids.add(id);
      if (r.starter === true) {
        if (r.didNotPlay) return null;
        first.push(id);
      }
    }
    if (first.length !== 5) return null;
    teams[team] = first;
  }
  return teams;
}

// Only count a contiguous, completed interval. A partial scoreboard, cache
// eviction or missing game must never allow a sixth game to replace a gap.
export function retainHistory(analytics, days, scoreboards, games, observedMs) {
  if (!Number.isFinite(observedMs) || !days.length || !analytics) return;
  const byId = new Map(games.map(g => [g.id, g]));
  const history = new Map(), lastByTeam = new Map(), seen = new Set();
  let through = day(days[0]);
  for (let i=0; i<days.length; i++) {
    const sb = scoreboards[i];
    if (sb?.failed || sb?.missingSchedule || sb?.date !== days[i] || !Array.isArray(sb.events) || day(sb.date)!==through-i) break;
    const list = [], teams = new Set(), athletes = new Set();
    let bad=false;
    for (const event of sb.events) {
      const status = event?.status?.type;
      if (['STATUS_POSTPONED','STATUS_CANCELED','STATUS_CANCELLED'].includes(status?.name)) continue;
      const id=String(event?.id || ''), g=byId.get(id);
      const tris = g?.teams instanceof Map ? [...g.teams.values()].map(t=>t.tri) : [];
      if (status?.state !== 'post' || status.completed !== true || !numericId(id) || seen.has(id) ||
          g?.date !== sb.date || !Array.isArray(g.playerAppearances) || tris.length !== 2 ||
          new Set(tris).size !== 2 || tris.some(t=>!t||teams.has(t))) { bad=true; break; }
      seen.add(id);
      for (const t of tris) teams.add(t);
      const played=[];
      for (const a of g.playerAppearances) {
        const playerId=String(a.espnPlayerId || '');
        if (!numericId(playerId) || athletes.has(playerId) || String(a.gameId)!==id ||
            !tris.includes(a.team) || !Number.isFinite(a.minutes) || a.minutes<0) { bad=true; break; }
        athletes.add(playerId);
        if (a.minutes>0) played.push({playerId,gameId:id,completed:true,day:through-i,minutes:a.minutes,team:a.team,completedMs:observedMs});
      }
      if (bad || tris.some(t=>played.filter(a=>a.team===t).length < 5)) { bad=true; break; }
      list.push({g,tris,played});
    }
    if (bad) break;
    for (const {g,tris,played} of list) {
      for (const t of tris) if (!lastByTeam.has(t)) {
        const starters = g.officialFive?.[t];
        const valid = Array.isArray(starters) && starters.length===5 && new Set(starters).size===5 &&
          starters.every(id=>played.some(a=>a.playerId===id && a.team===t));
        lastByTeam.set(t,valid ? {team:t,completed:true,latestTeamGame:true,day:through-i,gameId:g.id,starters:[...starters]} : null);
      }
      for (const a of played) {
        const list=history.get(a.playerId) || [];
        if (list.length<5) list.push(a);
        history.set(a.playerId,list);
      }
    }
  }
  histories.set(analytics,{through,history,lastByTeam,observedMs});
}

// Mark only pairs observed on a successful refresh. Cached fallbacks keep
// their first observation time. Alternate, partial and mixed-source lines fail.
function key(r) {
  return JSON.stringify([r.gameKey,r.espnGameId && String(r.espnGameId),r.playerKey,r.team,r.market,r.line,r.bookmaker,Date.parse(r.tipISO)]);
}
export function retainPairs(rows, observedMs, source) {
  if (!Number.isFinite(observedMs)) return;
  const groups = new Map();
  for (const r of rows) {
    if (!regular(r) || !r.bookmaker || !r.playerKey || !r.team || !r.gameKey ||
        !numericId(r.espnGameId) || !(Date.parse(r.tipISO)>observedMs)) continue;
    const k=key(r), list=groups.get(k) || [];
    list.push(r); groups.set(k,list);
  }
  for (const list of groups.values()) {
    const over = list.find(r=>r.side==='over'), under = list.find(r=>r.side==='under');
    if (list.length!==2 || !over || !under || !over.id || !under.id ||
        over.espnPlayerId!==under.espnPlayerId || over.id===under.id) continue;
    if (source==='primary' && !numericId(over.espnPlayerId)) continue;
    quotes.set(over,{capturedMs:observedMs,underOdds:under.decimalOdds,overOdds:over.decimalOdds,
      book:over.bookmaker,source,offerId:over.id});
  }
}
export function retainRegularInputs(rows, ext, nowMs, ttlMs) {
  const h=histories.get(ext?.analytics);
  if (!h || !Number.isFinite(nowMs) || h.observedMs>nowMs) return;
  const offered=new Map(), ids = new Set(), duplicates = new Set();
  for(const q of ext.externalProps || []) if(quotes.has(q)) {
    const k=key(q);
    offered.set(k,offered.has(k) ? null : q);
  }
  for(const row of rows) {
    if (ids.has(row.id)) duplicates.add(row.id);
    ids.add(row.id);
  }
  for(const r of rows) {
    if(!regular(r) || r.side!=='over' || !r.id || duplicates.has(r.id) || !numericId(r.espnPlayerId) ||
       !numericId(r.espnGameId) || !Number.isFinite(r.score) || !Number.isFinite(ttlMs) || ttlMs<=0) continue;
    const q=offered.get(key(r)), pair=quotes.get(q);
    if (!pair || r.id!==q.id || r.decimalOdds!==pair.overOdds ||
        (q.espnPlayerId && String(q.espnPlayerId)!==String(r.espnPlayerId)) ||
        pair.capturedMs>nowMs || pair.capturedMs+ttlMs<=nowMs) continue;
    const events = (ext.games || []).filter(e=>String(e.espnGameId)===String(r.espnGameId));
    if (events.length!==1 || events[0].gameKey!==r.gameKey || events[0].state!=='pre' ||
        ![events[0].away,events[0].home].includes(r.team) || Date.parse(events[0].tipISO)!==Date.parse(r.tipISO)) continue;
    const playerId=String(r.espnPlayerId);
    const appearances=h.history.get(playerId);
    if (appearances?.length!==5) continue;
    joined.set(r,{...pair,expires:pair.capturedMs+ttlMs,scoreMs:nowMs,score:r.score,id:r.id,
      key:key(r),line:r.line,market:r.market,playerId,gameId:String(r.espnGameId),team:r.team,
      appearances,historyThrough:h.through,projection:h.lastByTeam.get(r.team) || null});
  }
}
export function observedRegular(r, nowMs) {
  const e=joined.get(r);
  if (!e || !regular(r) || r.side!=='over' || e.key!==key(r) || e.id!==r.id ||
      String(r.espnPlayerId)!==e.playerId || e.score!==r.score || e.overOdds!==r.decimalOdds ||
      !(e.scoreMs<=nowMs && nowMs<e.expires && nowMs<Date.parse(r.tipISO))) return null;
  return e;
}
