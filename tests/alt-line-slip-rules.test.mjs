import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';
import {
  MAX_USER_STAGE_SLOTS,
  normalizeSlipItem,
  applySlipSelectionRule,
  canFinalizeSlipItems,
  buildSlotIdempotencyKey,
  computeSimulatedKellyStake,
  computeSlipSimulatedKelly,
  computeSlipReviewSummary,
  createDefaultUserSlots,
  replaceUserParticipationSlot,
} from '../site/court-kings/slip-drawer.js';

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const { chromium } = await import('playwright').catch(() => ({}));

const futureTip = '2026-12-25T03:00:00Z';

const lukaReg = normalizeSlipItem({
  id: 'luka-reg',
  player: 'Luka Doncic',
  game: 'DEN @ LAL',
  gameKey: 'DEN-LAL',
  market: 'pts',
  marketLabel: 'Points',
  side: 'over',
  line: 34.5,
  decimalOdds: 1.91,
  americanOdds: '-109',
  vendor: 'DraftKings',
  source: 'BALLDONTLIE',
  quoteId: 'bdl-reg-1',
  quotedAt: '2026-12-23T20:00:00Z',
  tipISO: futureTip,
  isQueenAltLine: false,
});

const reavesReg = normalizeSlipItem({
  id: 'reaves-reg',
  player: 'Austin Reaves',
  game: 'DEN @ LAL',
  gameKey: 'DEN-LAL',
  market: 'pts',
  marketLabel: 'Points',
  side: 'over',
  line: 23.5,
  decimalOdds: 1.88,
  americanOdds: '-114',
  vendor: 'DraftKings',
  tipISO: futureTip,
  isQueenAltLine: false,
});

const lukaAlt = normalizeSlipItem({
  id: 'luka-reg::alt-24.5',
  player: 'Luka Doncic',
  game: 'DEN @ LAL',
  gameKey: 'DEN-LAL',
  market: 'pts',
  marketLabel: 'Points',
  side: 'over',
  line: 24.5,
  decimalOdds: 1.15,
  americanOdds: '-660',
  vendor: 'DraftKings',
  source: 'BALLDONTLIE',
  quoteId: 'bdl-alt-245',
  quotedAt: '2026-12-23T20:00:00Z',
  reductionPct: 29.0,
  tipISO: futureTip,
  l10: { hits: 9, misses: 1, pushes: 0, voids: 0, decided: 10, hitRatePct: 90 },
  isQueenAltLine: true,
});

const reavesAlt = normalizeSlipItem({
  id: 'reaves-reg::alt-17.5',
  player: 'Austin Reaves',
  game: 'DEN @ LAL',
  gameKey: 'DEN-LAL',
  market: 'pts',
  marketLabel: 'Points',
  side: 'over',
  line: 17.5,
  decimalOdds: 1.24,
  americanOdds: '-411',
  vendor: 'FanDuel',
  source: 'BALLDONTLIE',
  quoteId: 'bdl-alt-175',
  quotedAt: '2026-12-23T20:01:00Z',
  reductionPct: 25.5,
  tipISO: futureTip,
  l10: { hits: 8, misses: 1, pushes: 1, voids: 0, decided: 9, hitRatePct: 88.9 },
  isQueenAltLine: true,
});

const jokicAlt = normalizeSlipItem({
  id: 'jokic-reg::alt-18.5',
  player: 'Nikola Jokic',
  game: 'DEN @ LAL',
  gameKey: 'DEN-LAL',
  market: 'pts',
  marketLabel: 'Points',
  side: 'over',
  line: 18.5,
  decimalOdds: 1.18,
  americanOdds: '-550',
  vendor: 'DraftKings',
  source: 'BALLDONTLIE',
  quoteId: 'bdl-alt-185',
  quotedAt: '2026-12-23T20:02:00Z',
  reductionPct: 30.2,
  tipISO: futureTip,
  isQueenAltLine: true,
});

