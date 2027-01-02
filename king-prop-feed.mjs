// Server-only. Cache completed days independently of the public and member slates.
// The browser only receives the union of qualifying posted IDs and its expiry.
import { gunzipSync, gzipSync } from 'node:zlib';
import { advance, inWindow, openingPoints, dayNumber } from './king-prop-rule.mjs';
import { normalizeTeamTri } from './site/court-kings/pipeline.mjs';
import { formatEtSlateDate } from './site/court-kings/top-group.mjs';
import { combineKingProps, regularPoints } from './site/court-kings/king-props.mjs';
import { evaluatePreTipSignalSets } from './king-signal.mjs';
import { followupVersion, skipFollowup } from './king-followup.mjs';

import { evaluateRegularLane } from './king-v3-bridge.mjs';

const espn = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/';
const bdl = 'https://api.balldontlie.io';
const seasonOf = date => Number(date.slice(0,4)) - Number(date.slice(5,7) < '10');
const iso = day => new Date(day * 86400000).toISOString().slice(0,10);
const norm = name => String(name || '').normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();
const full = p => norm(p.first_name + ' ' + p.last_name);
// Known provider aliases verified against player IDs, team and game logs.
const aliases = new Map(Object.entries({
  alexsarr:1028028405, acebailey:1057260888, boneshyland:17896031,
  morezjohnsonjr:1091341156, bubcarrington:1028025235, nicclaxton:666508,
  labaronphilonjr:1091352730, craigporterjr:56677872,
}));
const samePlayer = (p,name) => Boolean(p?.id && name &&
  (aliases.has(norm(name)) ? aliases.get(norm(name)) === p.id : full(p) === norm(name)));
const matchup = g => normalizeTeamTri(g.visitor_team.abbreviation) + '-' + normalizeTeamTri(g.home_team.abbreviation);
const decode = data => JSON.parse(gunzipSync(Buffer.from(data, 'base64'), {maxOutputLength:4000000}).toString());

export function restoreSeason(season, cfg, seed) {
  const players = {};
  let through = dayNumber(season + '-10-01') - 1;
  if (season === 2026) {
    if (!seed) throw Error('Missing season reference');
    for (const [id, rows] of Object.entries(decode(seed))) {
      const player = players[id] = {};
      for (const [offset, minutes, points, ot, started, reset, eligible, opening] of rows) {
        advance(player, {date:iso(through+1+offset), minutes, points, ot, starter:!!started,
          reset:!!reset, eligible:!!eligible, opening}, cfg);
        player.lastGamePoints = points;
      }
    }
    through = dayNumber('2026-12-26');
  }
  return {through, players};
}

// Both team and player must match the exact scheduled game. Never promote a
// projection marked expected, a partial lineup or a quote from after tip-off.
export function confirmedPicks(slate, games, lineups, players, cfg, nowMs, version = followupVersion()) {
  const today = formatEtSlateDate(nowMs);
  const picks = [];
  for (const row of slate.props) {
    if (!regularPoints(row,nowMs) || !row.espnPlayerId ||
        formatEtSlateDate(Date.parse(row.tipISO)) !== today || !inWindow(players[row.espnPlayerId], today, cfg)) continue;
    const matches = games.filter(g => g.date === today && matchup(g) === row.gameKey &&
      !g.postponed && !['final','live','in_progress'].includes(g.status_state) && Date.parse(g.datetime) > nowMs);
    if (matches.length !== 1) continue;
    const game = matches[0];
    const team = [game.home_team,game.visitor_team].find(t => normalizeTeamTri(t.abbreviation) === row.team);
    if (!team) continue;
    const teams = lineups.filter(l => l.team_id === team.id && l.game_id === game.id);
    const lineup = teams[0];
    if (teams.length !== 1 || lineup.status !== 'confirmed' || !(Date.parse(lineup.updated_at) <= nowMs) ||
        lineup.lineup?.length !== 5 || !lineup.lineup.every(x => x.player?.id) || new Set(lineup.lineup.map(x => x.player?.id)).size !== 5) continue;
    if (lineup.lineup.filter(x => samePlayer(x.player,row.player)).length !== 1) continue;
    if (version === 'v2' && skipFollowup(players[row.espnPlayerId], row)) continue;
    picks.push(row);
  }
  return picks;
}

