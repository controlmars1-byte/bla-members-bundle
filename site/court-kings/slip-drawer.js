// COURT KINGZ — Persistent Virtual Challenge Stage & Bet Slip Drawer
// Virtual Play Coins only (no cash value): no bookmaker connection, login, deposits, or real-money wager.
// Fable 5.2 Addendum D + Release Gate #480 Hardening:
// - Slip staging: 1 regular prop OR 1–2 distinct ~30% reduced verified alternate props (never mixed, no 3rd leg).
// - Finalization / funded acceptance rule: STRICTLY 1 regular single OR 2 distinct alternate legs
//   (1 staged alternate may stay in the slip across navigation, NEVER funded or finalized).
// - Funded Personal / Ladder / Both slot finalization fails closed unless an authoritative async server/ledger
//   write (window.CKPlayCoinLedger.replaceUnlockedSlot) completes within timeout and returns an authentic
//   acknowledged debit receipt (serverCommitted, receiptId, matching idempotencyKey, acknowledgedDebitCoins,
//   acknowledgedVersion, unlocked check), with verified combined quote required on 2-leg multis.

import { beginnerMarketLabel, getExperienceMode } from '../foundations/experience-mode.js';
import {
  ensureFableAltAndFollowUi,
  getRegisteredSlateProp,
  isRegisteredSlateStale,
} from './fable-alt-ui.mjs';

export const CK_SLIP_STORAGE_KEY = 'ck.sportsbook.slip.v1';
export const CK_USER_STAGE_SLOTS_KEY = 'ck.virtual.stage.slots.v1';
export const MAX_USER_STAGE_SLOTS = 5;
const CK_SLIP_OPEN_KEY = 'ck.sportsbook.slip.open.v1';

const esc = val =>
  String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function cleanKeyPart(v) {
  return String(v ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function buildSlipSelectionKey(raw) {
  if (raw?.slipKey) return String(raw.slipKey);
  const player = cleanKeyPart(raw?.player);
  const game = cleanKeyPart(raw?.gameKey || raw?.game);
  const market = cleanKeyPart(raw?.market || raw?.marketLabel);
  const side = raw?.side === 'under' ? 'under' : 'over';
  const line = typeof raw?.line === 'number' ? raw.line : Number(raw?.lineNum ?? raw?.line);
  return `${player}|${game}|${market}|${side}|${Number.isFinite(line) ? line : raw?.id || ''}`;
}

export function buildSlipBaseKey(raw) {
  const player = cleanKeyPart(raw?.player);
  const game = cleanKeyPart(raw?.gameKey || raw?.game);
  const market = cleanKeyPart(raw?.market || raw?.marketLabel);
  return `${player}|${game}|${market}`;
}

export function normalizeSlipItem(raw) {
  if (!raw || typeof raw !== 'object' || !raw.player) return null;
  const side = String(raw.side || 'over').toLowerCase().startsWith('u') ? 'under' : 'over';
  const lineVal = typeof raw.line === 'number' ? raw.line : Number(raw.lineNum ?? String(raw.line || '').replace(/[^0-9.]/g, ''));
  if (!Number.isFinite(lineVal)) return null;

  const isQueenAltLine = Boolean(raw.isQueenAltLine === true || raw.selectionKind === 'alt');
  const regProp = getRegisteredSlateProp(raw.id);
  const regAlt = isQueenAltLine ? regProp?.queenAltLine : null;

  const rawDec = raw.decimalOdds ?? raw.odds ?? regAlt?.decimalOdds ?? null;
  const decNum = rawDec !== null && rawDec !== '' ? Number(rawDec) : NaN;
  const hasVerifiedDecimal = Number.isFinite(decNum) && decNum > 1.001 && decNum <= 1000;
  const decimalOdds = hasVerifiedDecimal ? Math.round(decNum * 100) / 100 : null;

  let americanOdds = typeof raw.americanOdds === 'string' && raw.americanOdds.trim() ? raw.americanOdds.trim() : (regAlt?.americanOdds || null);
  if (!americanOdds && decimalOdds !== null) {
    const us = decimalOdds >= 2 ? Math.round((decimalOdds - 1) * 100) : -Math.round(100 / (decimalOdds - 1));
    americanOdds = us > 0 ? `+${us}` : String(us);
  }

  const oddsStale = Boolean(raw.oddsStale === true || raw.stale === true || regAlt?.stale === true || isRegisteredSlateStale());
  const oddsStatus = decimalOdds === null ? 'missing' : oddsStale ? 'stale' : 'verified';

  const probNum = Number(raw.calibratedProb);
  const hasVerifiedCalibratedProb =
    raw.calibratedProbVerified === true &&
    Number.isFinite(probNum) &&
    probNum > 0 &&
    probNum < 1;

  const vendor = raw.vendor || raw.bookmaker || raw.book || regAlt?.vendor || regAlt?.bookmaker || regProp?.bookmaker || null;
  const source = raw.source || regAlt?.source || regProp?.source || null;
  const quoteId = raw.quoteId || regAlt?.quoteId || null;
  const quotedAt = raw.quotedAt || raw.lastUpdated || regAlt?.quotedAt || regProp?.updated || null;
  const reductionPct = isQueenAltLine ? (raw.reductionPct ?? regAlt?.reductionPct ?? null) : null;
  const l10 = raw.l10 || (isQueenAltLine ? regAlt?.l10 : regProp?.regularL10) || null;
  const tipISO = raw.tipISO || raw.tipUTC || regProp?.tipISO || regProp?.tipUTC || null;

  const slipKey = buildSlipSelectionKey({ ...raw, side, line: lineVal });
  const baseKey = buildSlipBaseKey(raw);
  return {
    slipKey,
    baseKey,
    id: raw.id || slipKey,
    player: String(raw.player).trim(),
    team: String(raw.team || '').trim(),
    opp: String(raw.opp || '').trim(),
    game: String(raw.game || raw.gameKey || '').trim(),
    gameKey: String(raw.gameKey || '').trim(),
    market: String(raw.market || '').trim() || 'pts',
    marketLabel: String(raw.marketLabel || raw.market || 'Prop').trim(),
    side,
    line: Math.round(lineVal * 10) / 10,
    decimalOdds,
    americanOdds,
    bookmaker: vendor,
    vendor,
    source,
    quoteId,
    quotedAt,
    reductionPct,
    l10,
    tipISO,
    isQueenAltLine,
    selectionKind: isQueenAltLine ? 'alt' : 'regular',
    calibratedProb: hasVerifiedCalibratedProb ? probNum : null,
    calibratedProbVerified: hasVerifiedCalibratedProb,
    oddsStale,
    oddsStatus, // 'verified' | 'stale' | 'missing'
    addedAt: typeof raw.addedAt === 'number' ? raw.addedAt : Date.now(),
  };
}

/**
 * Slip staging rule (in-drawer staging across navigation):
 * - Regular single: max 1 selection.
 * - Alternate-only stage: 1 or 2 distinct verified ~30% alternates (1 alt may stay staged while browsing for 2nd leg).
 * - Never combine regular + alternate, never allow 3rd leg, never duplicate player|game|market.
 */
export function applySlipSelectionRule(existingItems, incomingItem) {
  const list = Array.isArray(existingItems) ? existingItems : [];
  if (!incomingItem) return { items: list, added: false, reason: 'Invalid selection.' };

  const incomingKind = incomingItem.isQueenAltLine ? 'alt' : 'regular';
  const sameBaseIdx = list.findIndex(i => (i.baseKey || buildSlipBaseKey(i)) === incomingItem.baseKey);

  const exactIdx = list.findIndex(i => i.slipKey === incomingItem.slipKey);
  if (exactIdx >= 0) {
    const next = list.slice();
    next[exactIdx] = incomingItem;
    return { items: next, added: true, replaced: true, reason: null };
  }

  if (sameBaseIdx >= 0) {
    if (incomingKind === 'regular') {
      return { items: [incomingItem], added: true, replaced: true, reason: 'Replaced with regular line (1 selection max).' };
    }
    const otherAlts = list.filter((i, idx) => idx !== sameBaseIdx && i.isQueenAltLine);
    return { items: [incomingItem, ...otherAlts].slice(0, 2), added: true, replaced: true, reason: 'Replaced with alternate line.' };
  }

  if (incomingKind === 'regular') {
    return {
      items: [incomingItem],
      added: true,
      replaced: list.length > 0,
      reason: list.length > 0 ? 'Regular-line slip holds 1 selection max.' : null,
    };
  }

  if (list.some(i => !i.isQueenAltLine)) {
    return {
      items: [incomingItem],
      added: true,
      replaced: true,
      reason: 'Switched to alternate-only stage (regular and alternate cannot be combined).',
    };
  }

  if (list.length >= 2) {
    return {
      items: list,
      added: false,
      replaced: false,
      reason: 'Alternate-only stage allows up to 2 distinct selections.',
    };
  }

  return { items: [incomingItem, ...list], added: true, replaced: false, reason: null };
}

/**
 * Admin Finalization Rule:
 * - EXACTLY ONE regular leg, OR TWO distinct alt-only legs.
 * - One verified alternate may be staged in the slip across navigation, NEVER funded or finalized.
 */
export function canFinalizeSlipItems(items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, code: 'EMPTY_SLIP', kind: null, reason: 'Select 1 regular prop or 2 distinct ~30% alternate legs.' };
  }
  if (items.length > 2) {
    return { ok: false, code: 'TOO_MANY_LEGS', kind: null, reason: 'Maximum 2 distinct alternate legs or 1 regular leg permitted.' };
  }
  if (items.length === 1) {
    if (items[0]?.isQueenAltLine === true || items[0]?.selectionKind === 'alt') {
      return {
        ok: false,
        code: 'SINGLE_ALT_STAGE_ONLY',
        kind: 'single_alt_staged',
        reason: 'One verified alternate may be staged in your slip, but finalization requires 1 regular line or 2 distinct alternate legs.',
      };
    }
    return { ok: true, code: null, kind: 'single_regular', reason: null };
  }
  // items.length === 2
  const bothAlt = items.every(i => i?.isQueenAltLine === true || i?.selectionKind === 'alt');
  if (!bothAlt) {
    return {
      ok: false,
      code: 'MIXED_OR_MULTI_REGULAR',
      kind: null,
      reason: 'Two-leg finalization accepts 2 distinct alternate lines only (never regular + alternate or two regulars).',
    };
  }
  const baseKeys = items.map(i => i?.baseKey || buildSlipBaseKey(i));
  if (!baseKeys[0] || !baseKeys[1] || baseKeys[0] === baseKeys[1]) {
    return {
      ok: false,
      code: 'DUPLICATE_LEG',
      kind: null,
      reason: 'Two-leg alternate challenge requires 2 distinct player/prop selections.',
    };
  }
  return { ok: true, code: null, kind: 'two_leg_alt_challenge', reason: null };
}