function createAuthoritativeMockLedger({ initialBalance = 200, delayMs = 8 } = {}) {
  let balance = initialBalance;
  let calls = 0;
  const committedByIdempotency = new Map();
  const slotVersions = new Map();

  return {
    get balance() {
      return balance;
    },
    get calls() {
      return calls;
    },
    async replaceUnlockedSlot(req) {
      calls += 1;
      if (delayMs > 0) await new Promise(r => setTimeout(r, delayMs));

      if (committedByIdempotency.has(req.idempotencyKey)) {
        const prior = committedByIdempotency.get(req.idempotencyKey);
        return { ...prior, deduped: true };
      }

      const curVer = slotVersions.get(req.slot) || 0;
      if (req.expectedVersion !== curVer) {
        return { ok: false, code: 'VERSION_CONFLICT', error: `Server slot ${req.slot} at v${curVer}, expected v${req.expectedVersion}` };
      }

      const debit = Math.round(Number(req.stakeCoins) * 100) / 100;
      if (!Number.isFinite(debit) || debit <= 0 || debit > balance) {
        return { ok: false, code: 'INSUFFICIENT_COINS', error: 'Insufficient Play Coin balance.' };
      }

      balance = Math.round((balance - debit) * 100) / 100;
      const nextVer = curVer + 1;
      slotVersions.set(req.slot, nextVer);
      const receipt = {
        ok: true,
        serverCommitted: true,
        deduped: false,
        locked: false,
        receiptId: `srv-rcpt-${req.slot}-v${nextVer}`,
        idempotencyKey: req.idempotencyKey,
        acknowledgedDebitCoins: debit,
        acknowledgedVersion: nextVer,
        balanceAfter: balance,
      };
      committedByIdempotency.set(req.idempotencyKey, receipt);
      return receipt;
    },
  };
}

test('Admin finalization rule: 1 regular OR 2 distinct alternates may finalize; 1 alternate may stage in slip ONLY (never finalized or funded)', async () => {
  // 1 regular allowed in slip and finalizable
  const regSlip = applySlipSelectionRule([], lukaReg);
  assert.equal(regSlip.added, true);
  assert.equal(canFinalizeSlipItems(regSlip.items).ok, true);
  assert.equal(canFinalizeSlipItems(regSlip.items).kind, 'single_regular');

  // 1 alternate allowed in slip across navigation, NEVER finalizable or fundable
  const oneAltSlip = applySlipSelectionRule([], lukaAlt);
  assert.equal(oneAltSlip.added, true);
  assert.equal(oneAltSlip.items.length, 1);
  const oneAltGate = canFinalizeSlipItems(oneAltSlip.items);
  assert.equal(oneAltGate.ok, false);
  assert.equal(oneAltGate.code, 'SINGLE_ALT_STAGE_ONLY');

  const oneAltSummary = computeSlipReviewSummary(oneAltSlip.items, 10);
  assert.equal(oneAltSummary.finalizable, false);
  assert.equal(oneAltSummary.fundedAllocationAllowed, false);

  const ledger = createAuthoritativeMockLedger();
  for (const dest of ['pro', 'ladder', 'both']) {
    const res = await replaceUserParticipationSlot(
      createDefaultUserSlots(),
      1,
      { items: oneAltSlip.items, destination: dest, funded: true, stakeCoins: 10 },
      { ledgerAdapter: ledger, nowIso: '2026-12-23T21:00:00Z' }
    );
    assert.equal(res.ok, false);
    assert.equal(res.code, 'SINGLE_ALT_STAGE_ONLY');
  }
  assert.equal(ledger.calls, 0, 'single alternate rejected before touching ledger');

  // Adding 2nd distinct alternate completes a finalizable 2-leg alternate challenge
  const twoAltSlip = applySlipSelectionRule(oneAltSlip.items, reavesAlt);
  assert.equal(twoAltSlip.added, true);
  assert.equal(twoAltSlip.items.length, 2);
  assert.equal(canFinalizeSlipItems(twoAltSlip.items).ok, true);
  assert.equal(canFinalizeSlipItems(twoAltSlip.items).kind, 'two_leg_alt_challenge');

  // 3rd leg, mixed regular+alt, and 2 regulars rejected
  assert.equal(applySlipSelectionRule(twoAltSlip.items, jokicAlt).added, false);
  assert.equal(canFinalizeSlipItems([lukaReg, reavesAlt]).ok, false);
  assert.equal(canFinalizeSlipItems([lukaReg, reavesReg]).ok, false);
  assert.equal(canFinalizeSlipItems([lukaAlt, { ...lukaAlt, line: 22.5 }]).code, 'DUPLICATE_LEG');
});

