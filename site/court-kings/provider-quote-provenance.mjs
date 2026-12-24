// Read-only feed provenance, not authorization to debit virtual Coins.
// BALLDONTLIE /v2/odds/player_props uses provider-specific IDs. They must
// never be substituted for the official NBA settlement identifiers.
const MAX_AGE_MS = 30 * 60 * 1000;
const positiveInt = value => Number.isSafeInteger(value) && value > 0;
export function bdlQuoteProvenance(item, requestedGameId, {line, side, market, decimalOdds, nowMs}) {
  if (!positiveInt(item?.id) || !positiveInt(item?.game_id) || item.game_id !== requestedGameId ||
      !positiveInt(item?.player_id) || typeof item.vendor !== 'string' || !item.vendor.trim() ||
      typeof item.updated_at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(item.updated_at) || !Number.isFinite(nowMs)) return null;
  const quoted = Date.parse(item.updated_at);
  if (!Number.isFinite(quoted) || quoted > nowMs || nowMs - quoted >= MAX_AGE_MS ||
      !Number.isFinite(line) || line <= 0 || !Number.isFinite(decimalOdds) || decimalOdds <= 1 ||
      !market || !['over','under'].includes(side)) return null;
  const kind = item.market?.type;
  if (kind !== 'over_under' && !(kind === 'milestone' && side === 'over')) return null;
  return {source:'BALLDONTLIE', quoteId:String(item.id), quotedAt:item.updated_at,
    providerEventId:String(item.game_id), providerPlayerId:String(item.player_id),
    vendor:item.vendor, market, side, line, decimalOdds, expiresAt:quoted+MAX_AGE_MS};
}
export function readOnlyQuoteFields(quote, nowMs) {
  const active = quote && Number.isFinite(nowMs) && Number.isFinite(quote.expiresAt) &&
    Date.parse(quote.quotedAt) <= nowMs && nowMs < quote.expiresAt ? quote : null;
  return { quoteId: active?.quoteId ?? null, quotedAt: active?.quotedAt ?? null, providerQuote: active };
}
