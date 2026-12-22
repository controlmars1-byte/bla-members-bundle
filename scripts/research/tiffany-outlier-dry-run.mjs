// Disabled proof, not imported by the site or server. These are Court Kingz fixture
// fields, NOT an Outlier API schema. Never send raw alerts or third-party prices to the UI.
import { queenPicks } from '../../site/court-kings/queen-signal.mjs';

export const TIFFANY_PRESENTATION = Object.freeze({
  key: 'tiffany-ai-pick', label: 'Tiffany AI’s Pick', edge: 'pearl-white-translucent',
});

const marketSet = new Set(['pts', 'reb', 'ast', 'pa', 'pr', 'ra', 'pra']);
const exactKey = (eventId, playerId, market, side, line) =>
  JSON.stringify([eventId, playerId, market, side, line]);

export function dryRunTiffany({ alerts = [], candidates = [], verifiedFilterIds = new Set(),
  verifyAlert, stats, includePace = true, slateStale = false, nowMs } = {}) {
  // Only caller-verified source records can attest to filter identity, regular lines,
  // availability and independent ID matching. No production verifier exists.
  if (!Number.isFinite(nowMs) || typeof verifyAlert !== 'function'
    || !(verifiedFilterIds instanceof Set) || !Array.isArray(alerts) || !Array.isArray(candidates)) return [];

  const matching = new Map();
  for (const candidate of candidates) {
    const r = candidate?.row;
    const p = candidate?.posted;
    const playerId = r?.nbaStats?.nbaPlayerId;
    const tip = Date.parse(r?.tipISO);
    if (candidate?.available !== true || candidate.fullLineVerified !== true || r?.gameState !== 'pre' ||
        r?.questionable === true || ['Q','D','O'].includes(r?.availability) ||
        !Number.isFinite(tip) || tip <= nowMs || !r?.id || p?.id !== r.id ||
        typeof candidate.eventId !== 'string' || !candidate.eventId.trim() ||
        !Number.isSafeInteger(playerId) || playerId <= 0 || !marketSet.has(r.market) ||
        r.side !== 'over' || !Number.isFinite(r.line) || r.line <= 0) continue;
    const key = exactKey(candidate.eventId, playerId, r.market, r.side, r.line);
    // Do not choose among conflicting first-party rows for the same exact market.
    matching.set(key, matching.has(key) ? null : candidate);
  }

  const passed = new Map();
  for (const alert of alerts) {
    if (!verifiedFilterIds.has(alert?.filterId) || alert?.kind !== 'regular-full-line' ||
        alert?.available !== true || alert?.gameStatus !== 'pre' ||
        !Number.isFinite(alert.observedAt) || alert.observedAt > nowMs) continue;
    let attested = false;
    try { attested = verifyAlert(alert) === true; } catch {}
    if (!attested) continue;
    const key = exactKey(alert.eventId, alert.playerId, alert.market, alert.side, alert.line);
    const candidate = matching.get(key);
    if (!candidate || alert.observedAt >= Date.parse(candidate.row.tipISO) ||
        !queenPicks([candidate.row], { postedRows: [candidate.posted], stats, includePace, slateStale, nowMs }).length)
      continue;
    if (!passed.has(key)) passed.set(key, Object.freeze({
      matchKey: key, propId: candidate.row.id, badge: TIFFANY_PRESENTATION,
    }));
  }

  return [...passed.values()].sort((a,b) => a.matchKey < b.matchKey ? -1 : a.matchKey > b.matchKey ? 1 : 0);
}