test('2-leg alternate multi requires actual verifiedCombinedQuote across Personal, Ladder, and Both (no unfunded Personal bypass)', async () => {
  const twoAlts = [lukaAlt, reavesAlt];
  const unquoted = computeSlipReviewSummary(twoAlts, 20);
  assert.equal(unquoted.combinedDecimalOdds, null);
  assert.equal(unquoted.combinedQuoteUnavailable, true);
  assert.equal(unquoted.fundedAllocationAllowed, false);

  const ledger = createAuthoritativeMockLedger();
  for (const dest of ['pro', 'ladder', 'both']) {
    const res = await replaceUserParticipationSlot(
      createDefaultUserSlots(),
      1,
      { items: twoAlts, destination: dest, funded: true, stakeCoins: 20, verifiedCombinedQuote: null },
      { ledgerAdapter: ledger, nowIso: '2026-12-23T21:00:00Z' }
    );
    assert.equal(res.ok, false);
    assert.equal(res.code, 'COMBINED_QUOTE_REQUIRED', `unquoted 2-leg blocked on ${dest}`);
  }

  // Unfunded flag also rejected for slot finalization
  const unfundedAttempt = await replaceUserParticipationSlot(
    createDefaultUserSlots(),
    1,
    { items: [lukaReg], destination: 'pro', funded: false, stakeCoins: null },
    { ledgerAdapter: ledger, nowIso: '2026-12-23T21:00:00Z' }
  );
  assert.equal(unfundedAttempt.ok, false);
  assert.equal(unfundedAttempt.code, 'AUTHORITATIVE_FUNDING_REQUIRED');
  assert.equal(ledger.calls, 0);
});

test('Personal simulated Full/Half Kelly requires validated single/joint probability, verified quote, positive edge, and rejects 1 staged alt', () => {
  assert.equal(
    computeSimulatedKellyStake({ calibratedProb: null, calibratedProbVerified: false, decimalOdds: 1.91, bankroll: 500 }).available,
    false
  );
  assert.equal(
    computeSlipSimulatedKelly({
      items: [{ ...lukaAlt, calibratedProb: 0.91, calibratedProbVerified: true }],
      destination: 'pro',
      bankroll: 500,
    }).available,
    false,
    'single staged alternate cannot activate Kelly'
  );
  assert.equal(
    computeSlipSimulatedKelly({
      items: [lukaAlt, reavesAlt],
      destination: 'pro',
      bankroll: 500,
      verifiedCombinedQuote: 1.48,
      jointCalibratedProb: 0.78,
      jointCalibratedProbVerified: false,
    }).available,
    false
  );
  const validTwoLeg = computeSlipSimulatedKelly({
    items: [lukaAlt, reavesAlt],
    destination: 'pro',
    mode: 'half',
    bankroll: 500,
    maxStakeCoins: 50,
    verifiedCombinedQuote: 1.5,
    jointCalibratedProb: 0.78,
    jointCalibratedProbVerified: true,
  });
  assert.equal(validTwoLeg.available, true);
  assert.equal(validTwoLeg.stake, 50, 'capped by 5-unit maxStakeCoins');
});