export function computeSimulatedKellyStake({
  calibratedProb = null,
  calibratedProbVerified = false,
  decimalOdds = null,
  bankroll = null,
  maxStakeCoins = null,
  mode = 'half',
} = {}) {
  const p = Number(calibratedProb);
  const d = Number(decimalOdds);
  const bal = Number(bankroll);
  if (calibratedProbVerified !== true || !Number.isFinite(p) || p <= 0 || p >= 1) {
    return { available: false, stake: null, fraction: null, reason: 'Validated calibrated probability unavailable (raw L10 hit rate is never used).' };
  }
  if (!Number.isFinite(d) || d <= 1.001 || d > 1000) {
    return { available: false, stake: null, fraction: null, reason: 'Verified quoted odds unavailable.' };
  }
  if (!Number.isFinite(bal) || bal <= 0) {
    return { available: false, stake: null, fraction: null, reason: 'Virtual Play Coin balance unavailable.' };
  }
  const b = d - 1;
  const q = 1 - p;
  const edge = b * p - q;
  if (edge <= 0) {
    return { available: false, stake: null, fraction: 0, edge, reason: 'Non-positive edge; Kelly stake rejected.' };
  }
  const fullFraction = edge / b;
  const fraction = mode === 'full' ? fullFraction : fullFraction * 0.5;
  const cappedFraction = Math.min(1, Math.max(0, fraction));
  let stake = Math.round(bal * cappedFraction * 100) / 100;
  const capNum = Number(maxStakeCoins);
  if (Number.isFinite(capNum) && capNum > 0 && stake > capNum) {
    stake = Math.round(capNum * 100) / 100;
  }
  return {
    available: stake > 0,
    mode: mode === 'full' ? 'full' : 'half',
    fraction: Math.round(cappedFraction * 10000) / 10000,
    edge: Math.round(edge * 10000) / 10000,
    stake,
    reason: null,
  };
}

/**
 * Simulated Full/Half Kelly for Personal virtual tracking ONLY:
 * - Single regular leg: requires validated calibratedProb + verified single quote.
 * - 1 staged alternate: rejected (1 alternate cannot be finalized/funded).
 * - 2-leg alternate stage: requires validated jointProb (verifiedJointProb === true) AND verifiedCombinedQuote
 *   (never multiplies single-leg probabilities or raw L10 hit rates).
 */
export function computeSlipSimulatedKelly({
  items = [],
  destination = 'pro',
  mode = 'half',
  bankroll = null,
  maxStakeCoins = null,
  verifiedCombinedQuote = null,
  jointCalibratedProb = null,
  jointCalibratedProbVerified = false,
} = {}) {
  if (destination !== 'pro') {
    return { available: false, stake: null, reason: 'Simulated Kelly is available for Personal virtual tracking only.' };
  }
  const legGate = canFinalizeSlipItems(items);
  if (!legGate.ok) {
    return { available: false, stake: null, reason: legGate.reason };
  }
  if (items.length === 1) {
    const leg = items[0];
    return computeSimulatedKellyStake({
      calibratedProb: leg.calibratedProb,
      calibratedProbVerified: leg.calibratedProbVerified === true,
      decimalOdds: leg.oddsStatus === 'verified' ? leg.decimalOdds : null,
      bankroll,
      maxStakeCoins,
      mode,
    });
  }
  if (jointCalibratedProbVerified !== true) {
    return {
      available: false,
      stake: null,
      reason: '2-leg Kelly requires a validated joint probability and actual provider combined quote.',
    };
  }
  return computeSimulatedKellyStake({
    calibratedProb: jointCalibratedProb,
    calibratedProbVerified: true,
    decimalOdds: verifiedCombinedQuote,
    bankroll,
    maxStakeCoins,
    mode,
  });
}