export function recordFinal(state, date, summary, eventId, game, stats, quotes, cfg) {
  const comp = summary.header?.competitions?.[0];
  if (String(comp?.id) !== String(eventId) || !comp?.status?.type?.completed ||
      summary.boxscore?.players?.length !== 2 || game.date !== date) throw Error('Incomplete final');
  const ot = Math.max(0, Number(comp.status.period || game.period) - 4);
  const seen = new Set();
  for (const group of summary.boxscore.players) {
    const team = normalizeTeamTri(group.team.abbreviation);
    const block = group.statistics[0];
    if (block.athletes.filter(row => row.starter === true).length !== 5) throw Error('Incomplete starters');
    for (const row of block.athletes) {
      const id = String(row.athlete?.id || '');
      if (!/^\d+$/.test(id) || seen.has(id)) throw Error('Ambiguous player');
      seen.add(id);
      const p = state.players[id] ??= {};
      const raw = key => row.stats?.[block.keys.indexOf(key)];
      if (row.didNotPlay || raw('minutes') === '--') {
        const reason = String(row.reason || '');
        p.absences = /injur|sprain|strain|fracture|contusion|soreness|surgery|tendin|concussion|tear|ankle|knee|hamstring|calf|back pain/i.test(reason) &&
          !/coach|rest|personal|suspension|illness|management/i.test(reason) ? (p.absences || 0)+1 : 0;
        continue;
      }
      const minutes = Number(raw('minutes')), points = Number(raw('points'));
      if (!Number.isFinite(minutes) || !Number.isFinite(points) || typeof row.starter !== 'boolean')
        throw Error('Incomplete player box');
      const found = stats.filter(s => s.game?.id === game.id && normalizeTeamTri(s.team?.abbreviation) === team &&
        s.pts === points && samePlayer(s.player,row.athlete.displayName));
      const opening = found.length === 1 ? openingPoints(quotes,game.id,found[0].player.id,game.datetime) : null;
      advance(p, {date, minutes, points, ot, starter:row.starter, reset:p.absences >= cfg.absence,
        eligible:row.injuryExit !== true && !/left game|did not return|ruled out/i.test(row.reason || ''), opening},cfg);
      p.lastGamePoints = points;
    }
  }
}

// Only the threes lane consumes the current confirmed lineup. Match the
// exact fixture, team, provider timestamp and a single player identity.
export function currentStarter(feed,row,nowMs) {
  if (!feed || !(feed.until>nowMs) || !Array.isArray(feed.games) || !Array.isArray(feed.lineups)) return null;
  const today = formatEtSlateDate(nowMs), tip = Date.parse(row.tipISO);
  const games = feed.games.filter(g=>g.date===today && matchup(g)===row.gameKey && !g.postponed &&
    !['final','live','in_progress'].includes(g.status_state) && Date.parse(g.datetime)===tip && tip>nowMs);
  if (games.length!==1) return null;
  const [game]=games;
  const team = [game.home_team,game.visitor_team].find(t=>normalizeTeamTri(t.abbreviation)===row.team);
  if (!team?.id || !game.id) return null;
  const candidates = feed.lineups.filter(l=>l.game_id===game.id && l.team_id===team.id);
  const lineup=candidates[0], confirmedMs=Date.parse(lineup?.updated_at);
  if (candidates.length!==1 || lineup.status!=='confirmed' || !(confirmedMs<=nowMs && confirmedMs<tip) ||
      !Array.isArray(lineup.lineup) || lineup.lineup.length!==5 ||
      !lineup.lineup.every(x=>x.player?.id) || new Set(lineup.lineup.map(x=>String(x.player.id))).size!==5) return null;
  const matching=lineup.lineup.filter(x=>samePlayer(x.player,row.player));
  if (matching.length>1) return null;
  return {isStarter:matching.length===1,confirmedMs,expires:feed.until};
}

