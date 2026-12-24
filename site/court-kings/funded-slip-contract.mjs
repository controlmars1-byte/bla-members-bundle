// Testable boundary only. Server must authenticate, reprice, check membership/locks,
// and atomically apply the requested destination(s) with the same idempotency key.
const text = s => typeof s === 'string' && s.trim().length > 0;
const price = n => Number.isFinite(n) && n > 1 && n <= 1000;
const fail = message => { throw new Error(message); };

export async function commitFundedSlip({ items, destination, intent, commit }) {
  if (typeof commit !== 'function') fail('Funded slip unavailable: ledger service not connected.');
  if (!intent || !['ladder', 'pro', 'both'].includes(destination) ||
      !text(intent.idempotencyKey) || !Number.isSafeInteger(intent.expectedVersion) ||
      intent.expectedVersion < 0 || intent.expectedVersion >= Number.MAX_SAFE_INTEGER ||
      !Number.isSafeInteger(intent.debitMinor) || intent.debitMinor <= 0)
    fail('Invalid ledger intent.');
  const slot = destination === 'pro' ? null : intent.slot;
  if ((destination === 'pro' && intent.slot != null) ||
      (destination !== 'pro' && (!Number.isInteger(slot) || slot < 1 || slot > 5)))
    fail('Select one valid destination slot.');
  if (!Array.isArray(items) || ![1, 2].includes(items.length)) fail('Invalid selection count.');
  const multi = items.length === 2;
  if (!items.every(i => i && i.selectionKind === (multi ? 'alt' : 'regular') &&
      text(i.player) && text(i.id) && text(i.quoteId) && i.oddsStatus === 'verified' &&
      !i.oddsStale && price(i.decimalOdds) && Number.isFinite(i.line)))
    fail('Use one current quoted regular or two quoted alternates.');
  if (multi && (items[0].player.trim().toLowerCase() === items[1].player.trim().toLowerCase() ||
      items[0].quoteId === items[1].quoteId || items[0].id === items[1].id ||
      !text(intent.combinedQuoteId) || !price(intent.combinedDecimalOdds)))
    fail('Two different players and a current combined quote are required.');
  const request = {
    destination, slot, expectedVersion: intent.expectedVersion, idempotencyKey: intent.idempotencyKey,
    debitMinor: intent.debitMinor, combinedQuoteId: multi ? intent.combinedQuoteId : null,
    decimalOdds: multi ? intent.combinedDecimalOdds : items[0].decimalOdds,
    legs: items.map(i => ({ id: i.id, quoteId: i.quoteId, line: i.line, decimalOdds: i.decimalOdds }))
  };
  const receipt = await commit(request);
  // Even a replay must acknowledge this exact version, destination, slot and debit.
  if (!receipt || receipt.ok !== true || receipt.serverCommitted !== true || receipt.locked !== false ||
      !text(receipt.receiptId) || receipt.idempotencyKey !== request.idempotencyKey ||
      receipt.acknowledgedVersion !== request.expectedVersion + 1 || receipt.slot !== slot ||
      receipt.destination !== destination || receipt.acknowledgedDebitCoins !== request.debitMinor / 100)
    fail('No matching ledger receipt. Refresh status before retrying with the same key.');
  return { proFailed: false, receiptId: receipt.receiptId, message: 'Virtual slip confirmed by the ledger.' };
}
