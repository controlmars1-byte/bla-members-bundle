// COURT KINGZ — Server-Side Pregame Snapshot Persistence & Official Final Box-Score Resolver
// Freezes qualifying props strictly before tip-off into existing approved kv storage.
// Grades frozen snapshots against official final NBA box scores without recalculating scores or backfilling missing snapshots.

import { normalizeTeamTri } from './pipeline.mjs';
import {
  formatEtSlateDate,
  freezePregameQualifyingProps,
  gradeScorecardSnapshot,
} from './top-group.mjs';
import { evaluatePreTipSignalSets } from '../../king-signal.mjs';
import { splitByMinutesRule } from './minutes-rule.mjs';
import { evaluateQueenV2Candidates, queenV2Enabled, matchObservedQuotes } from '../../queen-v2-bridge.mjs';

const SCORECARD_KEY_PREFIX = 'court-kings/scorecard/v1/';
const SCORECARD_INDEX_KEY = 'court-kings/scorecard/v1/index';
// Results are listed from 25 Dec (owner, 26 Dec 2026). Earlier days are kept in storage, just not listed or counted.
export const SCORECARD_FRESH_START = '2026-12-25';
const listedDates = index => [...new Set([index?.dates, index?.archived].flatMap(list => (Array.isArray(list) ? list : [])))].filter(d => d >= SCORECARD_FRESH_START).sort();
const FINAL_BOX_CACHE = new Map();
const FINAL_BOX_TTL_MS = 3 * 60 * 1000;
// A finished game whose box score did not load is asked for again soon, and a game that was already final never drops back to pending.
const INCOMPLETE_RETRY_MS = 15 * 1000;
const LIVE_SLATE_TTL_MS = 60 * 1000; // while games are still on, finished ones show up within a minute
const LAST_GOOD_FINAL = new Map(); // ESPN event ID -> its last complete official final

