import { availableOffer } from './prop-choices.mjs';
import { normalizeCkMarket } from './scoring.mjs';
import { computeExactLineLastTen, eligibleAltPrice, genuineQueenAlt } from './queen-signal.mjs';

// Compare within the provider-matched game/player/market pool. Provider IDs
// have separate namespaces, so only compare external IDs within a provider.
export function chooseMedium(row, candidates, { nowMs = Date.now(), maxAgeMs = 30 * 60 * 1000 } = {}) {
  if (!genuineQueenAlt(row) || !availableOffer(row) || !availableOffer(row.queenAltLine) ||
      !Array.isArray(candidates) || !row.gameKey || !row.playerKey || !normalizeCkMarket(row.market) ||
      !Number.isFinite(Date.parse(row.tipISO)) || Date.parse(row.tipISO) <= nowMs) return null;
  const lowLine = row.queenAltLine.line, regularLine = row.line;
  const midpoint = (lowLine + regularLine) / 2;
  const best = [];
  for (const q of candidates) {
    if (!availableOffer(q) || q.side !== 'over' ||
        q.gameKey !== row.gameKey || q.playerKey !== row.playerKey ||
        normalizeCkMarket(q.market) !== normalizeCkMarket(row.market) ||
        !(Number.isFinite(q.line) && lowLine < q.line && q.line < regularLine) ||
        !eligibleAltPrice(q.decimalOdds)) continue;
    const book = String(q.bookmaker || q.vendor || '').trim();
    if (!book || /^(?:sportsbook|unknown|other|n\/a)$/i.test(book) || !q.source || !q.quoteId) continue;
    if (q.tipISO && (!Number.isFinite(Date.parse(q.tipISO)) ||
        Math.abs(Date.parse(q.tipISO) - Date.parse(row.tipISO)) > 6 * 3600000)) continue;
    if (q.espnGameId && row.espnGameId && String(q.espnGameId) !== String(row.espnGameId)) continue;
    if (q.espnPlayerId && row.espnPlayerId && String(q.espnPlayerId) !== String(row.espnPlayerId)) continue;
    // No price synthesis. A live observation may confirm an unchanged, older quote.
    const seen = Date.parse(q.observedAt || q.quotedAt);
    if (!Number.isFinite(seen) || seen > nowMs || nowMs - seen > maxAgeMs) continue;
    best.push({ ...q, bookmaker:book, vendor:book });
  }
  // Equal distance goes to the lower line. On the same line, prefer the
  // better real price, then deterministic book and quote order.
  best.sort((a,b) => Math.abs(a.line-midpoint) - Math.abs(b.line-midpoint) ||
    a.line - b.line || b.decimalOdds - a.decimalOdds ||
    a.bookmaker.localeCompare(b.bookmaker) || String(a.quoteId).localeCompare(String(b.quoteId)));
  if (!best.length) return null;
  const q=best[0];
  return { ...q, lowLine, regularLine, reductionPct:Math.round(1000*(regularLine-q.line)/regularLine)/10,
    l10:computeExactLineLastTen(row.logs,q.line,'over') };
}