test('replaceUserParticipationSlot fails closed on missing, sync-rejected, sync-thrown, async-rejected, timed-out, and unacknowledged-debit adapters', async () => {
  const base = createDefaultUserSlots();
  const nowIso = '2026-12-23T21:00:00Z';
  const payload = { items: [lukaReg], destination: 'pro', funded: true, stakeCoins: 12.5 };

  // 1. Missing adapter (null and empty object)
  const resNull = await replaceUserParticipationSlot(base, 1, payload, { ledgerAdapter: null, nowIso });
  assert.equal(resNull.ok, false);
  assert.equal(resNull.code, 'LEDGER_UNAVAILABLE');
  assert.equal(resNull.slots[0].status, 'open');

  const resEmpty = await replaceUserParticipationSlot(base, 1, payload, { ledgerAdapter: {}, nowIso });
  assert.equal(resEmpty.ok, false);
  assert.equal(resEmpty.code, 'LEDGER_UNAVAILABLE');

  // 2. Synchronous { ok: false } and synchronous throw
  const resSyncFalse = await replaceUserParticipationSlot(base, 1, payload, {
    nowIso,
    ledgerAdapter: { replaceUnlockedSlot: () => ({ ok: false, error: 'Sync reject' }) },
  });
  assert.equal(resSyncFalse.ok, false);
  assert.equal(resSyncFalse.code, 'LEDGER_REJECTED');

  const resSyncThrow = await replaceUserParticipationSlot(base, 1, payload, {
    nowIso,
    ledgerAdapter: { replaceUnlockedSlot: () => { throw new Error('Adapter crashed'); } },
  });
  assert.equal(resSyncThrow.ok, false);
  assert.equal(resSyncThrow.code, 'LEDGER_REJECTED');

  // 3. Asynchronous rejected Promise and asynchronous { ok: false }
  const resAsyncReject = await replaceUserParticipationSlot(base, 1, payload, {
    nowIso,
    ledgerAdapter: {
      replaceUnlockedSlot: async () => {
        await new Promise(r => setTimeout(r, 10));
        throw new Error('HTTP 503 ledger down');
      },
    },
  });
  assert.equal(resAsyncReject.ok, false);
  assert.equal(resAsyncReject.code, 'LEDGER_REJECTED');

  const resAsyncFalse = await replaceUserParticipationSlot(base, 1, payload, {
    nowIso,
    ledgerAdapter: {
      replaceUnlockedSlot: async () => {
        await new Promise(r => setTimeout(r, 10));
        return { ok: false, code: 'INSUFFICIENT_COINS', error: 'Insufficient balance' };
      },
    },
  });
  assert.equal(resAsyncFalse.ok, false);
  assert.equal(resAsyncFalse.code, 'INSUFFICIENT_COINS');

  // 4. Asynchronous timed-out adapter (late resolution must never mutate slots)
  const resTimeout = await replaceUserParticipationSlot(base, 1, payload, {
    nowIso,
    timeoutMs: 35,
    ledgerAdapter: {
      replaceUnlockedSlot: req =>
        new Promise(resolvePromise => {
          setTimeout(() => {
            resolvePromise({
              ok: true,
              serverCommitted: true,
              receiptId: 'late-rcpt',
              idempotencyKey: req.idempotencyKey,
              acknowledgedDebitCoins: 12.5,
              acknowledgedVersion: 1,
            });
          }, 140);
        }),
    },
  });
  assert.equal(resTimeout.ok, false);
  assert.equal(resTimeout.code, 'LEDGER_TIMEOUT');
  await new Promise(r => setTimeout(r, 130));
  assert.equal(resTimeout.slots[0].status, 'open');
  assert.equal(resTimeout.slots[0].version, 0);

  // 5. Unacknowledged / zero / mismatched debit receipts and server-side lock
  const badReceipts = [
    req => ({ ok: true, serverCommitted: true, receiptId: 'r1', idempotencyKey: req.idempotencyKey, acknowledgedDebitCoins: 0, acknowledgedVersion: 1 }),
    req => ({ ok: true, serverCommitted: true, receiptId: 'r2', idempotencyKey: req.idempotencyKey, acknowledgedDebitCoins: 5, acknowledgedVersion: 1 }),
    req => ({ ok: true, serverCommitted: false, receiptId: 'r3', idempotencyKey: req.idempotencyKey, acknowledgedDebitCoins: 12.5, acknowledgedVersion: 1 }),
    req => ({ ok: true, serverCommitted: true, receiptId: '', idempotencyKey: req.idempotencyKey, acknowledgedDebitCoins: 12.5, acknowledgedVersion: 1 }),
    () => ({ ok: true, serverCommitted: true, receiptId: 'r5', idempotencyKey: 'wrong-key', acknowledgedDebitCoins: 12.5, acknowledgedVersion: 1 }),
    req => ({ ok: true, serverCommitted: true, receiptId: 'r6', idempotencyKey: req.idempotencyKey, acknowledgedDebitCoins: 12.5, acknowledgedVersion: 99 }),
  ];
  for (const buildBad of badReceipts) {
    const badRes = await replaceUserParticipationSlot(base, 1, payload, {
      nowIso,
      ledgerAdapter: { replaceUnlockedSlot: async req => buildBad(req) },
    });
    assert.equal(badRes.ok, false);
    assert.equal(badRes.code, 'UNACKNOWLEDGED_DEBIT');
  }

  const serverLocked = await replaceUserParticipationSlot(base, 1, payload, {
    nowIso,
    ledgerAdapter: { replaceUnlockedSlot: async () => ({ ok: true, locked: true, error: 'Game tipped at server' }) },
  });
  assert.equal(serverLocked.ok, false);
  assert.equal(serverLocked.code, 'SLOT_LOCKED');
});