function cleanPlayerKey(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(jr|sr|ii|iii|iv)\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseMinutesNum(minVal) {
  if (typeof minVal === 'number' && Number.isFinite(minVal) && minVal >= 0) return minVal;
  if (typeof minVal !== 'string') return 0;
  const parts = minVal.trim().split(':');
  if (parts.length === 2) {
    const m = Number(parts[0]);
    const s = Number(parts[1]);
    return Number.isFinite(m) && Number.isFinite(s) ? m + s / 60 : 0;
  }
  const n = Number(parts[0]);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parseDashPair(str) {
  const m = /^(\d+)-(\d+)$/.exec(String(str ?? '').trim());
  return m ? [Number(m[1]), Number(m[2])] : [null, null];
}

// Final score as printed by the official scoreboard. Anything else is unverified, never zero.
function strictScore(v) {
  const s = typeof v === 'number' ? String(v) : typeof v === 'string' ? v.trim() : '';
  return /^\d{2,3}$/.test(s) ? Number(s) : null;
}

// Display-only analytics facts. The scoreboard and that same event's box-score header must agree on
// event ID, both teams and both scores; otherwise the margin stays unverified (null). Never used to grade.
function verifiedFinalScore({ eventId, away, home, awayComp, homeComp, summary }) {
  const header = summary?.header;
  const comp = Array.isArray(header?.competitions) && header.competitions.length === 1 ? header.competitions[0] : null;
  if (!eventId || !away || !home || !comp || String(header?.id ?? comp.id ?? '') !== eventId) return null;
  if (comp.status?.type?.completed !== true) return null;
  const side = ha => {
    const found = (Array.isArray(comp.competitors) ? comp.competitors : []).filter(c => c?.homeAway === ha);
    return found.length === 1 ? found[0] : null;
  };
  const a = side('away');
  const h = side('home');
  if (normalizeTeamTri(a?.team?.abbreviation || '') !== away || normalizeTeamTri(h?.team?.abbreviation || '') !== home) return null;
  const awayScore = strictScore(awayComp?.score);
  const homeScore = strictScore(homeComp?.score);
  if (awayScore === null || homeScore === null || awayScore === homeScore) return null;
  if (strictScore(a?.score) !== awayScore || strictScore(h?.score) !== homeScore) return null;
  return { eventId, gameKey: `${away}-${home}`, awayScore, homeScore, finalMargin: Math.abs(homeScore - awayScore), source: 'espn_scoreboard_and_boxscore' };
}

async function fetchJsonWithTimeout(url, fetchImpl = globalThis.fetch, timeoutMs = 6500) {
  if (typeof fetchImpl !== 'function') return null;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, {
      headers: { Accept: 'application/json' },
      signal: ac.signal,
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function parseEspnSummaryPlayerBoxes(summary) {
  const playersByKey = new Map();
  const playersById = new Map();
  const groups = Array.isArray(summary?.boxscore?.players) ? summary.boxscore.players : [];
  for (const teamGroup of groups) {
    const statBlocks = Array.isArray(teamGroup?.statistics) ? teamGroup.statistics : [];
    for (const block of statBlocks) {
      const keys = Array.isArray(block?.keys) ? block.keys : [];
      const idxOf = name => keys.findIndex(k => k === name || k.startsWith(`${name}-`));
      const minIdx = idxOf('minutes');
      const ptsIdx = idxOf('points');
      const rebIdx = idxOf('rebounds');
      const astIdx = idxOf('assists');
      const stlIdx = idxOf('steals');
      const blkIdx = idxOf('blocks');
      const fgIdx = keys.findIndex(k => k.toLowerCase().includes('fieldgoalsmade'));
      const fg3Idx = keys.findIndex(k => k.toLowerCase().includes('threepointfieldgoalsmade'));

      for (const row of Array.isArray(block?.athletes) ? block.athletes : []) {
        const athlete = row?.athlete;
        const name = athlete?.displayName || athlete?.fullName || '';
        const pid = athlete?.id ? String(athlete.id) : '';
        const stats = Array.isArray(row?.stats) ? row.stats : [];
        const dnp = Boolean(row?.didNotPlay || !stats.length);
        const mins = dnp ? 0 : parseMinutesNum(minIdx >= 0 ? stats[minIdx] : '0');
        const numAt = i => (i >= 0 && stats[i] !== undefined && stats[i] !== '' ? Number(stats[i]) : null);
        const [fgm] = fgIdx >= 0 ? parseDashPair(stats[fgIdx]) : [null, null];
        const [fg3m] = fg3Idx >= 0 ? parseDashPair(stats[fg3Idx]) : [null, null];
        const pts = numAt(ptsIdx);
        const reb = numAt(rebIdx);
        const ast = numAt(astIdx);
        const stl = numAt(stlIdx);
        const blk = numAt(blkIdx);
        const played = !dnp && (mins > 0 || [pts, reb, ast, fgm, fg3m, stl, blk].some(v => typeof v === 'number' && v > 0));
        const record = {
          played,
          didNotPlay: !played,
          minutes: mins,
          pts: Number.isFinite(pts) ? pts : null,
          reb: Number.isFinite(reb) ? reb : null,
          ast: Number.isFinite(ast) ? ast : null,
          stl: Number.isFinite(stl) ? stl : null,
          blk: Number.isFinite(blk) ? blk : null,
          fgm: Number.isFinite(fgm) ? fgm : null,
          fg3m: Number.isFinite(fg3m) ? fg3m : null,
        };
        const pKey = cleanPlayerKey(name);
        if (pKey) playersByKey.set(pKey, record);
        if (pid) playersById.set(pid, record);
      }
    }
  }
  return { playersByKey, playersById };
}

// The official scoreboard is the complete date schedule, not merely the games
// that happened to have a qualifying prop. A partially finished slate is private.
export function verifiedSlateCompletion(slateDate, events, finals, nowMs) {
  const date=String(slateDate||"");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Array.isArray(events)||!events.length)return null;
  const ids=events.map(e=>String(e?.id||""));
  if(ids.some(id=>!/^\d+$/.test(id))||new Set(ids).size!==ids.length)return null;
  for(let i=0;i<events.length;i++){
    const ev=events[i],id=ids[i],rec=finals.get(id),comp=ev?.competitions?.[0];
    if(!comp||!rec||rec.state!=="post")return null;
    if(typeof ev.date!=="string"||!Number.isFinite(Date.parse(ev.date))||formatEtSlateDate(Date.parse(ev.date))!==date)return null;
    if(rec.voidedGame!==true&&!(rec.officialFinal===true&&rec.verifiedScore?.eventId===id))return null;
  }
  return {complete:true,slateDate:date,source:"espn_scoreboard_and_boxscore",scheduledGames:ids.length,terminalGames:ids.length,checkedAt:new Date(nowMs).toISOString()};
}
export async function listGuestScorecardDates(kv,nowMs=Date.now()){
  const today=formatEtSlateDate(nowMs),idx=await kv.get(SCORECARD_INDEX_KEY);
  return [...new Set([today,...listedDates(idx)])].filter(d=>typeof d==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&d>=SCORECARD_FRESH_START&&d<=today).sort().reverse();
}

// A settled day must survive an idle member board and a cold web process.
export async function archiveRecentGuestScorecards(kv, nowMs = Date.now(), fetchImpl = globalThis.fetch) {
  const { publishGuestScorecard, readPublishedGuestScorecard } = await import('./guest-settled-view.mjs');
  const index = await kv.get(SCORECARD_INDEX_KEY);
  const today = formatEtSlateDate(nowMs);
  const recent = listedDates(index).filter(date => date <= today).slice(-3).reverse();
  for (const date of recent) {
    if (await readPublishedGuestScorecard(kv, { slateDate: date })) continue;
    const source = await kv.get(SCORECARD_KEY_PREFIX + date);
    if (!source?.entries?.length && !source?.kingEntries?.length) continue;
    const graded = await getGradedScorecardFromKv({ kv, requestedDate: date, nowMs, fetchImpl });
    await publishGuestScorecard(kv, graded);
  }
}

export async function resolveOfficialFinalsForDate(slateDate, { fetchImpl = globalThis.fetch, nowMs = Date.now() } = {}) {
  const ymdCompact = String(slateDate || '').replace(/-/g, '');
  if (!/^\d{8}$/.test(ymdCompact)) return new Map();

  const cached = FINAL_BOX_CACHE.get(ymdCompact);
  if (cached && nowMs - cached.at < FINAL_BOX_TTL_MS) {
    return cached.finals;
  }

  const sb = await fetchJsonWithTimeout(
    `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${ymdCompact}`,
    fetchImpl
  );
  if (!Array.isArray(sb?.events) && cached) return cached.finals;
  let incomplete = !Array.isArray(sb?.events);
  const finals = new Map();
  const events = Array.isArray(sb?.events) ? sb.events : [];

  await Promise.all(
    events.map(async ev => {
      const comp = ev?.competitions?.[0];
      const statusType = comp?.status?.type || ev?.status?.type || {};
      const state = String(statusType.state || '').toLowerCase();
      const name = String(statusType.name || '').toUpperCase();
      const completed = statusType.completed === true && state === 'post';
      const voidedGame = /POSTPONED|CANCELED|CANCELLED/.test(name);

      const awayComp = comp?.competitors?.find(c => c.homeAway === 'away');
      const homeComp = comp?.competitors?.find(c => c.homeAway === 'home');
      const away = normalizeTeamTri(awayComp?.team?.abbreviation || '');
      const home = normalizeTeamTri(homeComp?.team?.abbreviation || '');
      const gameKey = away && home ? `${away}-${home}` : '';
      const eventId = ev?.id ? String(ev.id) : '';
      const scoreText =
        away && home && awayComp?.score != null && homeComp?.score != null
          ? `${away} ${awayComp.score} · ${home} ${homeComp.score}${completed ? ' (Final)' : ''}`
          : completed
            ? 'Official Final'
            : 'In progress';

      if (voidedGame) {
        const rec = { officialFinal: false, voidedGame: true, state: 'post', finalScoreLabel: `${away || ''} @ ${home || ''} · Postponed`.trim() };
        if (gameKey) finals.set(gameKey, rec);
        if (eventId) finals.set(eventId, rec);
        return;
      }

      if (!completed) {
        const rec = { officialFinal: false, voidedGame: false, state: state || 'pre', finalScoreLabel: scoreText };
        if (gameKey) finals.set(gameKey, rec);
        if (eventId) finals.set(eventId, rec);
        return;
      }

      const readSummary = () => fetchJsonWithTimeout(
        `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${encodeURIComponent(eventId)}`,
        fetchImpl
      );
      const summary = eventId ? (await readSummary()) || (await readSummary()) : null;
      const { playersByKey, playersById } = summary
        ? parseEspnSummaryPlayerBoxes(summary)
        : { playersByKey: new Map(), playersById: new Map() };

      let rec = {
        officialFinal: summary ? playersByKey.size > 0 : false,
        voidedGame: false,
        state: 'post',
        finalScoreLabel: scoreText,
        verifiedScore: verifiedFinalScore({ eventId, away, home, awayComp, homeComp, summary }),
        playersByKey,
        playersById,
      };
      if (rec.officialFinal) {
        if (LAST_GOOD_FINAL.size > 400) LAST_GOOD_FINAL.clear();
        LAST_GOOD_FINAL.set(eventId, rec);
      } else if (LAST_GOOD_FINAL.has(eventId)) {
        rec = LAST_GOOD_FINAL.get(eventId);
      } else incomplete = true;
      if (gameKey) finals.set(gameKey, rec);
      if (eventId) finals.set(eventId, rec);
    })
  );

  const completion = verifiedSlateCompletion(slateDate, events, finals, nowMs);
  const keep = incomplete ? INCOMPLETE_RETRY_MS : completion?.complete ? FINAL_BOX_TTL_MS : LIVE_SLATE_TTL_MS;
  FINAL_BOX_CACHE.set(ymdCompact, { at: nowMs - FINAL_BOX_TTL_MS + keep, finals, completion });
  return finals;
}

// One writer per process. A scheduled capture and a page refresh must not replace
// each other's snapshots or date index.
let saving = Promise.resolve();
export function syncPregameScorecardToKv(args = {}) {
  const job = saving.then(() => savePregame(args));
  saving = job.catch(() => null);
  return job;
}
// Separate ledger: do not mutate existing Queen/King counts or rows.
export function freezeQueenV2Lane(existing, rows, _signalEvaluation, evidence, nowMs, evaluate) {
  // Never take another signal's shortlist as the candidate pool.
  const current = evaluateQueenV2Candidates(rows, evidence, nowMs, evaluate);
  const saved = [...(existing?.entries || [])];
  // Older snapshots have a key without the line. Preserve those objects verbatim.
  const identity = r => [r.espnGameId, r.espnPlayerId, r.market, r.side, r.line].join('|');
  const seen = new Set(saved.map(identity));
  for (const r of current.entries) {
    const key = identity(r);
    if (!seen.has(key)) { saved.push(r); seen.add(key); }
  }
  return { status: current.status, entries: saved };
}
export function gradeQueenV2Lane(lane, finals) {
  if (!lane && !queenV2Enabled()) return null;
  const graded = gradeScorecardSnapshot({ entries: lane?.entries || [] }, finals);
  return { label: 'Queen V2', status: lane?.status || 'unknown', allResults: graded.allResults, summary: graded.summary };
}
async function savePregame({ kv, slate, statsData = null, nowMs = Date.now(), kingOnly = false, queenV2Only = false, queenV2Evidence = null } = {}) {
  if (!kv || !slate || !Array.isArray(slate.props)) return null;

  if (queenV2Only && (!queenV2Enabled() || slate.stale)) return null;
  const signalEvaluation = !queenV2Only && statsData
    ? evaluatePreTipSignalSets({ slate, statsData, nowMs })
    : null;

  // Group slate props by Eastern game date so multi-day slates freeze cleanly into their respective game dates
  const propsByDate = new Map();
  for (const prop of slate.props) {
    const tipMs = prop?.tipISO ? Date.parse(prop.tipISO) : NaN;
    const d = Number.isFinite(tipMs) ? formatEtSlateDate(tipMs) : formatEtSlateDate(nowMs);
    const list = propsByDate.get(d) || [];
    list.push(prop);
    propsByDate.set(d, list);
  }

  if (!propsByDate.size) return null;

  const rawIndex = await kv.get(SCORECARD_INDEX_KEY);
  const datesSet = new Set([...(Array.isArray(rawIndex?.dates) ? rawIndex.dates : []), ...listedDates(rawIndex)]);
  let latestDoc = null;

  for (const [slateDate, dateProps] of propsByDate.entries()) {
    const key = `${SCORECARD_KEY_PREFIX}${slateDate}`;
    const existing = await kv.get(key);
    const captureQueenV2 = () => {
      const captured = Number(nowMs);
      let batch = { rows: [], evidence: null };
      if (!slate.stale) {
        try {
          batch = queenV2Evidence instanceof Map ? { rows:dateProps, evidence:queenV2Evidence }
            : matchObservedQuotes(dateProps, statsData, captured);
        } catch { /* a missing source must not interrupt other captures */ }
      }
      return freezeQueenV2Lane(existing?.queenV2, batch.rows, null, batch.evidence, captured);
    };
    if (queenV2Only) {
      const queenV2 = captureQueenV2();
      if (queenV2.entries.length <= (existing?.queenV2?.entries?.length || 0)) continue;
      const merged = { ...(existing || { slateDate, entries:[], missingSnapshotGames:[] }), queenV2,
        updatedAt:new Date(nowMs).toISOString() };
      await kv.set(key,merged);
      datesSet.add(slateDate);
      latestDoc = merged;
      continue;
    }
    const nextDoc = freezePregameQualifyingProps({
      existingStore: existing || { slateDate, entries: [], missingSnapshotGames: [] },
      slate: { ...slate, props: dateProps },
      signalEvaluation,
      nowMs,
    });
    if (kingOnly) {
      if (!nextDoc.kingEntries?.length || nextDoc.kingEntries.length === existing?.kingEntries?.length) continue;
      // Do not change the independent Elite/Queen ledgers on a King timer tick.
      const { kingEntries, updatedAt } = nextDoc;
      const merged = { ...(existing || { slateDate, entries: [], missingSnapshotGames: [] }), kingEntries, updatedAt };
      await kv.set(key, merged);
      datesSet.add(slateDate);
      latestDoc = merged;
      continue;
    }
    // Keep completed snapshots intact. Only King points Overs and verified
    // Queen alternates belong in the upcoming results ledger.
    nextDoc.entries = nextDoc.entries.filter(r => !(Date.parse(r.tipISO) > nowMs) ||
      (r.side === 'over' && r.signalsEvaluated === true &&
        ((r.market === 'pts' && r.signals?.includes('King')) ||
         (r.signals?.includes('Queen') && r.queenAltLine?.line > 0 && r.queenAltLine.line < r.line))));
    if (queenV2Enabled()) nextDoc.queenV2 = captureQueenV2();
    else if (existing?.queenV2) nextDoc.queenV2 = existing.queenV2;
    if (nextDoc.entries.length > 0 || nextDoc.kingEntries?.length || nextDoc.queenV2?.entries?.length || existing) {
      await kv.set(key, nextDoc);
      datesSet.add(slateDate);
      latestDoc = nextDoc;
    }
  }

  if ((kingOnly || queenV2Only) && !latestDoc) return null;
  const all = [...datesSet].sort();
  const archived = [...new Set([...(Array.isArray(rawIndex?.archived) ? rawIndex.archived : []), ...all])].filter(d => d < SCORECARD_FRESH_START).sort();
  const sortedDates = all.filter(d => d >= SCORECARD_FRESH_START);
  await kv.set(SCORECARD_INDEX_KEY, { dates: sortedDates, archived, updatedAt: new Date(nowMs).toISOString() });
  return latestDoc;
}

// Adds verified final score and quarter minutes to rows that were already graded. Grades, final stats,
// lines, scores and summaries are left exactly as graded; unverified facts are simply absent.
export function attachScorecardContext(graded, finals, quarters = null) {
  const addTo = row => {
    if (!['hit', 'miss', 'push'].includes(row?.grade)) return row;
    const eventId = row.espnGameId ? String(row.espnGameId) : '';
    const game = String(row.gameKey || '').toUpperCase();
    const score = (eventId ? finals.get(eventId) : finals.get(game))?.verifiedScore || null;
    const out = { ...row };
    if (score && score.gameKey === game && (!eventId || score.eventId === eventId)) out.verifiedScore = score;
    const quarter = eventId && row.espnPlayerId ? quarters?.get?.(eventId)?.get?.(String(row.espnPlayerId)) : null;
    if (quarter) out.quarterRecord = quarter;
    return out;
  };
  const signalsBreakdown = Object.fromEntries(Object.entries(graded.signalsBreakdown || {}).map(([k, b]) => [k, { ...b, hits: b.hits.map(addTo), allResults: b.allResults.map(addTo) }]));
  return { ...graded, hits: graded.hits.map(addTo), allResults: graded.allResults.map(addTo), signalsBreakdown };
}

export async function getGradedScorecardFromKv({
  kv,
  requestedDate = '',
  slate = null,
  statsData = null,
  fetchImpl = globalThis.fetch,
  nowMs = Date.now(),
  quarterMinutes = null,
  cachedOnly = false,
} = {}) {
  if (!cachedOnly && slate && Array.isArray(slate.props) && slate.props.length) {
    await syncPregameScorecardToKv({ kv, slate, statsData, nowMs }).catch(() => null);
  }

  const rawIndex = await kv.get(SCORECARD_INDEX_KEY);
  const availableDates = listedDates(rawIndex).reverse();
  const archivedDates = [...new Set([rawIndex?.dates, rawIndex?.archived].flatMap(list => (Array.isArray(list) ? list : [])))].filter(d => d < SCORECARD_FRESH_START).sort().reverse();
  const todayEt = formatEtSlateDate(nowMs);
  if (!availableDates.includes(todayEt)) availableDates.unshift(todayEt);

  const targetDate =
    requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)
      ? requestedDate
      : availableDates[0] || todayEt;

  const storeDoc = (await kv.get(`${SCORECARD_KEY_PREFIX}${targetDate}`)) || {
    slateDate: targetDate,
    updatedAt: null,
    entries: [],
    missingSnapshotGames: [],
  };

  const snapshots = [...storeDoc.entries, ...(storeDoc.kingEntries || []), ...(storeDoc.queenV2?.entries || [])];
  const finals = cachedOnly ? (FINAL_BOX_CACHE.get(targetDate.replace(/-/g, ''))?.finals || new Map()) : snapshots.length
    ? await resolveOfficialFinalsForDate(targetDate, { fetchImpl, nowMs })
    : new Map();

  // Also detect finished games on requested date that had no pre-tip snapshot (never backfilled!)
  if (!cachedOnly && !snapshots.length) {
    const checkFinals = await resolveOfficialFinalsForDate(targetDate, { fetchImpl, nowMs });
    const missing = new Set(storeDoc.missingSnapshotGames || []);
    for (const [k, v] of checkFinals.entries()) {
      if (k.includes('-') && v.state && v.state !== 'pre') missing.add(k);
    }
    storeDoc.missingSnapshotGames = [...missing];
  }

  // Quarter minutes are context for a stamp only: they are joined after the finals and never reach grading.
  const eventIds = [...new Set(snapshots.map(e => String(e?.espnGameId || '')).filter(id => finals.get(id)?.officialFinal === true))];
  const quarters = typeof quarterMinutes === 'function' && eventIds.length
    ? await Promise.resolve().then(() => quarterMinutes(eventIds)).catch(() => null)
    : null;
  const { doc, leftOut } = splitByMinutesRule(storeDoc);
  const graded = attachScorecardContext(gradeScorecardSnapshot(doc, finals), finals, quarters);
  // Independent King picks become public only after their official final is graded.
  const independent = new Set((doc.kingEntries || []).map(r => r.snapshotKey).filter(Boolean));
  for (const row of graded.signalsBreakdown.King.allResults) {
    if (independent.has(row.snapshotKey) && ['hit', 'miss'].includes(row.grade)) row.publicSettledEligible = true;
  }
  // Counts only: the page says how many picks came out after the games, never which rule took them out.
  const original = leftOut ? gradeScorecardSnapshot(storeDoc, finals).summary : null;
  const removedAfter = leftOut ? { count: leftOut.entries.length, hits: original.hits, decided: original.decided } : null;
  const queenV2 = gradeQueenV2Lane(storeDoc.queenV2, finals);
  if (queenV2) queenV2.allResults = queenV2.allResults.map(r => ({ ...r, date: targetDate }));
  const result = {
    ok: true,
    ...(queenV2 ? { queenV2 } : {}),
    slateDate: targetDate,
    availableDates: [...new Set(availableDates)],
    archivedDates,
    ...(removedAfter ? { removedAfter } : {}),
    ...graded,
  };
  // Server-only evidence; existing authenticated JSON contract is unchanged.
  Object.defineProperty(result,"slateCompletion",{value:FINAL_BOX_CACHE.get(targetDate.replace(/-/g,""))?.completion||null,enumerable:false});
  return result;
}

// Members' "All dates": the newest finished results from every saved day, read the same way as each day on its own.
export async function getAllDatesFromKv({ kv, fetchImpl = globalThis.fetch, nowMs = Date.now(), quarterMinutes = null } = {}) {
  const today = formatEtSlateDate(nowMs), dates = listedDates(await kv.get(SCORECARD_INDEX_KEY)).filter(d => d <= today).sort().reverse();
  const { readLatestResults } = await import('./all-dates.mjs');
  return readLatestResults(dates, requestedDate => getGradedScorecardFromKv({ kv, requestedDate, fetchImpl, nowMs, quarterMinutes }));
}

// The boxes on Top Prop Results: every slate since the fresh start (owner, 27 Dec 2026: all time, not 7 days), counted from the same frozen, officially graded rows.
const WEEK_DAY_CACHE = new Map(); // finished day -> its counts; an unfinished day is always recounted
const tally = rows => {
  const hits = rows.filter(r => r.grade === 'hit').length, misses = rows.filter(r => r.grade === 'miss').length;
  return { hits, misses };
};
const zero = Object.freeze({ hits: 0, misses: 0 });
const add = (a, b) => ({ hits: a.hits + b.hits, misses: a.misses + b.misses });
export async function getWeekResults({ kv, replayAdditions, includeQueenV2 = false, fetchImpl = globalThis.fetch, nowMs = Date.now() } = {}) {
  const today = formatEtSlateDate(nowMs);
  const index = await kv.get(SCORECARD_INDEX_KEY);
  const dates = listedDates(index).filter(d => d <= today).sort();

  const count = async date => {
    const doc = await kv.get(`${SCORECARD_KEY_PREFIX}${date}`);
    const v2Count = includeQueenV2 ? doc?.queenV2?.entries?.length || 0 : 0;
    const key = `${date}|${doc?.updatedAt || ''}|${doc?.entries?.length || 0}|${v2Count}`;
    if (WEEK_DAY_CACHE.has(key)) return WEEK_DAY_CACHE.get(key);
    const finals = doc?.entries?.length || doc?.kingEntries?.length || v2Count ? await resolveOfficialFinalsForDate(date, { fetchImpl, nowMs }) : new Map();
    const split = splitByMinutesRule(doc), graded = gradeScorecardSnapshot(split.doc, finals);
    const rows = graded.allResults, scored = rows.filter(r => typeof r.originalScore === 'number');

    const queen = graded.signalsBreakdown.Queen;
    const out = {
      queenV2Rows: v2Count ? gradeQueenV2Lane(doc.queenV2, finals).allResults.map(r => ({...r, date})) : [],
      queenRows: queen.allResults.map(r => ({
        date, espnGameId:r.espnGameId, snapshotKey:r.snapshotKey, player:r.player, game:r.game, team:r.team,
        market:r.market, marketLabel:r.marketLabel, side:r.side, line:r.line, openingLine:r.openingLine,
        finalStat:r.finalStat, grade:r.grade, isQueenAltLine:true, signals:['Queen']
      })),
      kingRows: graded.signalsBreakdown.King.allResults.map(r => ({
        date, espnGameId: r.espnGameId, espnPlayerId: r.espnPlayerId, snapshotKey: r.snapshotKey,
        player: r.player, game: r.game, team: r.team, market: 'pts', marketLabel: 'Points',
        side: r.side, line: r.line, grade: r.grade, finalStat: r.finalStat, signals: ['King'], kingRule: r.kingRule,
      })),
      leftOut: split.leftOut ? tally(gradeScorecardSnapshot(split.leftOut, finals).allResults) : zero,
      all: tally(rows), over70: tally(scored.filter(r => r.originalScore >= 70)), under70: tally(scored.filter(r => r.originalScore < 70)),
      // The same Queen props on both of their lines, so the two rates compare like with like.
      alt: tally(queen.allResults), regular: { hits: queen.regularSummary?.hits || 0, misses: queen.regularSummary?.misses || 0 },
      signals: Object.fromEntries(Object.entries(graded.signalsBreakdown).map(([k, b]) => [k, tally(b.allResults)])),
    };
    if (date < today && rows.length && !graded.summary.pending && !graded.signalsBreakdown.King.summary.pending &&
        !out.queenV2Rows.some(r=>r.grade === 'pending')) {
      if (WEEK_DAY_CACHE.size > 400) WEEK_DAY_CACHE.clear(); // more than a season
      WEEK_DAY_CACHE.set(key, out);
    }
    return out;
  };
  // A few days at a time, so a fresh server never asks for a whole season of box scores at once.
  const days = [];
  for (let i = 0; i < dates.length; i += 6) days.push(...await Promise.all(dates.slice(i, i + 6).map(count)));
  const total = pick => days.reduce((sum, d) => add(sum, pick(d) || zero), zero);
  const signals = Object.fromEntries(['King', 'Queen', 'Rebound', 'Steal', 'Block'].map(k => [k, total(d => d.signals[k])]));
  const queenHistory = days.flatMap(d => d.queenRows).filter(r => ['pending','hit','miss'].includes(r.grade))
    .sort((a,b) => b.date.localeCompare(a.date));
  const savedKings = days.flatMap(d => d.kingRows);
  const additions = replayAdditions?.(savedKings, today) || [];
  const kingHistory = [...savedKings, ...additions].filter(r => ['pending','hit','miss'].includes(r.grade))
    .sort((a,b) => b.date.localeCompare(a.date));
  const pendingToday = [...kingHistory, ...queenHistory].filter(r =>
    r.date === today && r.grade === 'pending' && r.side === 'over').length;
  if (additions.length && process.env.CK_WEEKLY_DRAFT !== "1") signals.King = add(signals.King, tally(additions));
  const privateRows = includeQueenV2 ? days.flatMap(d=>d.queenV2Rows) : [];
  return { ...(privateRows.length ? { queenV2History:privateRows } : {}),
    ...(replayAdditions ? {kingHistory, queenHistory} : {}), ...(process.env.CK_WEEKLY_DRAFT === "1" ? {liveOnly:true} : additions.length ? { kingReplay: true } : {}), ok: true, from: dates[0] || today, to: today, leftOut: total(d => d.leftOut), all: total(d => d.all), over70: total(d => d.over70), under70: total(d => d.under70), alt: total(d => d.alt), regular: total(d => d.regular), signals, pendingToday };
}
