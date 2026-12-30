// Shared by the slip and the server. Resolve identity before comparing markets.
import { normalizeCkMarket } from './scoring.mjs';

const normalized = value => String(value || '').normalize('NFKD').replace(/\p{Mark}/gu, '')
  .toLowerCase().replace(/[^a-z0-9]/g, '');
const statMask = Object.freeze({ pts:1, reb:2, ast:4, pr:3, pa:5, ra:6, pra:7, fg3m:8 });
const market = p => normalizeCkMarket(p.market || p.marketLabel) || normalizeCkMarket(p.bltMarket);
function sameGame(a, b) {
  if (a.gameId && b.gameId) return String(a.gameId) === String(b.gameId);
  if (a.espnGameId && b.espnGameId) return String(a.espnGameId) === String(b.espnGameId);
  const aTip = Date.parse(a.tipISO || a.tipUTC), bTip = Date.parse(b.tipISO || b.tipUTC);
  if (Number.isFinite(aTip) && Number.isFinite(bTip) && aTip !== bTip) return false;
  const aGame = normalized(a.gameKey || a.game), bGame = normalized(b.gameKey || b.game);
  return !aGame || !bGame || aGame === bGame || (!!a.game && !!b.game && normalized(a.game) === normalized(b.game));
}

export function pairIssue(a, b) {
  if (!a || !b || !sameGame(a, b)) return '';
  const aid = a.espnId || a.espnPlayerId, bid = b.espnId || b.espnPlayerId;
  const samePlayer = aid && bid ? String(aid) === String(bid) :
    !!normalized(a.player) && normalized(a.player) === normalized(b.player);
  if (!samePlayer) return '';
  const left = statMask[market(a)], right = statMask[market(b)];
  if (!left || !right) return 'Choose another player for this market.';
  // Made threes can accompany any approved points/rebounds/assists market.
  if (left & right) return 'These props repeat a stat for the same player. Choose another market or player.';
  return '';
}

// Bind a Medium selection to its actual quote. A different book, line or price
// on the next slate requires a fresh click, even if the old line still exists.
export function mediumId(base, quote) {
  return base + '::alt-' + quote.line + ':m:' +
    [quote.bookmaker, quote.decimalOdds, quote.quoteId || ''].map(encodeURIComponent).join(':');
}
export function availableOffer(q) {
  return !!q && !q.stale && !q.oddsStale && !q.unauthorized && q.active !== false &&
    q.available !== false && !q.withdrawn && !q.suspended && !q.closed && !q.deleted_at &&
    !/^(inactive|closed|withdrawn|suspended|removed|locked|disabled|expired|cancelled|unavailable|off)$/i.test(String(q.status || '').trim());
}

export function mediumFor(row) {
  const q = row?.queenAltMedium, low = row?.queenAltLine;
  if (row?.side !== 'over' || !availableOffer(row) || !availableOffer(low) || !availableOffer(q) ||
      q.side !== 'over' || !Number.isFinite(q.line) || !(low.line > 0 && low.line < q.line && q.line < row.line) ||
      !Number.isFinite(q.decimalOdds) || q.decimalOdds <= 1 || !q.bookmaker ||
      (q.market && market(q) !== market(row)) || (q.lowLine != null && q.lowLine !== low.line) ||
      (q.regularLine != null && q.regularLine !== row.line)) return null;
  return q;
}

export function asAltSelection(row, mode) {
  const mid = mode === 'medium';
  const q = mid ? mediumFor(row) : row.queenAltLine;
  if (!q) return null;
  return {
    ...row,
    id: mid ? mediumId(row.id,q) : row.id + '::alt-' + q.line,
    line:q.line, decimalOdds:q.decimalOdds, americanOdds:q.americanOdds,
    bookmaker:q.bookmaker || q.vendor || row.bookmaker, vendor:q.vendor || q.bookmaker || row.bookmaker,
    source:q.source || row.source, quoteId:q.quoteId || null, quotedAt:q.quotedAt || null,
    reductionPct:q.reductionPct, l10:q.l10, altTier:mid ? 'medium' : 'low',
    isQueenAltLine:true, selectionKind:'alt',
  };
}