export function computeSlipReviewSummary(items, planningStake = 10, { verifiedCombinedQuote = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  const verifiedItems = list.filter(i => i.oddsStatus === 'verified' && typeof i.decimalOdds === 'number' && i.decimalOdds > 1);
  const missingCount = list.filter(i => i.oddsStatus === 'missing').length;
  const staleCount = list.filter(i => i.oddsStatus === 'stale').length;
  const allVerified = list.length > 0 && verifiedItems.length === list.length;
  const finalizable = canFinalizeSlipItems(list);

  let combinedDecimalOdds = null;
  let combinedQuoteUnavailable = false;
  if (list.length === 1 && allVerified) {
    combinedDecimalOdds = Math.round(verifiedItems[0].decimalOdds * 100) / 100;
  } else if (list.length > 1) {
    const quoteNum = Number(verifiedCombinedQuote);
    if (allVerified && Number.isFinite(quoteNum) && quoteNum > 1.001 && quoteNum <= 1000) {
      combinedDecimalOdds = Math.round(quoteNum * 100) / 100;
    } else {
      combinedDecimalOdds = null;
      combinedQuoteUnavailable = true;
    }
  }

  const stakeNum = Number(planningStake);
  const validStake = Number.isFinite(stakeNum) && stakeNum > 0 ? Math.round(stakeNum * 100) / 100 : null;
  const fundedAllocationAllowed = Boolean(finalizable.ok && allVerified && combinedDecimalOdds !== null && validStake !== null);
  const estimatedReturn =
    combinedDecimalOdds !== null && validStake !== null
      ? Math.round(validStake * combinedDecimalOdds * 100) / 100
      : null;

  return {
    count: list.length,
    verifiedCount: verifiedItems.length,
    missingCount,
    staleCount,
    allVerified,
    finalizable: finalizable.ok,
    finalizableCode: finalizable.code,
    finalizableReason: finalizable.reason,
    combinedDecimalOdds,
    combinedQuoteUnavailable,
    fundedAllocationAllowed,
    planningStake: validStake,
    estimatedReturn,
  };
}

export function createDefaultUserSlots() {
  return Array.from({ length: MAX_USER_STAGE_SLOTS }, (_, idx) => ({
    slot: idx + 1,
    status: 'open', // 'open' | 'committed' | 'locked' | 'settled'
    locked: false,
    sharedCanonical: false,
    ownerType: 'personal', // 'personal' | 'followed_copy' | 'shared_tiffany' | 'shared_member'
    version: 0,
    stage: null,
    updatedAt: null,
  }));
}

function buildStageSignature(items = []) {
  return items
    .map(i => i.slipKey || buildSlipSelectionKey(i))
    .sort()
    .join('&&');
}

export function buildSlotIdempotencyKey({ slot, expectedVersion = 0, destination = 'pro', stakeCoins = 0, items = [] } = {}) {
  const sig = buildStageSignature(items);
  const stakeTag = Number.isFinite(Number(stakeCoins)) ? Number(stakeCoins).toFixed(2) : '0.00';
  return `slot-${Number(slot)}-v${Number(expectedVersion)}-${String(destination)}-${stakeTag}-${sig}`;
}

function callAdapterWithTimeout(fn, payload, timeoutMs) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      const err = new Error('Authoritative ledger write timed out — no slot finalized and no coins debited.');
      err.code = 'LEDGER_TIMEOUT';
      reject(err);
    }, timeoutMs);

    Promise.resolve()
      .then(() => fn(payload))
      .then(res => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(res);
      })
      .catch(err => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      });
  });
}

/**
 * Authoritative async fail-closed user slot finalization (Slot 1 .. Slot 5).
 * - Requires 1 regular single OR 2 distinct verified alternates (1 staged alternate cannot be finalized/funded).
 * - Requires verified non-stale odds, positive stakeCoins, and verifiedCombinedQuote for 2-leg multis on ALL destinations.
 * - Enforces slot lock, post-tip leg check, shared Tiffany_AI/member pick protection, and expectedVersion optimistic concurrency.
 * - Fails closed when ledgerAdapter is missing, throws, rejects, times out, or lacks an authentic acknowledged debit receipt.
 * - Deduplicates retries cleanly using stable idempotencyKey without double-debiting or re-incrementing version.
 */
