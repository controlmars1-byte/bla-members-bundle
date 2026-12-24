// Offline fixture boundary: no live caller, authority, or production endpoint.
// Server re-prices, validates a calibrated joint probability, consent, version and lock.
const text = s => typeof s === 'string' && s.trim().length > 0;
const price = n => Number.isFinite(n) && n > 1 && n <= 1000;
const money = n => Number.isSafeInteger(n) && n >= 0;
const version = n => money(n) && n < Number.MAX_SAFE_INTEGER;
const fail = message => { throw new Error(message); };
const ENTRIES = [50,100,200];

// Preview only; no persisted preference or balance can be changed via this helper.
export function planVirtualStake({ destination, items, intent }) {
  if (!intent || !['ladder','pro','both'].includes(destination) ||
      !money(intent.settledBalanceMinor)) fail('Invalid ledger intent.');
  const wantsPro = destination !== 'ladder', wantsLadder = destination !== 'pro';
  const multi = Array.isArray(items) && items.length === 2;
  let proMinor = 0, ladderMinor = 0;
  if (wantsPro) {
    if (intent.proMode === 'units') {
      if (!Number.isInteger(intent.unitPct) || intent.unitPct < 1 || intent.unitPct > 5 ||
          !Number.isFinite(intent.units) || intent.units <= 0 || intent.units > (multi ? 2 : 1.5) || Math.abs(intent.units*100-Math.round(intent.units*100))>1e-8)
        fail('Invalid saved unit percentage or units cap.');
      proMinor = Number(BigInt(intent.settledBalanceMinor)*BigInt(intent.unitPct)*BigInt(Math.round(intent.units*100))/10000n);
    } else if (['kelly-full','kelly-half'].includes(intent.proMode)) {
      if (!multi || !text(intent.combinedQuoteId) || !price(intent.combinedDecimalOdds) ||
          intent.jointProbabilityVerified !== true || !Number.isFinite(intent.jointProbability) ||
          intent.jointProbability <= 0 || intent.jointProbability >= 1 || intent.units != null)
        fail('Kelly unavailable without a verified combined quote and calibrated joint probability.');
      const b=intent.combinedDecimalOdds-1, p=intent.jointProbability;
      const f=(b*p-(1-p))/b;
      if (f<=0) fail('Kelly unavailable: non-positive edge.');
      proMinor=Math.floor(intent.settledBalanceMinor*f*(intent.proMode==='kelly-half'?0.5:1));
    } else fail('Select Pro stake mode.');
    if (!money(proMinor) || proMinor<100) fail('Invalid Pro stake.');
  } else if (intent.proMode != null || intent.units != null) fail('Ladder only must not charge Pro stake.');
  if (wantsLadder) {
    if (!Number.isInteger(intent.slot) || intent.slot < 1 || intent.slot > 5 ||
        !version(intent.expectedSlotVersion)) fail('Select one valid ladder slot.');
    if (intent.ladderAction==='fresh') {
      if (intent.expectedSlotVersion!==0 || !ENTRIES.includes(intent.ladderEntryCoins)) fail('Fresh Ladder entry requires 50, 100 or 200 coins.');
      ladderMinor=intent.ladderEntryCoins*100;
    } else if (intent.ladderAction==='stage') {
      if (intent.expectedSlotVersion<=0 || intent.ladderEntryCoins!=null) fail('Running ladder rolls existing escrow; do not charge a fresh entry.');
    } else fail('Choose a fresh ladder or existing stage.');
  } else if (intent.slot!=null || intent.expectedSlotVersion!=null || intent.ladderAction!=null || intent.ladderEntryCoins!=null) fail('Pro only must not charge Ladder.');
  if (!money(proMinor+ladderMinor) || proMinor+ladderMinor>intent.settledBalanceMinor) fail('Insufficient settled balance.');
  return {proMinor,ladderMinor,totalMinor:proMinor+ladderMinor};
}

export async function commitFundedSlip({ items, destination, intent, commit }) {
  if (typeof commit !== 'function') fail('Funded slip unavailable: ledger service not connected.');
  if (!intent || !text(intent.idempotencyKey) || !version(intent.expectedVersion)) fail('Invalid ledger intent.');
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
  const {proMinor,ladderMinor,totalMinor}=planVirtualStake({items,destination,intent});
  if (intent.expectedProDebitMinor!==proMinor || intent.expectedLadderDebitMinor!==ladderMinor)
    fail('Stake consent changed. Refresh and review both amounts.');
  const wantsPro=destination!=='ladder', wantsLadder=destination!=='pro';
  const slot=wantsLadder?intent.slot:null, expectedSlotVersion=wantsLadder?intent.expectedSlotVersion:null;
  const request = {
    destination, slot, expectedVersion: intent.expectedVersion, expectedSlotVersion, idempotencyKey: intent.idempotencyKey,
    expectedProDebitMinor:proMinor,expectedLadderDebitMinor:ladderMinor,
    combinedQuoteId: multi ? intent.combinedQuoteId : null,
    decimalOdds: multi ? intent.combinedDecimalOdds : items[0].decimalOdds,
    proMode:wantsPro?intent.proMode:null,units:wantsPro&&intent.proMode==='units'?intent.units:null,
    ladderAction:wantsLadder?intent.ladderAction:null,ladderEntryCoins:wantsLadder&&intent.ladderAction==='fresh'?intent.ladderEntryCoins:null,
    legs: items.map(i => ({ id: i.id, quoteId: i.quoteId, line: i.line, decimalOdds: i.decimalOdds }))
  };
  const receipt = await commit(request);
  const d=receipt?.debits,stage=receipt?.stage;
  const debitMatches = (expected,tx)=>expected===0?tx===null:text(tx);
  const stageMatches=wantsLadder? (stage&&stage.slot===slot&&text(stage.entryId)&&stage.action===request.ladderAction&&
      Number.isInteger(stage.stage)&&stage.stage>=1&&stage.stage<=10&&money(stage.stakeMinor)&&stage.stakeMinor>0&&
      (request.ladderAction!=='fresh'||(stage.stage===1&&stage.stakeMinor===ladderMinor))) : stage===null;
  if (!receipt || receipt.ok !== true || receipt.serverCommitted !== true || receipt.locked !== false ||
      !text(receipt.receiptId) || receipt.idempotencyKey !== request.idempotencyKey ||
      receipt.acknowledgedVersion !== request.expectedVersion + 1 || receipt.slot !== slot ||
      receipt.acknowledgedSlotVersion!==(wantsLadder?expectedSlotVersion+1:null)||receipt.destination !== destination ||
      receipt.acknowledgedDebitCoins !== totalMinor / 100 || !d || d.proMinor!==proMinor||d.ladderMinor!==ladderMinor||
      !debitMatches(proMinor,d.proTxId)||!debitMatches(ladderMinor,d.ladderTxId)||
      (d.proTxId!==null&&d.proTxId===d.ladderTxId)||!stageMatches)
    fail('No matching atomic ledger receipt. Refresh status before retrying with the same key.');
  return { proFailed: false, receiptId: receipt.receiptId, message: 'Virtual slip confirmed by the ledger.' };
}
