// COURT KINGZ — Server-Side Pregame Snapshot Persistence & Official Final Box-Score Resolver
// Freezes qualifying props strictly before tip-off into existing approved kv storage.
// Grades frozen snapshots against official final NBA box scores without recalculating scores or backfilling missing snapshots.

import { normalizeTeamTri } from './pipeline.mjs';
import {
  formatEtSlateDate,
  freezePregameQualifyingProps,
  gradeScorecardSnapshot,
} from './top-group.mjs';
import { evaluatePreTipSignalSets } from './scorecard-signals.mjs';

const SCORECARD_KEY_PREFIX = 'court-kings/scorecard/v1/';
const SCORECARD_INDEX_KEY = 'court-kings/scorecard/v1/index';
const FINAL_BOX_CACHE = new Map();
const FINAL_BOX_TTL_MS = 3 * 60 * 1000;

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

      const summary = eventId
        ? await fetchJsonWithTimeout(
            `https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${encodeURIComponent(eventId)}`,
            fetchImpl
          )
        : null;
      const { playersByKey, playersById } = summary
        ? parseEspnSummaryPlayerBoxes(summary)
        : { playersByKey: new Map(), playersById: new Map() };

      const rec = {
        officialFinal: summary ? playersByKey.size > 0 : false,
        voidedGame: false,
        state: 'post',
        finalScoreLabel: scoreText,
        playersByKey,
        playersById,
      };
      if (gameKey) finals.set(gameKey, rec);
      if (eventId) finals.set(eventId, rec);
    })
  );

  FINAL_BOX_CACHE.set(ymdCompact, { at: nowMs, finals });
  return finals;
}

export async function syncPregameScorecardToKv({ kv, slate, statsData = null, nowMs = Date.now() } = {}) {
  if (!kv || !slate || !Array.isArray(slate.props)) return null;

  const signalEvaluation = statsData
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
  const datesSet = new Set(Array.isArray(rawIndex?.dates) ? rawIndex.dates : []);
  let latestDoc = null;

  for (const [slateDate, dateProps] of propsByDate.entries()) {
    const key = `${SCORECARD_KEY_PREFIX}${slateDate}`;
    const existing = await kv.get(key);
    const nextDoc = freezePregameQualifyingProps({
      existingStore: existing || { slateDate, entries: [], missingSnapshotGames: [] },
      slate: { ...slate, props: dateProps },
      signalEvaluation,
      nowMs,
    });
    if (nextDoc.entries.length > 0 || existing) {
      await kv.set(key, nextDoc);
      datesSet.add(slateDate);
      latestDoc = nextDoc;
    }
  }

  const sortedDates = [...datesSet].sort().slice(-21);
  await kv.set(SCORECARD_INDEX_KEY, { dates: sortedDates, updatedAt: new Date(nowMs).toISOString() });
  return latestDoc;
}

export async function getGradedScorecardFromKv({
  kv,
  requestedDate = '',
  slate = null,
  statsData = null,
  fetchImpl = globalThis.fetch,
  nowMs = Date.now(),
} = {}) {
  if (slate && Array.isArray(slate.props) && slate.props.length) {
    await syncPregameScorecardToKv({ kv, slate, statsData, nowMs }).catch(() => null);
  }

  const rawIndex = await kv.get(SCORECARD_INDEX_KEY);
  const availableDates = Array.isArray(rawIndex?.dates) ? [...rawIndex.dates].sort().reverse() : [];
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

  const finals = storeDoc.entries.length
    ? await resolveOfficialFinalsForDate(targetDate, { fetchImpl, nowMs })
    : new Map();

  // Also detect finished games on requested date that had no pre-tip snapshot (never backfilled!)
  if (!storeDoc.entries.length) {
    const checkFinals = await resolveOfficialFinalsForDate(targetDate, { fetchImpl, nowMs });
    const missing = new Set(storeDoc.missingSnapshotGames || []);
    for (const [k, v] of checkFinals.entries()) {
      if (k.includes('-') && v.state && v.state !== 'pre') missing.add(k);
    }
    storeDoc.missingSnapshotGames = [...missing];
  }

  const graded = gradeScorecardSnapshot(storeDoc, finals);
  return {
    ok: true,
    slateDate: targetDate,
    availableDates: [...new Set(availableDates)],
    ...graded,
  };
}
