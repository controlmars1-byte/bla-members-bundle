// Server-only bridge. The approved evaluator is supplied as a deployment secret;
// its source and input evidence never travel to clients or this repository.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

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
export function evaluateQueenV2Candidates(rows, evidence, nowMs, evaluate = evaluator) {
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