test('authoritative async commit, duplicate retry idempotency (client & network), version/lock/post-tip/shared guards, and atomic unlocked replace', async () => {
  const ledger = createAuthoritativeMockLedger({ initialBalance: 200, delayMs: 5 });
  const initialSlots = createDefaultUserSlots();
  assert.equal(initialSlots.length, MAX_USER_STAGE_SLOTS);
  const nowIso = '2026-12-23T21:00:00Z';

  const expectedKey = buildSlotIdempotencyKey({
    slot: 1,
    expectedVersion: 0,
    destination: 'pro',
    stakeCoins: 10,
    items: [lukaReg],
  });

  // 1. Authentic acknowledged debit on 1 regular single
  const commit1 = await replaceUserParticipationSlot(
    initialSlots,
    1,
    { items: [lukaReg], destination: 'pro', funded: true, stakeCoins: 10 },
    { ledgerAdapter: ledger, expectedVersion: 0, nowIso }
  );
  assert.equal(commit1.ok, true);
  assert.equal(commit1.deduped, false);
  assert.equal(commit1.version, 1);
  assert.equal(commit1.idempotencyKey, expectedKey);
  assert.equal(commit1.receiptId, 'srv-rcpt-1-v1');
  assert.equal(commit1.acknowledgedDebitCoins, 10);
  assert.equal(commit1.debitAppliedCoins, 10);
  assert.equal(ledger.balance, 190);
  assert.equal(ledger.calls, 1);

  // 2a. Client-side duplicate retry (against already-updated slots with same expectedVersion=0) -> 0 extra adapter calls, 0 extra debit
  const clientRetry = await replaceUserParticipationSlot(
    commit1.slots,
    1,
    { items: [lukaReg], destination: 'pro', funded: true, stakeCoins: 10 },
    { ledgerAdapter: ledger, expectedVersion: 0, nowIso }
  );
  assert.equal(clientRetry.ok, true);
  assert.equal(clientRetry.deduped, true);
  assert.equal(clientRetry.version, 1);
  assert.equal(clientRetry.receiptId, 'srv-rcpt-1-v1');
  assert.equal(clientRetry.debitAppliedCoins, 0);
  assert.equal(ledger.balance, 190);
  assert.equal(ledger.calls, 1);

  // 2b. Network duplicate retry (client did not persist commit1.slots yet, retries against initialSlots) -> server deduplicates, 0 extra debit
  const networkRetry = await replaceUserParticipationSlot(
    initialSlots,
    1,
    { items: [lukaReg], destination: 'pro', funded: true, stakeCoins: 10 },
    { ledgerAdapter: ledger, expectedVersion: 0, nowIso }
  );
  assert.equal(networkRetry.ok, true);
  assert.equal(networkRetry.deduped, true);
  assert.equal(networkRetry.version, 1);
  assert.equal(networkRetry.receiptId, 'srv-rcpt-1-v1');
  assert.equal(networkRetry.debitAppliedCoins, 0);
  assert.equal(ledger.balance, 190);
  assert.equal(ledger.calls, 2);

  // 3. Stale expectedVersion=0 with DIFFERENT payload on Slot 1 (currently v1) -> VERSION_CONFLICT
  const staleVer = await replaceUserParticipationSlot(
    commit1.slots,
    1,
    { items: [reavesReg], destination: 'pro', funded: true, stakeCoins: 10 },
    { ledgerAdapter: ledger, expectedVersion: 0, nowIso }
  );
  assert.equal(staleVer.ok, false);
  assert.equal(staleVer.code, 'VERSION_CONFLICT');
  assert.equal(ledger.balance, 190);

  // 4. Cross-slot duplicate prop in Slot 2 -> blocked
  const dupSlot = await replaceUserParticipationSlot(
    commit1.slots,
    2,
    { items: [lukaReg], destination: 'ladder', funded: true, stakeCoins: 10 },
    { ledgerAdapter: ledger, expectedVersion: 0, nowIso }
  );
  assert.equal(dupSlot.ok, false);
  assert.equal(dupSlot.code, 'DUPLICATE_SLOT_ALLOCATION');

  // 5. Atomic unlocked replacement of Slot 1 (expectedVersion=1) with 2 distinct alternates + verifiedCombinedQuote
  const replace2Leg = await replaceUserParticipationSlot(
    commit1.slots,
    1,
    { items: [lukaAlt, reavesAlt], destination: 'both', funded: true, stakeCoins: 15, verifiedCombinedQuote: 1.44 },
    { ledgerAdapter: ledger, expectedVersion: 1, nowIso }
  );
  assert.equal(replace2Leg.ok, true);
  assert.equal(replace2Leg.version, 2);
  assert.equal(replace2Leg.acknowledgedDebitCoins, 15);
  assert.equal(replace2Leg.stage.kind, 'two_leg_alt_challenge');
  assert.equal(ledger.balance, 175);

  // 6. Post-tip leg, locked slot, and shared Tiffany_AI / member slot all fail closed
  const postTipLeg = { ...jokicAlt, id: 'jokic-reg', isQueenAltLine: false, selectionKind: 'regular', tipISO: '2026-12-23T19:00:00Z' };
  const postTipRes = await replaceUserParticipationSlot(
    replace2Leg.slots,
    2,
    { items: [postTipLeg], destination: 'pro', funded: true, stakeCoins: 10 },
    { ledgerAdapter: ledger, nowIso }
  );
  assert.equal(postTipRes.ok, false);
  assert.equal(postTipRes.code, 'POST_TIP_LOCKED');

  const protectedSlots = replace2Leg.slots.map(s => ({ ...s }));
  protectedSlots[2] = { ...protectedSlots[2], locked: true, status: 'locked' };
  protectedSlots[3] = { ...protectedSlots[3], sharedCanonical: true, ownerType: 'shared_tiffany' };
  protectedSlots[4] = { ...protectedSlots[4], sharedCanonical: true, ownerType: 'shared_member' };

  assert.equal(
    (await replaceUserParticipationSlot(protectedSlots, 3, { items: [reavesReg], funded: true, stakeCoins: 5 }, { ledgerAdapter: ledger, nowIso })).code,
    'SLOT_LOCKED'
  );
  assert.equal(
    (await replaceUserParticipationSlot(protectedSlots, 4, { items: [reavesReg], funded: true, stakeCoins: 5 }, { ledgerAdapter: ledger, nowIso })).code,
    'PROTECTED_SHARED_SLOT'
  );
  assert.equal(
    (await replaceUserParticipationSlot(protectedSlots, 5, { items: [reavesReg], funded: true, stakeCoins: 5 }, { ledgerAdapter: ledger, nowIso })).code,
    'PROTECTED_SHARED_SLOT'
  );
  assert.equal(ledger.balance, 175);
});

