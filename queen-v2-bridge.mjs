// Server-only bridge. The approved evaluator is supplied as a deployment secret;
// its source and input evidence never travel to clients or this repository.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

import { createPlayerMatcher, computePerGameLeaders, regularSeason } from './site/court-kings/player-stats.mjs';
import { observedLeagueLogs } from './site/court-kings/nba-stats-server.mjs';
import { observedGameOffers } from './site/court-kings/pipeline.mjs';

// An old response copied from JSON cannot be upgraded into fresh evidence.
export function matchObservedQuotes(rows, stats, nowMs) {
  const observed = observedLeagueLogs(stats);
  const empty = {rows:[], evidence:null};
  if (!observed || !Number.isFinite(nowMs) || stats.status !== 'fresh' || !stats.logsVerified ||
      stats.season !== regularSeason(new Date(nowMs)) || !Number.isFinite(stats.updated) ||
      Date.parse(observed.observedAt) < stats.updated || Date.parse(observed.observedAt) > nowMs) return empty;
  const match = createPlayerMatcher(stats.players);
  const ranks = new Map(computePerGameLeaders(stats.players, 'PTS').map(p=>[p.id, p.rank]));
  const evidence = new Map(), candidates = [], conflicts = new Set();
  for (const row of rows) {
    if (row?.side !== 'over' || row.market !== 'pts' || row.stale || row.oddsStale) continue;
    const offers = observedGameOffers(row);
    if (!offers.length) continue;
    const player = match(row);
    const logs = observed.histories.get(player?.id);
    for (const offer of offers) {
      const cut = Date.parse(offer.observedAt);
      if (!Number.isFinite(cut) || cut > nowMs || nowMs - cut > 30*60000 ||
          cut < Date.parse(observed.observedAt) || cut >= Date.parse(row.tipISO)) continue;
      const q = {...offer, quotedAt:offer.observedAt};
      candidates.push({...row, queenAltLine:q});
      if (!logs?.length || !player) continue;
      const entry = {playerId:String(row.espnPlayerId),gameId:String(row.espnGameId),market:row.market,
        side:row.side,line:q.line,decimalOdds:q.decimalOdds,capturedAt:q.quotedAt,
        ppgRank:ranks.get(player.id),ppgRankAsOf:observed.observedAt,
        ppgRankBasis:'league_season_points_per_game',logs};
      const prior = evidence.get(q.quoteId);
      if (prior && (prior.gameId !== entry.gameId || prior.playerId !== entry.playerId ||
          prior.line !== entry.line || prior.decimalOdds !== entry.decimalOdds ||
          prior.capturedAt !== entry.capturedAt)) conflicts.add(q.quoteId);
      else evidence.set(q.quoteId,entry);
    }
  }
  for (const id of conflicts) evidence.delete(id);
  return candidates.length ? { rows:candidates, evidence } : empty;
}

const modulePath = '/etc/secrets/ck-queen-v2-private.mjs';
const moduleSha256 = '5270825af30a185763554c3c5f5d5ee155f1eff5146198f3d894cc15601e32f1';
const enabled = process.env.CK_QUEEN_V2_ENABLED === '1';
let evaluator = null;
if (enabled) {
  try {
    const bytes = await readFile(modulePath);
    if (createHash('sha256').update(bytes).digest('hex') === moduleSha256) {
      const mod = await import(pathToFileURL(modulePath).href);
      if (mod.STAMP === 'Queen V2' && typeof mod.evaluateQueenResearch === 'function') evaluator = mod.evaluateQueenResearch;
    }
  } catch { /* Missing, invalid or inaccessible secret: fail closed. */ }
}