export function createKingFeed({env = process.env, fetchImpl = globalThis.fetch, kingV3Evaluator, king3PMEvaluator} = {}) {
  let cache, inflight, retryAt = 0, snapshot;
  async function request(url) {
    const headers = url.startsWith(bdl + '/') ? {Authorization: env.BALLDONTLIE_API_KEY} : {};
    const res = await fetchImpl(url,{headers,redirect:'error',signal:AbortSignal.timeout(8000)});
    if (!res.ok) throw Error('Provider unavailable');
    return res.json();
  }
  async function data(path) {
    const json = await request(bdl + path);
    if (!Array.isArray(json.data) || json.meta?.next_cursor) throw Error('Partial provider response');
    return json.data;
  }
  const gamesOn = date => data('/v1/games?dates[]='+date+'&per_page=100');
  async function catchUp(kv, today, cfg) {
    const season = seasonOf(today), key = 'court-kings/king-state/v1/'+season;
    if (cache?.season !== season) {
      const saved = await kv.get(key);
      const state = saved?.gz ? decode(saved.gz) : restoreSeason(season,cfg,env.CK_KP_HISTORY_V1);
      cache = {season,state};
    }
    const end = dayNumber(today)-1;
    // Commit complete days only. Fail closed on outages and cap catch-up per pass.
    for (let i=0; i<4 && cache.state.through < end; i++) {
      const state = structuredClone(cache.state), date = iso(state.through+1);
      const schedule = await request(espn+'scoreboard?dates='+date.replaceAll('-','')+'&limit=50');
      if (!Array.isArray(schedule.events)) throw Error('Missing schedule');
      const events = schedule.events.filter(e => [2,3,5].includes(Number(e.season?.type)) &&
        !['STATUS_POSTPONED','STATUS_CANCELED','STATUS_CANCELLED'].includes(e.status?.type?.name));
      const games = events.length ? await gamesOn(date) : [];
      for (const event of events) {
        if (!event.status?.type?.completed || !/^\d+$/.test(event.id)) throw Error('Incomplete day');
        const teams = event.competitions[0].competitors;
        const tri = side => normalizeTeamTri(teams.find(t => t.homeAway === side)?.team.abbreviation);
        const candidates = games.filter(g => matchup(g) === tri('away')+'-'+tri('home') && !g.postponed);
        if (candidates.length !== 1) throw Error('Ambiguous fixture');
        const game = candidates[0];
        const summary = await request(espn+'summary?event='+event.id);
        const stats = await data('/v1/stats?game_ids[]='+game.id+'&per_page=100');
        const quotes = await data('/nba/v2/odds/player_props/opening?game_id='+game.id+'&prop_type=points');
        if (!stats.length) throw Error('Missing box score');
        recordFinal(state,date,summary,event.id,game,stats,quotes,cfg);
      }
      state.through++;
      await kv.set(key,{gz:gzipSync(JSON.stringify(state)).toString('base64')});
      cache.state=state;
    }
    if (cache.state.through !== end) throw Error('History catching up');
    return cache.state.players;
  }
  // A missing prior-rule configuration or catch-up failure cannot block
  // the independent current lineup feed. Reuse a successful legacy read.
  let liveCache, loadingCurrent, currentRetry = 0;
  async function current(nowMs) {
    const today = formatEtSlateDate(nowMs);
    if (liveCache?.today===today && liveCache.until>nowMs) return liveCache;
    if (!env.BALLDONTLIE_API_KEY || currentRetry>nowMs ||
        env.NODE_ENV==='test' && fetchImpl===globalThis.fetch) return null;
    loadingCurrent ??= Promise.all([gamesOn(today),data('/nba/v1/projected_lineups?dates[]='+today+'&per_page=100')])
      .then(([games,lineups])=>liveCache={games,lineups,today,until:nowMs+120000})
      .catch(()=>{ currentRetry=nowMs+120000; return null; }).finally(()=>{ loadingCurrent=null; });
    return loadingCurrent;
  }
  async function refresh(kv,nowMs) {
    const today = formatEtSlateDate(nowMs);
    const cfg = JSON.parse(env.CK_KP_SCHEMA_V1);
    const players = await catchUp(kv,today,cfg);
    const currentFeed = env.CK_KING_3PM_ENABLED==='1' ? await current(nowMs) : null;
    const games = currentFeed?.games ?? await gamesOn(today);
    const lineups = currentFeed?.lineups ?? await data('/nba/v1/projected_lineups?dates[]='+today+'&per_page=100');
    snapshot = {today, players, games, lineups, cfg, until:nowMs+120000};
    return snapshot;
  }
  async function get(kv, nowMs) {
    if (!env.CK_KP_SCHEMA_V1 || !env.BALLDONTLIE_API_KEY || env.NODE_ENV === 'test' && fetchImpl === globalThis.fetch) return null;
    if (snapshot?.today === formatEtSlateDate(nowMs) && snapshot.until > nowMs) return snapshot;
    if (retryAt > nowMs) return null;
    inflight ??= refresh(kv,nowMs).catch(() => {retryAt=nowMs+120000;return null;}).finally(()=>{inflight=null;});
    return inflight;
  }
  return async function memberSlate(kv,slate,statsData,nowMs,background = false) {
    if (!slate?.props?.length || slate.stale) return slate;
    const legacy = evaluatePreTipSignalSets({slate,statsData,nowMs}).idsBySignal?.get('King');
    const original = slate.props.filter(r => legacy?.has(r?.id) && regularPoints(r,nowMs));
    const bounded = job => background ? job : Promise.race([job,new Promise(resolve=>setTimeout(resolve,800,null).unref())]);
    const [feed,live] = await Promise.all([bounded(get(kv,nowMs)),
      env.CK_KING_3PM_ENABLED==='1' && slate.props.some(r=>r?.market==='fg3m' && r.side==='over') ? bounded(current(nowMs)) : null]);
    const version = followupVersion(env);
    const additional = feed ? confirmedPicks(slate,feed.games,feed.lineups,feed.players,feed.cfg,nowMs,version) : [];
    const ids = combineKingProps(original,additional).map(r=>r.id);
    const originalIds = new Set(original.map(row => row.id));
    const rules = Object.fromEntries(ids.map(id => [id, originalIds.has(id) ? 'original' : `court-${version}`]));
    const decisionMs=env.NODE_ENV==='test' ? nowMs : Math.max(nowMs,Date.now());
    const lanes = {};
    if (env.CK_KING_V3_ENABLED==='1') lanes.v3=evaluateRegularLane({
      slate,market:'pts',nowMs:decisionMs,evaluate:kingV3Evaluator
    });
    if (env.CK_KING_3PM_ENABLED==='1') lanes.threePm=evaluateRegularLane({
      slate,market:'fg3m',nowMs:decisionMs,evaluate:king3PMEvaluator,
      currentLineup:r=>currentStarter(live,r,decisionMs)
    });
    return { ...slate, kingProps: {ids,rules,until:nowMs+16*60000,...lanes} };
  };
}
export const memberKingSlate = createKingFeed();