test(
  'real browser slip gate: blocks 1-alt finalization, blocks unquoted 2-alt on Personal/Ladder/Both, fails closed without ledger adapter, and commits once with authoritative async ledger',
  { skip: !chromium },
  async () => {
    const nowPlusDay = new Date(Date.now() + 86400000).toISOString();
    const makeLogs = stats =>
      stats.map((stat, idx) => ({
        date: new Date(Date.now() - (idx + 1) * 86400000).toISOString().slice(0, 10),
        opp: 'DEN',
        minutes: 35,
        stat,
      }));

    let unexpectedMutations = 0;
    let serverLedgerBalance = 500;
    const serverReceipts = new Map();
    const serverVersions = new Map();

    const slate = {
      games: [{ gameKey: 'DEN-LAL', away: 'DEN', home: 'LAL', tipISO: nowPlusDay, propCount: 2 }],
      counts: {},
      rosterPositions: {},
      espnPlayerIds: {},
      props: [
        {
          id: 'bdl-888-132-pts-over-34.5',
          player: 'Luka Doncic',
          playerKey: 'lukadoncic',
          team: 'LAL',
          opp: 'DEN',
          game: 'DEN @ LAL',
          gameKey: 'DEN-LAL',
          market: 'pts',
          marketLabel: 'Points',
          side: 'over',
          line: 34.5,
          decimalOdds: 1.91,
          americanOdds: '-109',
          bookmaker: 'DraftKings',
          source: 'BALLDONTLIE',
          tipISO: nowPlusDay,
          dvpRank: 26,
          logs: makeLogs([38, 28, 36, 31, 41, 27, 35, 30, 20, 33]),
          queenAltLine: {
            line: 24.5,
            targetLine: 24.15,
            reductionPct: 29.0,
            decimalOdds: 1.15,
            americanOdds: '-660',
            bookmaker: 'DraftKings',
            vendor: 'DraftKings',
            source: 'BALLDONTLIE',
            quoteId: 'bdl-q-9001',
            quotedAt: '2026-12-23T20:00:00Z',
            l10: { hits: 9, misses: 1, pushes: 0, voids: 0, decided: 10, hitRatePct: 90.0 },
          },
        },
        {
          id: 'bdl-888-211-pts-over-23.5',
          player: 'Austin Reaves',
          playerKey: 'austinreaves',
          team: 'LAL',
          opp: 'DEN',
          game: 'DEN @ LAL',
          gameKey: 'DEN-LAL',
          market: 'pts',
          marketLabel: 'Points',
          side: 'over',
          line: 23.5,
          decimalOdds: 1.88,
          americanOdds: '-114',
          bookmaker: 'FanDuel',
          source: 'BALLDONTLIE',
          tipISO: nowPlusDay,
          dvpRank: 25,
          logs: makeLogs([26, 19, 25, 21, 28, 18, 24, 22, 16, 27]),
          queenAltLine: {
            line: 17.5,
            targetLine: 16.45,
            reductionPct: 25.5,
            decimalOdds: 1.24,
            americanOdds: '-411',
            bookmaker: 'FanDuel',
            vendor: 'FanDuel',
            source: 'BALLDONTLIE',
            quoteId: 'bdl-q-9002',
            quotedAt: '2026-12-23T20:01:00Z',
            l10: { hits: 9, misses: 1, pushes: 0, voids: 0, decided: 10, hitRatePct: 90.0 },
          },
        },
      ],
      updated: new Date().toISOString(),
    };

    const server = createServer((req, res) => {
      const path = new URL(req.url, 'http://x').pathname;
      if (path === '/fixture') {
        res.setHeader('Content-Type', 'text/html');
        return res.end(`<!doctype html><html class="ck-auth-on"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/court-kings/board.css"></head><body style="margin:0;background:#06100c"><header class="mb-top"></header><div id="app"></div><script type="module">import {mountCourtKings} from "/court-kings/board.js";import {mountGlobalCourtKingsSlip} from "/court-kings/slip-drawer.js";mountGlobalCourtKingsSlip();mountCourtKings(document.querySelector("#app"));</script></body></html>`);
      }
      if (path === '/api/test-authoritative-ledger' && req.method === 'POST') {
        let rawBody = '';
        req.on('data', chunk => { rawBody += chunk; });
        req.on('end', () => {
          const payload = JSON.parse(rawBody || '{}');
          res.setHeader('Content-Type', 'application/json');
          if (serverReceipts.has(payload.idempotencyKey)) {
            return res.end(JSON.stringify({ ...serverReceipts.get(payload.idempotencyKey), deduped: true }));
          }
          const curV = serverVersions.get(payload.slot) || 0;
          if (payload.expectedVersion !== curV) {
            res.statusCode = 409;
            return res.end(JSON.stringify({ ok: false, code: 'VERSION_CONFLICT', error: 'Version mismatch' }));
          }
          const debit = Math.round(Number(payload.stakeCoins) * 100) / 100;
          serverLedgerBalance = Math.round((serverLedgerBalance - debit) * 100) / 100;
          const nextV = curV + 1;
          serverVersions.set(payload.slot, nextV);
          const rcpt = {
            ok: true,
            serverCommitted: true,
            deduped: false,
            locked: false,
            receiptId: `auth-rcpt-${payload.slot}-v${nextV}`,
            idempotencyKey: payload.idempotencyKey,
            acknowledgedDebitCoins: debit,
            acknowledgedVersion: nextV,
            balanceAfter: serverLedgerBalance,
          };
          serverReceipts.set(payload.idempotencyKey, rcpt);
          return res.end(JSON.stringify(rcpt));
        });
        return;
      }
      if (
        req.method !== 'GET' &&
        ['/api/ladder/', '/api/blt', '/api/pro-bets', '/api/bets', '/api/progress', '/api/playcoin'].some(p => path.startsWith(p))
      ) {
        unexpectedMutations += 1;
      }
      if (path === '/api/court-kings/slate') {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify(slate));
      }
      if (path.startsWith('/api/')) {
        res.setHeader('Content-Type', 'application/json');
        return res.end(JSON.stringify({ ok: true, following: false, props: [], items: [], players: [], entries: [], bets: [] }));
      }
      const p = resolve(ROOT + '/site', '.' + path);
      if (!p.startsWith(ROOT + '/site/') || !existsSync(p)) {
        res.statusCode = 404;
        return res.end();
      }
      res.setHeader('Content-Type', ({ '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.svg': 'image/svg+xml' })[extname(p)] || 'application/octet-stream');
      res.end(readFileSync(p));
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });

    try {
      const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
      await page.addInitScript(() => {
        localStorage.setItem('ck.experience.mode.v1', 'pro');
        localStorage.setItem('ck.experience.onboarding.v1', '1');
        localStorage.setItem('ck.welcome.popup.v1', '1');
        localStorage.setItem('ck.unit.value.v1', JSON.stringify({ unit: 10, coins: 500, currency: 'USD' }));
      });
      await page.goto(`http://127.0.0.1:${server.address().port}/fixture`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('[data-act="view-details"][data-id="bdl-888-132-pts-over-34.5"]', { timeout: 10000 });

      // 1. Stage 1 alternate -> allowed in slip, but Finalize button is DISABLED on Personal, Ladder, and Both
      await page.locator('[data-act="view-details"][data-id="bdl-888-132-pts-over-34.5"]').first().click();
      await page.waitForSelector('.cks-filters-portal .cks-drawer.is-mobile-open [data-testid="ck-chart-add-alt-slip"]');
      await page.locator('.cks-filters-portal .cks-drawer.is-mobile-open [data-testid="ck-chart-add-alt-slip"]').click();
      await page.keyboard.press('Escape');

      assert.ok(await page.getByTestId('ck-slip-single-alt-notice').isVisible());
      for (const destId of ['ck-slip-dest-pro', 'ck-slip-dest-ladder', 'ck-slip-dest-both']) {
        await page.getByTestId(destId).click();
        assert.equal(await page.getByTestId('ck-slip-accept').isDisabled(), true, `1 alt cannot finalize on ${destId}`);
      }

      // 2. Stage 2nd distinct alternate without provider combined quote -> Finalize button DISABLED on Personal, Ladder, and Both
      await page.locator('[data-act="view-details"][data-id="bdl-888-211-pts-over-23.5"]').first().click();
      await page.waitForFunction(() => document.querySelector('.cks-filters-portal .cks-drawer.is-mobile-open [data-testid="ck-chart-add-alt-slip"]')?.textContent?.includes('17.5'));
      await page.locator('.cks-filters-portal .cks-drawer.is-mobile-open [data-testid="ck-chart-add-alt-slip"]').click();
      await page.keyboard.press('Escape');

      for (const destId of ['ck-slip-dest-pro', 'ck-slip-dest-ladder', 'ck-slip-dest-both']) {
        await page.getByTestId(destId).click();
        assert.equal(await page.getByTestId('ck-slip-accept').isDisabled(), true, `unquoted 2-leg disabled on ${destId}`);
      }

      // 3. Stage 1 regular prop WITHOUT CKPlayCoinLedger (#461 absent) -> clicking Finalize FAILS CLOSED with 0 slot/server mutations
      await page.locator('[data-act="view-details"][data-id="bdl-888-132-pts-over-34.5"]').first().click();
      await page.locator('.cks-filters-portal .cks-drawer.is-mobile-open [data-testid="ck-chart-add-slip"]').click();
      await page.keyboard.press('Escape');

      await page.getByTestId('ck-slip-dest-pro').click();
      await page.getByTestId('ck-slip-slot-2').click();
      assert.equal(await page.getByTestId('ck-slip-accept').isDisabled(), false);
      await page.getByTestId('ck-slip-accept').click();
      await page.waitForFunction(() => document.querySelector('[data-testid="ck-slip-accept-message"]')?.textContent?.includes('Authoritative Play Coin ledger write unavailable'));

      const slotAfterFailClosed = await page.evaluate(async () => {
        const { getCourtKingsSlipController } = await import('/court-kings/slip-drawer.js');
        return getCourtKingsSlipController().getState().slots[1];
      });
      assert.equal(slotAfterFailClosed.status, 'open', 'Slot 2 remained untouched when ledger adapter absent');
      assert.equal(slotAfterFailClosed.version, 0);
      assert.equal(unexpectedMutations, 0, 'zero unexpected API mutations');

      // 4. Mount async server-backed CKPlayCoinLedger -> commits Slot 2 once with authentic acknowledged debit receipt
      await page.evaluate(() => {
        window.CKPlayCoinLedger = {
          async replaceUnlockedSlot(req) {
            const r = await fetch('/api/test-authoritative-ledger', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(req),
            });
            return r.json();
          },
        };
      });
      await page.getByTestId('ck-slip-accept').click();
      await page.waitForFunction(() => document.querySelector('[data-testid="ck-slip-accept-message"]')?.textContent?.includes('auth-rcpt-2-v1'));
      assert.equal(serverLedgerBalance, 490, 'authoritative server debited 10 Play Coins once');

      const slotCommitted = await page.evaluate(async () => {
        const { getCourtKingsSlipController } = await import('/court-kings/slip-drawer.js');
        return getCourtKingsSlipController().getState().slots[1];
      });
      assert.equal(slotCommitted.status, 'committed');
      assert.equal(slotCommitted.version, 1);
      assert.equal(slotCommitted.stage.receiptId, 'auth-rcpt-2-v1');
      assert.equal(slotCommitted.stage.acknowledgedDebitCoins, 10);
      assert.equal(unexpectedMutations, 0);

      await page.close();
    } finally {
      await browser.close();
      await new Promise(r => server.close(r));
    }
  }
);