// Only accept a server-internal evidence Map keyed by the genuine quote ID.
// The adapter supplying it is responsible for verified official source joins.
// In particular, current season stats, un-timestamped logs or injury strings
// must not be converted into historical evidence.
export function evaluateQueenV2Candidates(rows, evidence, nowMs, evaluate = evaluator, onAccepted = null) {
  if (nowMs instanceof Date) nowMs = nowMs.getTime();
  if (!Number.isFinite(nowMs) || typeof evaluate !== 'function' || !(evidence instanceof Map)) return { status: 'unknown', entries: [] };
  const entries = [], seen = new Set();
  let unknown = false;
  for (const row of rows || []) {
    const q = row?.queenAltLine;
    // Only validate the quote here. Eligibility belongs to the independent evaluator.
    if (row?.side !== 'over' || row.market !== 'pts' || row.oddsStale || row.stale ||
        !Number.isFinite(row.line) || !Number.isFinite(q?.line) || q.line <= 0 || q.line >= row.line ||
        !Number.isFinite(q.decimalOdds) || q.decimalOdds <= 1 || q.decimalOdds > 1000 ||
        q.unauthorized || q.stale || q.oddsStale || (q.side && q.side !== 'over') ||
        (q.market && q.market !== row.market)) continue;
    const tip = Date.parse(row.tipISO), cut = Date.parse(q.quotedAt);
    if (!(tip > nowMs) || (row.gameState && row.gameState !== 'pre')) continue;
    if (!q.quoteId || !Number.isFinite(cut) || cut >= tip || cut > nowMs || !row.espnPlayerId || !row.espnGameId) { unknown = true; continue; }
    const e = evidence.get(q.quoteId);
    if (!e || (e.line != null && e.line !== q.line) || (e.side != null && e.side !== row.side) ||
        (e.decimalOdds != null && e.decimalOdds !== q.decimalOdds) ||
        String(e.playerId) !== String(row.espnPlayerId) || String(e.gameId) !== String(row.espnGameId) || e.market !== row.market || e.capturedAt !== q.quotedAt) { unknown = true; continue; }
    let result;
    try {
      result = evaluate({ ...e, source: 'verified_queen_alt', side: 'over', line: q.line, decimalOdds: q.decimalOdds,
        capturedAt: q.quotedAt, tipAt: row.tipISO, playerId: String(row.espnPlayerId), gameId: String(row.espnGameId), market: row.market });
    } catch { unknown = true; continue; }
    if (result?.status === 'unknown') { unknown = true; continue; }
    if (result?.status !== 'qualifies' || result.stamp !== 'Queen V2') continue;
    const key = [row.espnGameId, row.espnPlayerId, row.market, 'over', q.line].join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    if (onAccepted) onAccepted(row,q);
    // Explicit allowlist: do not persist or expose private rule inputs/results.
    entries.push({ snapshotKey: 'queen-v2:' + key, frozenAt: new Date(nowMs).toISOString(),
      tipISO: row.tipISO, espnGameId: String(row.espnGameId), espnPlayerId: String(row.espnPlayerId),
      gameKey: row.gameKey || row.game, game: row.game || row.gameKey, player: row.player,
      team: row.team, opp: row.opp, market: row.market, marketLabel: row.marketLabel || 'Points',
      side: 'over', line: q.line, decimalOdds: q.decimalOdds, bookmaker: q.bookmaker || null,
      capturedAt: q.quotedAt, isQueenAltLine: true, stamp: 'Queen V2', publicSettledEligible: false });
  }
  return { status: unknown ? 'unknown' : 'evaluated', entries };
}
export function queenV2Enabled() { return enabled; }

// Member response only. Hand the display the exact posted offer, never
// the observations, evaluator, or another lane's qualified candidates.
export function queenV2ForMember(slate, stats, nowMs, evaluate = evaluator) {
  if (!Array.isArray(slate?.props) || slate.stale || !Number.isFinite(nowMs) ||
      typeof evaluate !== 'function') return slate;
  try {
    const batch = matchObservedQuotes(slate.props, stats, nowMs);
    const offers = new Map();
    evaluateQueenV2Candidates(batch.rows, batch.evidence, nowMs, evaluate, (row, q) => {
      if (!row.id || row.isQueenAltLine || row.isAltLine || row.selectionKind === 'alt') return;
      const captured = Date.parse(q.quotedAt);
      const validUntil = Math.min(Date.parse(row.tipISO), captured + 30 * 60000);
      if (!(validUntil > nowMs)) return;
      if (!offers.has(row.id)) offers.set(row.id,[]);
      offers.get(row.id).push({
        stamp:'Queen V2', game:String(row.espnGameId), player:String(row.espnPlayerId),
        market:row.market, side:row.side, regularLine:row.line, validUntil,
        tipISO:row.tipISO, line:q.line, decimalOdds:q.decimalOdds,
        quoteId:String(q.quoteId), quotedAt:q.quotedAt,
      });
    });
    if (!offers.size) return slate;
    return {...slate, props:slate.props.map(row => offers.has(row.id)
      ? {...row, queenAltV2Outputs:offers.get(row.id)} : row)};
  } catch {
    // An unavailable optional lane cannot remove or delay ordinary picks.
    return slate;
  }
}