export async function replaceUserParticipationSlot(
  existingSlots,
  slotNumber,
  stagePayload,
  {
    nowIso = new Date().toISOString(),
    ledgerAdapter = null,
    expectedVersion = undefined,
    idempotencyKey: explicitIdempotencyKey = null,
    timeoutMs = 8000,
  } = {}
) {
  const slotNum = Number(slotNumber);
  const baseSlots =
    Array.isArray(existingSlots) && existingSlots.length === MAX_USER_STAGE_SLOTS
      ? existingSlots.map(s => ({ ...s }))
      : createDefaultUserSlots();

  if (!Number.isInteger(slotNum) || slotNum < 1 || slotNum > MAX_USER_STAGE_SLOTS) {
    return { ok: false, code: 'INVALID_SLOT', slots: baseSlots, error: `Choose a valid user slot between 1 and ${MAX_USER_STAGE_SLOTS}.` };
  }

  const target = baseSlots[slotNum - 1];
  if (!target) {
    return { ok: false, code: 'INVALID_SLOT', slots: baseSlots, error: 'Selected user slot unavailable.' };
  }
  if (target.sharedCanonical === true || target.ownerType === 'shared_tiffany' || target.ownerType === 'shared_member') {
    return {
      ok: false,
      code: 'PROTECTED_SHARED_SLOT',
      slots: baseSlots,
      error: 'Shared Tiffany_AI and member leaderboard picks are protected and cannot be overwritten.',
    };
  }
  if (target.locked === true || target.status === 'locked' || target.status === 'post_tip' || target.status === 'settled') {
    return {
      ok: false,
      code: 'SLOT_LOCKED',
      slots: baseSlots,
      error: `Slot ${slotNum} is locked (post-tip or settled) and cannot be replaced.`,
    };
  }

  const rawItems = Array.isArray(stagePayload?.items) ? stagePayload.items : [];
  const items = rawItems.map(i => (i?.oddsStatus ? i : normalizeSlipItem(i))).filter(Boolean);
  if (items.length !== rawItems.length) {
    return { ok: false, code: 'INVALID_ITEMS', slots: baseSlots, error: 'Invalid prop selection in stage payload.' };
  }

  const legGate = canFinalizeSlipItems(items);
  if (!legGate.ok) {
    return { ok: false, code: legGate.code, slots: baseSlots, error: legGate.reason };
  }

  const nowMs = Date.parse(nowIso);
  for (const item of items) {
    if (item.oddsStatus !== 'verified' || item.oddsStale === true || !Number.isFinite(Number(item.decimalOdds)) || Number(item.decimalOdds) <= 1.001) {
      return {
        ok: false,
        code: 'UNVERIFIED_ODDS',
        slots: baseSlots,
        error: `Verified non-stale odds required for ${item.player || 'selection'} before finalizing.`,
      };
    }
    if (item.tipISO && Number.isFinite(nowMs)) {
      const tipMs = Date.parse(item.tipISO);
      if (Number.isFinite(tipMs) && tipMs <= nowMs) {
        return {
          ok: false,
          code: 'POST_TIP_LOCKED',
          slots: baseSlots,
          error: `${item.player || 'Selection'} has already tipped off and cannot be finalized.`,
        };
      }
    }
  }

  const destination = VALID_DESTINATIONS.includes(stagePayload?.destination) ? stagePayload.destination : 'pro';
  if (stagePayload?.funded === false) {
    return {
      ok: false,
      code: 'AUTHORITATIVE_FUNDING_REQUIRED',
      slots: baseSlots,
      error: 'Slot finalization requires funded Play Coin validation and an authoritative server write (keep unfunded picks staged in slip).',
    };
  }

  const stakeNum = Number(stagePayload?.stakeCoins);
  if (!Number.isFinite(stakeNum) || stakeNum <= 0) {
    return {
      ok: false,
      code: 'VALID_STAKE_REQUIRED',
      slots: baseSlots,
      error: 'Positive Play Coin stake is required to finalize a participation slot.',
    };
  }
  const stakeCoins = Math.round(stakeNum * 100) / 100;

  let resolvedCombinedOdds = null;
  if (items.length === 1) {
    resolvedCombinedOdds = Math.round(Number(items[0].decimalOdds) * 100) / 100;
  } else {
    const comboQuote = Number(stagePayload?.verifiedCombinedQuote ?? stagePayload?.combinedDecimalOdds);
    if (!Number.isFinite(comboQuote) || comboQuote <= 1.001 || comboQuote > 1000) {
      return {
        ok: false,
        code: 'COMBINED_QUOTE_REQUIRED',
        slots: baseSlots,
        error: '2-leg alternate finalization requires an actual verified provider combined quote (correlated legs are never multiplied).',
      };
    }
    resolvedCombinedOdds = Math.round(comboQuote * 100) / 100;
  }

  const currentVersion = Number(target.version) || 0;
  const candidateExpectedVersion = expectedVersion !== undefined ? Number(expectedVersion) : currentVersion;
  const candidateKey =
    explicitIdempotencyKey ||
    buildSlotIdempotencyKey({
      slot: slotNum,
      expectedVersion: candidateExpectedVersion,
      destination,
      stakeCoins,
      items,
    });

  // Client-side duplicate retry check: if this exact idempotencyKey was already authoritatively committed on this slot, return deduped receipt
  if (
    target.stage &&
    target.stage.serverCommitted === true &&
    typeof target.stage.receiptId === 'string' &&
    target.stage.receiptId.trim().length > 0 &&
    target.stage.idempotencyKey === candidateKey
  ) {
    return {
      ok: true,
      deduped: true,
      slot: slotNum,
      version: currentVersion,
      idempotencyKey: target.stage.idempotencyKey,
      receiptId: target.stage.receiptId,
      acknowledgedDebitCoins: target.stage.acknowledgedDebitCoins,
      debitAppliedCoins: 0,
      slots: baseSlots,
      stage: target.stage,
    };
  }

  if (!Number.isInteger(candidateExpectedVersion) || candidateExpectedVersion !== currentVersion) {
    return {
      ok: false,
      code: 'VERSION_CONFLICT',
      slots: baseSlots,
      error: `Slot ${slotNum} version conflict (expected v${candidateExpectedVersion}, current v${currentVersion}). Refresh and retry.`,
    };
  }

  // Prevent duplicate prop or duplicate funded allocation across any OTHER active user slot
  const incomingSig = buildStageSignature(items);
  const incomingBases = new Set(items.map(i => i.baseKey || buildSlipBaseKey(i)));
  for (const s of baseSlots) {
    if (s.slot === slotNum || !s.stage || s.status === 'open') continue;
    const existingItems = Array.isArray(s.stage.items) ? s.stage.items : [];
    if (buildStageSignature(existingItems) === incomingSig) {
      return {
        ok: false,
        code: 'DUPLICATE_SLOT_ALLOCATION',
        slots: baseSlots,
        error: `This exact selection is already committed in Slot ${s.slot}; select Slot ${s.slot} to replace it atomically.`,
      };
    }
    const overlap = existingItems.some(x => incomingBases.has(x.baseKey || buildSlipBaseKey(x)));
    if (overlap) {
      return {
        ok: false,
        code: 'DUPLICATE_SLOT_ALLOCATION',
        slots: baseSlots,
        error: `Duplicate funded allocation blocked: prop already holds coins in Slot ${s.slot}.`,
      };
    }
  }

  if (!ledgerAdapter || typeof ledgerAdapter.replaceUnlockedSlot !== 'function') {
    return {
      ok: false,
      code: 'LEDGER_UNAVAILABLE',
      slots: baseSlots,
      error: 'Authoritative Play Coin ledger write unavailable (#461 pending) — funded slot finalization held with zero coin debit.',
    };
  }

  const nextVersion = currentVersion + 1;
  const proposedStage = {
    idempotencyKey: candidateKey,
    kind: legGate.kind,
    destination,
    stakeMethod: VALID_STAKE_METHODS.includes(stagePayload?.stakeMethod) ? stagePayload.stakeMethod : 'units',
    funded: true,
    stakeCoins,
    combinedDecimalOdds: resolvedCombinedOdds,
    items: items.map(i => ({
      slipKey: i.slipKey,
      baseKey: i.baseKey,
      id: i.id,
      player: i.player,
      game: i.game,
      market: i.market,
      side: i.side,
      line: i.line,
      decimalOdds: i.decimalOdds,
      americanOdds: i.americanOdds,
      vendor: i.vendor || i.bookmaker || null,
      source: i.source || null,
      quoteId: i.quoteId || null,
      quotedAt: i.quotedAt || null,
      reductionPct: i.reductionPct ?? null,
      tipISO: i.tipISO || null,
      isQueenAltLine: Boolean(i.isQueenAltLine),
    })),
    stagedAt: nowIso,
  };

  const effectiveTimeoutMs = Number.isFinite(Number(timeoutMs)) && Number(timeoutMs) > 0 ? Number(timeoutMs) : 8000;
  let ledgerRes;
  try {
    ledgerRes = await callAdapterWithTimeout(
      ledgerAdapter.replaceUnlockedSlot.bind(ledgerAdapter),
      {
        slot: slotNum,
        expectedVersion: currentVersion,
        nextVersion,
        idempotencyKey: candidateKey,
        stakeCoins,
        combinedDecimalOdds: resolvedCombinedOdds,
        destination,
        stage: proposedStage,
      },
      effectiveTimeoutMs
    );
  } catch (err) {
    const isTimeout = err?.code === 'LEDGER_TIMEOUT';
    return {
      ok: false,
      code: isTimeout ? 'LEDGER_TIMEOUT' : 'LEDGER_REJECTED',
      slots: baseSlots,
      error: err?.message || 'Authoritative ledger write failed — no coins debited.',
    };
  }

  if (!ledgerRes || typeof ledgerRes !== 'object' || ledgerRes.ok !== true) {
    return {
      ok: false,
      code: ledgerRes?.code || 'LEDGER_REJECTED',
      slots: baseSlots,
      error: ledgerRes?.error || 'Authoritative ledger rejected slot replacement.',
    };
  }

  if (ledgerRes.locked === true) {
    return {
      ok: false,
      code: 'SLOT_LOCKED',
      slots: baseSlots,
      error: ledgerRes.error || `Server reported Slot ${slotNum} or event locked at commit time.`,
    };
  }

  const isDeduped = ledgerRes.deduped === true;
  const ackDebit = Number(ledgerRes.acknowledgedDebitCoins);
  const ackVersion = Number(ledgerRes.acknowledgedVersion);
  const receiptId = typeof ledgerRes.receiptId === 'string' ? ledgerRes.receiptId.trim() : '';
  const validVersion = isDeduped
    ? Number.isInteger(ackVersion) && ackVersion >= 1
    : Number.isInteger(ackVersion) && ackVersion === nextVersion;

  if (
    ledgerRes.serverCommitted !== true ||
    !receiptId ||
    ledgerRes.idempotencyKey !== candidateKey ||
    !Number.isFinite(ackDebit) ||
    Math.abs(ackDebit - stakeCoins) > 1e-6 ||
    !validVersion
  ) {
    return {
      ok: false,
      code: 'UNACKNOWLEDGED_DEBIT',
      slots: baseSlots,
      error: 'Authoritative server write lacked an authentic acknowledged debit receipt — slot finalization aborted.',
    };
  }

  const committedStage = {
    ...proposedStage,
    serverCommitted: true,
    receiptId,
    acknowledgedDebitCoins: stakeCoins,
    previousVersion: currentVersion,
    committedVersion: ackVersion,
    balanceAfter: Number.isFinite(Number(ledgerRes.balanceAfter)) ? Number(ledgerRes.balanceAfter) : null,
  };

  const nextSlots = baseSlots.slice();
  nextSlots[slotNum - 1] = {
    ...target,
    slot: slotNum,
    status: 'committed',
    locked: false,
    sharedCanonical: false,
    ownerType: target.ownerType === 'followed_copy' ? 'followed_copy' : 'personal',
    version: ackVersion,
    stage: committedStage,
    updatedAt: nowIso,
  };

  return {
    ok: true,
    deduped: isDeduped,
    slot: slotNum,
    version: ackVersion,
    idempotencyKey: candidateKey,
    receiptId,
    acknowledgedDebitCoins: stakeCoins,
    debitAppliedCoins: isDeduped ? 0 : stakeCoins,
    slots: nextSlots,
    stage: committedStage,
  };
}

const VALID_DESTINATIONS = ['ladder', 'pro', 'both'];
const VALID_STAKE_METHODS = ['units', 'half_kelly', 'full_kelly'];

function readStoredSlots() {
  try {
    const raw = JSON.parse(localStorage.getItem(CK_USER_STAGE_SLOTS_KEY) || 'null');
    if (Array.isArray(raw) && raw.length === MAX_USER_STAGE_SLOTS) return raw;
  } catch {}
  return createDefaultUserSlots();
}

function writeStoredSlots(slots) {
  try {
    localStorage.setItem(CK_USER_STAGE_SLOTS_KEY, JSON.stringify(slots));
  } catch {}
}

function readStoredSlip() {
  try {
    const raw = JSON.parse(localStorage.getItem(CK_SLIP_STORAGE_KEY) || 'null');
    if (Array.isArray(raw?.items)) {
      const slotNum = Number(raw.selectedSlot);
      return {
        items: raw.items.map(normalizeSlipItem).filter(Boolean),
        destination: VALID_DESTINATIONS.includes(raw.destination) ? raw.destination : 'pro',
        units: Number.isFinite(Number(raw.units)) && Number(raw.units) > 0 ? Number(raw.units) : 1,
        stakeMethod: VALID_STAKE_METHODS.includes(raw.stakeMethod) ? raw.stakeMethod : 'units',
        selectedSlot: Number.isInteger(slotNum) && slotNum >= 1 && slotNum <= MAX_USER_STAGE_SLOTS ? slotNum : 1,
        verifiedCombinedQuote: Number.isFinite(Number(raw.verifiedCombinedQuote)) && Number(raw.verifiedCombinedQuote) > 1.001
          ? Number(raw.verifiedCombinedQuote)
          : null,
        slots: readStoredSlots(),
      };
    }
  } catch {}
  return {
    items: [],
    destination: 'pro',
    units: 1,
    stakeMethod: 'units',
    selectedSlot: 1,
    verifiedCombinedQuote: null,
    slots: readStoredSlots(),
  };
}

function writeStoredSlip(state) {
  try {
    localStorage.setItem(
      CK_SLIP_STORAGE_KEY,
      JSON.stringify({
        items: state.items,
        destination: state.destination,
        units: state.units,
        stakeMethod: state.stakeMethod,
        selectedSlot: state.selectedSlot,
        verifiedCombinedQuote: state.verifiedCombinedQuote ?? null,
      })
    );
    if (Array.isArray(state.slots)) writeStoredSlots(state.slots);
  } catch {}
}

function readStoredOpen() {
  try {
    return sessionStorage.getItem(CK_SLIP_OPEN_KEY) === '1';
  } catch {
    return false;
  }
}

function writeStoredOpen(open) {
  try {
    if (open) sessionStorage.setItem(CK_SLIP_OPEN_KEY, '1');
    else sessionStorage.removeItem(CK_SLIP_OPEN_KEY);
  } catch {}
}

function readUnitValue() {
  try {
    const raw = JSON.parse(localStorage.getItem('ck.unit.value.v1') || 'null');
    const unit = Number(raw?.unit);
    const coins = Number(raw?.coins ?? raw?.bankroll);
    if (Number.isFinite(unit) && unit > 0) {
      return {
        unit,
        bankroll: Number.isFinite(coins) && coins > 0 ? coins : unit * 50,
        currency: raw?.currency || 'USD',
      };
    }
  } catch {}
  return { unit: null, bankroll: null, currency: 'USD' };
}

function formatCoins(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
  return `${amount.toFixed(2)} Play Coins`;
}

let singleton = null;

export function getCourtKingsSlipController() {
  if (singleton) {
    ensureFableAltAndFollowUi(singleton);
    return singleton;
  }

  const state = {
    ...readStoredSlip(),
    open: readStoredOpen(),
    ruleNotice: '',
  };
  const listeners = new Set();

  const emit = () => {
    writeStoredSlip(state);
    writeStoredOpen(state.open);
    listeners.forEach(fn => fn(state));
    if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent('ck:slip-change', {
          detail: { count: state.items.length, open: state.open, items: state.items, slots: state.slots },
        })
      );
    }
  };

  const controller = {
    getState: () => state,
    has(rawOrKey) {
      const k = typeof rawOrKey === 'string' ? rawOrKey : buildSlipSelectionKey(rawOrKey);
      return state.items.some(i => i.slipKey === k || i.id === rawOrKey);
    },
    add(raw, { autoOpen = true } = {}) {
      const item = normalizeSlipItem(raw);
      if (!item) return false;
      const result = applySlipSelectionRule(state.items, item);
      state.ruleNotice = result.reason || '';
      if (!result.added) {
        if (autoOpen) state.open = true;
        emit();
        return false;
      }
      state.items = result.items;
      state.verifiedCombinedQuote = null;
      if (autoOpen) state.open = true;
      emit();
      return true;
    },
    toggle(raw, { autoOpen = true } = {}) {
      const item = normalizeSlipItem(raw);
      if (!item) return false;
      if (state.items.some(i => i.slipKey === item.slipKey)) {
        state.items = state.items.filter(i => i.slipKey !== item.slipKey);
        state.verifiedCombinedQuote = null;
        state.ruleNotice = '';
        emit();
        return false;
      }
      const result = applySlipSelectionRule(state.items, item);
      state.ruleNotice = result.reason || '';
      if (!result.added) {
        if (autoOpen) state.open = true;
        emit();
        return false;
      }
      state.items = result.items;
      state.verifiedCombinedQuote = null;
      if (autoOpen) state.open = true;
      emit();
      return true;
    },
    remove(slipKeyOrId) {
      const before = state.items.length;
      state.items = state.items.filter(i => i.slipKey !== slipKeyOrId && i.id !== slipKeyOrId);
      state.verifiedCombinedQuote = null;
      state.ruleNotice = '';
      if (state.items.length !== before) emit();
    },
    clear() {
      state.items = [];
      state.verifiedCombinedQuote = null;
      state.ruleNotice = '';
      emit();
    },
    setVerifiedCombinedQuote(quote) {
      const q = Number(quote);
      state.verifiedCombinedQuote = Number.isFinite(q) && q > 1.001 && q <= 1000 ? Math.round(q * 100) / 100 : null;
      emit();
    },
    setOpen(nextOpen) {
      state.open = Boolean(nextOpen);
      emit();
    },
    toggleOpen() {
      state.open = !state.open;
      emit();
    },
    setDestination(val) {
      if (!VALID_DESTINATIONS.includes(val)) return;
      state.destination = val;
      if (val !== 'pro') state.stakeMethod = 'units';
      writeStoredSlip(state);
      listeners.forEach(fn => fn(state));
    },
    setStakeMethod(val) {
      if (!VALID_STAKE_METHODS.includes(val)) return;
      state.stakeMethod = val;
      writeStoredSlip(state);
      listeners.forEach(fn => fn(state));
    },
    setSelectedSlot(slotNum) {
      const n = Number(slotNum);
      if (!Number.isInteger(n) || n < 1 || n > MAX_USER_STAGE_SLOTS) return;
      state.selectedSlot = n;
      writeStoredSlip(state);
      listeners.forEach(fn => fn(state));
    },
    async finalizeToSlot(slotNum, stageOptions = {}) {
      const ledgerAdapter =
        stageOptions.ledgerAdapter !== undefined
          ? stageOptions.ledgerAdapter
          : (typeof window !== 'undefined' ? window.CKPlayCoinLedger || null : null);
      const targetSlot = slotNum ?? state.selectedSlot;
      const curSlotObj = (Array.isArray(state.slots) ? state.slots : createDefaultUserSlots())[Number(targetSlot) - 1];
      const expectedVersion =
        stageOptions.expectedVersion !== undefined
          ? stageOptions.expectedVersion
          : (Number(curSlotObj?.version) || 0);
      const res = await replaceUserParticipationSlot(
        state.slots,
        targetSlot,
        {
          items: state.items,
          destination: state.destination,
          stakeMethod: state.stakeMethod,
          verifiedCombinedQuote: stageOptions.verifiedCombinedQuote ?? state.verifiedCombinedQuote,
          funded: true,
          ...stageOptions,
        },
        {
          ledgerAdapter,
          expectedVersion,
          idempotencyKey: stageOptions.idempotencyKey || null,
          timeoutMs: stageOptions.timeoutMs,
        }
      );
      if (res.ok && res.receiptId) {
        state.slots = res.slots;
        emit();
      }
      return res;
    },
    setUnits(val) {
      const n = Number(val);
      state.units = Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 1;
      writeStoredSlip(state);
      listeners.forEach(fn => fn(state));
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };

  singleton = controller;
  ensureFableAltAndFollowUi(controller);
  return controller;
}

export function mountGlobalCourtKingsSlip() {
  if (typeof document === 'undefined') return null;
  const ctrl = getCourtKingsSlipController();
  if (document.getElementById('ck-global-slip-host')) return ctrl;

  const host = document.createElement('aside');
  host.id = 'ck-global-slip-host';
  host.className = 'cks-slip-host';
  host.setAttribute('aria-label', 'Court Kings Bet Slip');
  document.body.appendChild(host);

  let acceptBusy = false;
  let acceptMessage = '';

  const computeActiveStake = state => {
    const { items, destination, units, stakeMethod, verifiedCombinedQuote } = state;
    const isPersonalOnly = destination === 'pro';
    const { unit: unitValue, bankroll: estBankroll } = readUnitValue();
    const maxUnitStake = unitValue ? Math.round(unitValue * 5 * 100) / 100 : null;
    const halfKellyEval = computeSlipSimulatedKelly({
      items,
      destination,
      mode: 'half',
      bankroll: estBankroll,
      maxStakeCoins: maxUnitStake,
      verifiedCombinedQuote,
    });
    const fullKellyEval = computeSlipSimulatedKelly({
      items,
      destination,
      mode: 'full',
      bankroll: estBankroll,
      maxStakeCoins: maxUnitStake,
      verifiedCombinedQuote,
    });
    const activeStakeMethod =
      isPersonalOnly && stakeMethod === 'half_kelly' && halfKellyEval.available
        ? 'half_kelly'
        : isPersonalOnly && stakeMethod === 'full_kelly' && fullKellyEval.available
          ? 'full_kelly'
          : 'units';
    const rawFixedStake = unitValue ? Math.round(unitValue * units * 100) / 100 : null;
    const candidateStake =
      activeStakeMethod === 'half_kelly'
        ? halfKellyEval.stake
        : activeStakeMethod === 'full_kelly'
          ? fullKellyEval.stake
          : rawFixedStake;
    return { unitValue, estBankroll, halfKellyEval, fullKellyEval, activeStakeMethod, candidateStake };
  };

  const render = () => {
    const state = ctrl.getState();
    const { items, open, destination, units, selectedSlot, slots, ruleNotice, verifiedCombinedQuote } = state;
    const inMemberShell = Boolean(document.querySelector('.mb-top'));
    host.hidden = !inMemberShell;
    if (!inMemberShell) return;

    const isBeginner = getExperienceMode() === 'beginner';
    const isPersonalOnly = destination === 'pro';
    const isTwoLegAltStage = items.length === 2 && items.every(i => i.isQueenAltLine);
    const isSingleAltStaged = items.length === 1 && items[0]?.isQueenAltLine === true;

    const { halfKellyEval, fullKellyEval, activeStakeMethod, candidateStake } = computeActiveStake(state);
    const summary = computeSlipReviewSummary(items, candidateStake || 0, { verifiedCombinedQuote });
    const stakeInCoins = summary.fundedAllocationAllowed ? candidateStake : null;
    const activeSlotObj = (Array.isArray(slots) ? slots : createDefaultUserSlots())[selectedSlot - 1] || { slot: selectedSlot, status: 'open', locked: false };
    const slotEditable = !activeSlotObj.locked && !activeSlotObj.sharedCanonical;
    const canAccept = !acceptBusy && summary.fundedAllocationAllowed && slotEditable;

    host.classList.toggle('is-open', open);
    host.setAttribute('data-count', String(items.length));

    if (!open) {
      host.innerHTML = `
        <button
          type="button"
          class="cks-slip-fab"
          data-slip-act="open"
          data-testid="ck-slip-fab"
          aria-expanded="false"
          aria-label="Open Court Kings Bet Slip (${items.length} selections)"
        >
          <span class="cks-slip-fab-crown" aria-hidden="true">♛</span>
          <span>Bet Slip</span>
          <span class="cks-slip-count" data-testid="ck-slip-count">${items.length}</span>
        </button>
      `;
      return;
    }

    const acceptLabel = acceptBusy
      ? 'Verifying Ledger…'
      : isSingleAltStaged
        ? 'Add 2nd Alt Leg to Finalize'
        : summary.combinedQuoteUnavailable
          ? 'Combined Quote Required'
          : `Finalize in Slot ${selectedSlot}`;

    host.innerHTML = `
      <section
        class="cks-slip-drawer"
        role="region"
        aria-label="Court Kings Bet Slip"
        data-testid="ck-slip-drawer"
      >
        <header class="cks-slip-head">
          <div class="cks-slip-title">
            <span class="cks-slip-fab-crown" aria-hidden="true">♛</span>
            <strong>${isTwoLegAltStage ? '2-Leg Alt Stage' : 'Court Kings Slip'}</strong>
            <span class="cks-slip-count" data-testid="ck-slip-count">${items.length}</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            ${items.length ? `<button type="button" class="cks-slip-clear" data-slip-act="clear" data-testid="ck-slip-clear">Clear</button>` : ''}
            <button type="button" class="cks-slip-close" data-slip-act="close" data-testid="ck-slip-close" aria-label="Close Bet Slip">✕</button>
          </div>
        </header>

        <div class="cks-slip-body">
          ${ruleNotice ? `<p class="cks-slip-disclaimer" data-testid="ck-slip-rule-notice" style="margin:0 0 8px;color:#fde68a;font-weight:700;">${esc(ruleNotice)}</p>` : ''}
          ${isSingleAltStaged ? `<div data-testid="ck-slip-single-alt-notice" style="margin:0 0 8px;padding:5px 8px;border-radius:8px;background:rgba(245,158,11,0.14);border:1px solid rgba(251,191,36,0.45);color:#fde68a;font-size:0.73rem;font-weight:700;">1/2 ~30% Alternate Staged · Browse another player to add a 2nd distinct alternate leg before finalizing.</div>` : ''}
          ${isTwoLegAltStage ? `<div data-testid="ck-slip-two-leg-stage-badge" style="margin:0 0 8px;padding:5px 8px;border-radius:8px;background:rgba(16,185,129,0.16);border:1px solid rgba(52,211,153,0.45);color:#a7f3d0;font-size:0.74rem;font-weight:800;">Virtual Challenge Stage · 2 Distinct ~30% Alternate Legs</div>` : ''}
          ${!items.length ? `
            <div class="cks-slip-empty" data-testid="ck-slip-empty">
              <p style="margin:0 0 4px;font-weight:700;color:var(--cks-text, #f5f7fc);">Your Court Kings slip is empty.</p>
              <p style="margin:0;font-size:0.82rem;color:var(--cks-muted, #9da5ba);">Finalize 1 regular prop, or stage 2 distinct ~30% alternate lines across players.</p>
            </div>
          ` : `
            <ul class="cks-slip-list" data-testid="ck-slip-items">
              ${items
                .map(item => {
                  const marketText = isBeginner
                    ? beginnerMarketLabel(item.market, item.marketLabel)
                    : item.marketLabel;
                  const sideLabel = item.side === 'under' ? 'Under' : 'Over';
                  const vendorText = item.vendor || item.bookmaker || item.source || '';
                  let oddsBadge = '';
                  if (item.oddsStatus === 'verified') {
                    const priceStr = item.americanOdds
                      ? `${item.americanOdds} (${item.decimalOdds.toFixed(2)})`
                      : item.decimalOdds.toFixed(2);
                    oddsBadge = `<span class="cks-slip-odds is-verified" data-testid="ck-slip-odds">${esc(priceStr)}${vendorText ? ` · ${esc(vendorText)}` : ''}</span>`;
                  } else if (item.oddsStatus === 'stale') {
                    oddsBadge = `<span class="cks-slip-odds is-stale" data-testid="ck-slip-odds">Stale odds${item.decimalOdds ? ` (${item.decimalOdds.toFixed(2)})` : ''}</span>`;
                  } else {
                    oddsBadge = `<span class="cks-slip-odds is-missing" data-testid="ck-slip-odds">Missing odds</span>`;
                  }
                  const metaBits = [
                    item.isQueenAltLine ? `~${item.reductionPct ?? 30}% Alt` : 'Regular',
                    item.l10 && Number.isFinite(item.l10.decided) && item.l10.decided > 0
                      ? `L10: ${item.l10.hits}/${item.l10.decided}`
                      : null,
                    item.quoteId ? `Ref: ${item.quoteId}` : null,
                  ].filter(Boolean);
                  return `
                    <li class="cks-slip-item" data-testid="ck-slip-item" data-slip-key="${esc(item.slipKey)}" data-selection-kind="${esc(item.selectionKind)}">
                      <div class="cks-slip-item-top">
                        <div>
                          <div class="cks-slip-player">${esc(item.player)}${item.team ? ` <small>${esc(item.team)}</small>` : ''}</div>
                          ${item.game ? `<div class="cks-slip-game">${esc(item.game)}</div>` : ''}
                        </div>
                        <button
                          type="button"
                          class="cks-slip-remove"
                          data-slip-act="remove"
                          data-slip-key="${esc(item.slipKey)}"
                          data-testid="ck-slip-remove"
                          aria-label="Remove ${esc(item.player)}"
                        >Remove</button>
                      </div>
                      <div class="cks-slip-item-line">
                        <span>
                          <b class="${item.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${sideLabel} ${item.line}</b>
                          ${esc(marketText)}
                        </span>
                        ${oddsBadge}
                      </div>
                      ${metaBits.length ? `<div style="margin-top:3px;font-size:0.7rem;color:#94a3b8;">${esc(metaBits.join(' · '))}</div>` : ''}
                    </li>
                  `;
                })
                .join('')}
            </ul>
          `}
        </div>

        <footer class="cks-slip-foot">
          ${items.length ? `
            <div class="cks-slip-summary">
              <div class="cks-slip-sum-row">
                <span>${items.length === 1 ? 'Single verified odds' : `Combined (${items.length}-leg stage)`}</span>
                <strong data-testid="ck-slip-combined-odds">${
                  summary.combinedDecimalOdds !== null
                    ? `${summary.combinedDecimalOdds.toFixed(2)}x`
                    : summary.combinedQuoteUnavailable
                      ? 'Unavailable (no provider combo quote)'
                      : summary.staleCount > 0
                        ? 'Stale odds present'
                        : 'Awaiting verified odds'
                }</strong>
              </div>

              <div class="cks-slip-dest-row" role="group" aria-label="Add this slip to">
                <button type="button" class="cks-slip-dest-btn ${destination === 'pro' ? 'is-on' : ''}" data-slip-act="dest" data-dest="pro" data-testid="ck-slip-dest-pro">Personal</button>
                <button type="button" class="cks-slip-dest-btn ${destination === 'ladder' ? 'is-on' : ''}" data-slip-act="dest" data-dest="ladder" data-testid="ck-slip-dest-ladder">Ladder</button>
                <button type="button" class="cks-slip-dest-btn ${destination === 'both' ? 'is-on' : ''}" data-slip-act="dest" data-dest="both" data-testid="ck-slip-dest-both">Both</button>
              </div>

              <div data-testid="ck-slip-slot-picker" style="margin:6px 0;">
                <div style="font-size:0.71rem;color:#cbd5e1;margin-bottom:4px;">User Participation Slot (1–5 · atomic authoritative replace):</div>
                <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:4px;" role="group" aria-label="User participation slots">
                  ${(Array.isArray(slots) ? slots : createDefaultUserSlots())
                    .map(s => {
                      const tag = s.locked ? '🔒' : s.status === 'committed' ? '●' : '○';
                      return `<button type="button" class="cks-slip-dest-btn ${selectedSlot === s.slot ? 'is-on' : ''}" data-slip-act="slot" data-slot="${s.slot}" data-testid="ck-slip-slot-${s.slot}" aria-pressed="${selectedSlot === s.slot}" ${s.locked || s.sharedCanonical ? 'disabled' : ''} title="Slot ${s.slot}: ${esc(s.status)}">${tag} S${s.slot}</button>`;
                    })
                    .join('')}
                </div>
              </div>

              ${summary.combinedQuoteUnavailable ? `<p class="cks-slip-disclaimer" data-testid="ck-slip-combo-gate" style="color:#fca5a5;">Funded finalization requires an actual verified provider combined quote (correlated legs are never multiplied).</p>` : ''}

              ${isPersonalOnly ? `
                <div data-testid="ck-slip-stake-methods" style="margin:6px 0;">
                  <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;" role="group" aria-label="Simulated stake method">
                    <button type="button" class="cks-slip-dest-btn ${activeStakeMethod === 'units' ? 'is-on' : ''}" data-slip-act="stake-method" data-method="units" data-testid="ck-slip-method-units" aria-pressed="${activeStakeMethod === 'units'}">Units</button>
                    <button type="button" class="cks-slip-dest-btn ${activeStakeMethod === 'half_kelly' ? 'is-on' : ''}" data-slip-act="stake-method" data-method="half_kelly" data-testid="ck-slip-method-half-kelly" aria-pressed="${activeStakeMethod === 'half_kelly'}" ${halfKellyEval.available ? '' : 'disabled'} title="${esc(halfKellyEval.reason || 'Simulated Half Kelly')}">Half Kelly</button>
                    <button type="button" class="cks-slip-dest-btn ${activeStakeMethod === 'full_kelly' ? 'is-on' : ''}" data-slip-act="stake-method" data-method="full_kelly" data-testid="ck-slip-method-full-kelly" aria-pressed="${activeStakeMethod === 'full_kelly'}" ${fullKellyEval.available ? '' : 'disabled'} title="${esc(fullKellyEval.reason || 'Simulated Full Kelly')}">Full Kelly</button>
                  </div>
                  ${!halfKellyEval.available ? `<div style="margin-top:3px;font-size:0.68rem;color:#94a3b8;" data-testid="ck-slip-kelly-unavailable">${esc(halfKellyEval.reason)}</div>` : ''}
                </div>
              ` : ''}

              ${activeStakeMethod === 'units' ? `
                <label class="cks-slip-stake-row">
                  <span>Units (Play Coins)</span>
                  <input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value="${esc(units)}"
                    data-slip-act="units"
                    aria-label="Units to stake"
                  >
                </label>
              ` : ''}
              <div class="cks-slip-sum-row">
                <span>Funded Stake</span>
                <strong data-testid="ck-slip-stake-coins">${
                  isSingleAltStaged
                    ? 'Awaiting 2nd alternate leg'
                    : summary.combinedQuoteUnavailable
                      ? 'Unavailable (no combo quote)'
                      : stakeInCoins !== null
                        ? esc(formatCoins(stakeInCoins))
                        : 'Set your unit % in Settings first'
                }</strong>
              </div>
              <div class="cks-slip-sum-row">
                <span>Projected Return</span>
                <strong data-testid="ck-slip-est-return">${
                  summary.estimatedReturn !== null && summary.fundedAllocationAllowed
                    ? esc(formatCoins(summary.estimatedReturn))
                    : 'Unavailable'
                }</strong>
              </div>

              <button type="button" class="cks-btn cks-btn-primary cks-slip-accept" data-slip-act="accept" data-testid="ck-slip-accept" ${canAccept ? '' : 'disabled'}>
                ${esc(acceptLabel)}
              </button>
              ${acceptMessage ? `<p class="cks-slip-disclaimer" data-testid="ck-slip-accept-message">${esc(acceptMessage)}</p>` : ''}
            </div>
          ` : ''}
          <p class="cks-slip-disclaimer" data-testid="ck-slip-disclaimer">
            Virtual Play Coins only, no cash value · Authoritative ledger required · No synthetic parlay odds or real wagers.
          </p>
        </footer>
      </section>
    `;
  };

  host.addEventListener('click', async ev => {
    const btn = ev.target.closest('[data-slip-act]');
    if (!btn) return;
    const act = btn.dataset.slipAct;
    if (act === 'open') ctrl.setOpen(true);
    else if (act === 'close') ctrl.setOpen(false);
    else if (act === 'clear') {
      ctrl.clear();
      acceptMessage = '';
    } else if (act === 'remove') ctrl.remove(btn.dataset.slipKey);
    else if (act === 'dest') {
      acceptMessage = '';
      ctrl.setDestination(btn.dataset.dest);
    } else if (act === 'slot') {
      acceptMessage = '';
      ctrl.setSelectedSlot(btn.dataset.slot);
    } else if (act === 'stake-method') {
      acceptMessage = '';
      ctrl.setStakeMethod(btn.dataset.method);
    } else if (act === 'accept') {
      if (acceptBusy) return;
      const state = ctrl.getState();
      if (!state.items.length) return;
      const { activeStakeMethod, candidateStake } = computeActiveStake(state);
      acceptBusy = true;
      acceptMessage = '';
      render();
      try {
        const res = await ctrl.finalizeToSlot(state.selectedSlot, {
          funded: true,
          stakeCoins: candidateStake,
          stakeMethod: activeStakeMethod,
          verifiedCombinedQuote: state.verifiedCombinedQuote,
        });
        acceptBusy = false;
        if (!res.ok) {
          acceptMessage = res.error;
        } else {
          acceptMessage = res.deduped
            ? `Already committed in Slot ${res.slot} (v${res.version} · Receipt ${res.receiptId}) — no duplicate debit.`
            : `Committed in Slot ${res.slot} (v${res.version} · Receipt ${res.receiptId} · Debited ${res.acknowledgedDebitCoins.toFixed(2)} Play Coins).`;
        }
      } catch (err) {
        acceptBusy = false;
        acceptMessage = err?.message || 'Authoritative ledger commit failed — no coins debited.';
      }
      render();
    }
  });

  host.addEventListener('input', ev => {
    const inp = ev.target;
    if (inp?.dataset?.slipAct === 'units') {
      ctrl.setUnits(inp.value);
      const state = ctrl.getState();
      const { candidateStake } = computeActiveStake(state);
      const summary = computeSlipReviewSummary(state.items, candidateStake || 0, {
        verifiedCombinedQuote: state.verifiedCombinedQuote,
      });
      const stakeEl = host.querySelector('[data-testid="ck-slip-stake-coins"]');
      if (stakeEl) {
        stakeEl.textContent =
          state.items.length === 1 && state.items[0]?.isQueenAltLine
            ? 'Awaiting 2nd alternate leg'
            : summary.combinedQuoteUnavailable
              ? 'Unavailable (no combo quote)'
              : candidateStake !== null && summary.fundedAllocationAllowed
                ? formatCoins(candidateStake)
                : 'Set your unit % in Settings first';
      }
      const returnEl = host.querySelector('[data-testid="ck-slip-est-return"]');
      if (returnEl) {
        returnEl.textContent =
          summary.estimatedReturn !== null && summary.fundedAllocationAllowed
            ? formatCoins(summary.estimatedReturn)
            : 'Unavailable';
      }
    }
  });

  document.addEventListener('click', ev => {
    const legacyBtn = ev.target.closest('[data-testid="add-to-slip"]');
    if (!legacyBtn) return;
    const legAttr = String(legacyBtn.dataset.leg || '');
    const parts = legAttr.split('|');
    if (parts.length >= 5) {
      const card = legacyBtn.closest('article, tr, li, .rt-card, div');
      const playerName = card?.querySelector('h3, h4, b, strong')?.textContent?.trim() || parts[0];
      const oddsMatch = card?.textContent?.match(/@\s*([0-9]+\.[0-9]{1,2})|\b([1-9][0-9]*\.[0-9]{2})\b/);
      const parsedOdds = oddsMatch ? Number(oddsMatch[1] || oddsMatch[2]) : null;
      ctrl.toggle({
        player: playerName,
        game: parts[1],
        market: parts[2],
        marketLabel: parts[2],
        side: parts[3],
        line: Number(parts[4]),
        decimalOdds: parsedOdds,
      });
    }
  });

  ctrl.subscribe(render);
  window.addEventListener('ck:experience-mode', render);
  window.addEventListener('storage', render);
  const obs = new MutationObserver(() => {
    const hasShell = Boolean(document.querySelector('.mb-top'));
    if (host.hidden === hasShell) render();
  });
  obs.observe(document.body, { childList: true, subtree: true });

  render();
  return ctrl;
}
