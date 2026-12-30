// COURT KINGZ — Persistent Sportsbook-Style Bet Slip Drawer (Desktop Right Drawer / Mobile Compact Bottom Sheet)
// Review-only research slip: no bookmaker connection, login, deposits, or wager submission.
// Keeps filters, selections, and scroll position untouched across opening, closing, and tab navigation.

import { pairIssue, mediumFor, mediumId } from './prop-choices.mjs';
import { beginnerMarketLabel, getExperienceMode } from '../foundations/experience-mode.js';
import {
  ensureFableAltAndFollowUi,
  getRegisteredSlateProp,
  registerSlatePropsPayload,
  isRegisteredSlateStale,
} from './fable-alt-ui.mjs';

export const CK_SLIP_STORAGE_KEY = 'ck.sportsbook.slip.v1';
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
  const isMedium = isQueenAltLine && (raw.altTier === 'medium' || String(raw.id || '').includes(':m:'));
  const regAlt = isMedium ? mediumFor(regProp) : isQueenAltLine ? regProp?.queenAltLine : null;
  const changed = isMedium && (!regAlt || mediumId(regProp.id,regAlt) !== raw.id);

  const rawDec = raw.decimalOdds ?? raw.odds ?? regAlt?.decimalOdds ?? null;
  const decNum = rawDec !== null && rawDec !== '' ? Number(rawDec) : NaN;
  const hasVerifiedDecimal = Number.isFinite(decNum) && decNum > 1.001 && decNum <= 1000;
  const decimalOdds = hasVerifiedDecimal ? Math.round(decNum * 100) / 100 : null;

  let americanOdds = typeof raw.americanOdds === 'string' && raw.americanOdds.trim() ? raw.americanOdds.trim() : (regAlt?.americanOdds || null);
  if (!americanOdds && decimalOdds !== null) {
    const us = decimalOdds >= 2 ? Math.round((decimalOdds - 1) * 100) : -Math.round(100 / (decimalOdds - 1));
    americanOdds = us > 0 ? `+${us}` : String(us);
  }

  const oddsStale = Boolean(changed || raw.oddsStale === true || raw.stale === true || regAlt?.stale === true || isRegisteredSlateStale());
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
    ...(isMedium ? {altTier:'medium'} : {}),
    ...(raw.espnPlayerId ? {espnPlayerId:raw.espnPlayerId} : {}),
    ...(raw.espnGameId ? {espnGameId:raw.espnGameId} : {}),
    selectionKind: isQueenAltLine ? 'alt' : 'regular',
    calibratedProb: hasVerifiedCalibratedProb ? probNum : null,
    calibratedProbVerified: hasVerifiedCalibratedProb,
    oddsStale,
    oddsStatus, // 'verified' | 'stale' | 'missing'
    addedAt: typeof raw.addedAt === 'number' ? raw.addedAt : Date.now(),
  };
}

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

  // Regular and altered lines never share a slip. The clashing pick is refused, and nothing already chosen is lost.
  const others = list.filter((_, idx) => idx !== sameBaseIdx);
  if (incomingKind === 'regular' && others.some(i => i.isQueenAltLine)) {
    return { items: list, added: false, replaced: false, reason: "Can't add a regular line to an altered-line slip. Add one more ALT leg, or press Clear." };
  }
  if (incomingKind === 'alt' && others.some(i => !i.isQueenAltLine)) {
    return { items: list, added: false, replaced: false, reason: "Can't add an ALT line on top of a regular line. An ALT line needs another ALT line. Press Clear to start again." };
  }

  if (incomingKind === 'alt' && others.length === 1) {
    const reason = pairIssue(others[0],incomingItem);
    if (reason) return { items:list, added:false, replaced:false, reason };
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

  if (list.length >= 2) {
    return {
      items: list,
      added: false,
      replaced: false,
      reason: 'You already have 2 ALT legs. That is the most for one bet.',
    };
  }

  return { items: [incomingItem, ...list], added: true, replaced: false, reason: null };
}

export function computeSimulatedKellyStake({
  calibratedProb = null,
  calibratedProbVerified = false,
  decimalOdds = null,
  bankroll = null,
  mode = 'half',
} = {}) {
  const p = Number(calibratedProb);
  const d = Number(decimalOdds);
  const bal = Number(bankroll);
  if (calibratedProbVerified !== true || !Number.isFinite(p) || p <= 0 || p >= 1) {
    return { available: false, stake: null, fraction: null, reason: 'Validated calibrated probability unavailable.' };
  }
  if (!Number.isFinite(d) || d <= 1.001 || d > 1000) {
    return { available: false, stake: null, fraction: null, reason: 'Verified quoted odds unavailable.' };
  }
  if (!Number.isFinite(bal) || bal <= 0) {
    return { available: false, stake: null, fraction: null, reason: 'Virtual balance unavailable.' };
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
  const stake = Math.round(bal * cappedFraction * 100) / 100;
  return {
    available: stake > 0,
    mode: mode === 'full' ? 'full' : 'half',
    fraction: Math.round(cappedFraction * 10000) / 10000,
    edge: Math.round(edge * 10000) / 10000,
    stake,
    reason: null,
  };
}

export function computeSlipReviewSummary(items, planningStake = 10, { verifiedCombinedQuote = null } = {}) {
  const list = Array.isArray(items) ? items : [];
  const verifiedItems = list.filter(i => i.oddsStatus === 'verified' && typeof i.decimalOdds === 'number' && i.decimalOdds > 1);
  const missingCount = list.filter(i => i.oddsStatus === 'missing').length;
  const staleCount = list.filter(i => i.oddsStatus === 'stale').length;
  const allVerified = list.length > 0 && verifiedItems.length === list.length;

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
    combinedDecimalOdds,
    combinedQuoteUnavailable,
    planningStake: validStake,
    estimatedReturn,
  };
}

const VALID_DESTINATIONS = ['ladder', 'pro', 'both'];
const LADDER_START_COINS = [50, 100, 200];
const MAX_UNITS = { single: 2, pair: 2 };

// Owner rules, 25 Dec 2026: one regular line on its own, or exactly two altered lines together.
export function slipShape(items) {
  const list = Array.isArray(items) ? items : [];
  const alts = list.filter(i => i.isQueenAltLine).length;
  if (list.length === 1 && !alts) return { kind: 'single', maxUnits: MAX_UNITS.single, reason: null };
  if (list.length === 2 && alts === 2) {
    const reason = pairIssue(...list);
    return reason ? {kind:'invalid',maxUnits:0,reason} : { kind: 'pair', maxUnits: MAX_UNITS.pair, reason: null };
  }
  if (list.length === 1) return { kind: 'invalid', maxUnits: MAX_UNITS.pair, reason: 'You need to add one more leg (ALT leg).' };
  return { kind: 'invalid', maxUnits: 0, reason: list.length ? 'Pick one regular line, or two altered lines.' : 'Your slip is empty.' };
}

// Kelly choices: both sizes on two altered lines. On a single regular line, Half under $2.00 and Full as well under $1.69.
export const KELLY_SINGLE = { half: 2, full: 1.69 };
export function kellySizes(items) {
  const { kind } = slipShape(items);
  if (kind === 'pair') return ['half', 'full'];
  if (kind !== 'single' || items[0].oddsStatus !== 'verified') return [];
  return ['half', 'full'].filter(size => items[0].decimalOdds < KELLY_SINGLE[size]);
}

// What still has to be filled in before the pick can be saved. null means it is ready.
export function slipMissing({ items, destination, units, startCoins, ladderRunning = false }) {
  const shape = slipShape(items);
  if (shape.reason) return shape.reason;
  if (items.some(i => i.altTier === 'medium' && i.oddsStatus !== 'verified')) return 'Medium changed. Remove the old selection and pick an available line again.';
  if (destination !== 'pro' && !ladderRunning && !LADDER_START_COINS.includes(Number(startCoins))) return 'Choose 50, 100 or 200 coins for the Ladder.';
  if (destination !== 'ladder') {
    const price = buildProPick(items, units);
    if (price.error) return price.error;
    if (!(Number(units) > 0)) return 'Enter your Pro Bettor units.';
    if (Number(units) > shape.maxUnits) return `The most you can put on this is ${shape.maxUnits} units.`;
  }
  return null;
}

// Kelly from the member's own win chance and the verified price. It never goes over the unit limit, and no edge means no stake.
export function kellyUnits({ winPct, decimalOdds, mode, bankroll, unitValue, maxUnits }) {
  const chance = Number(winPct);
  if (!(chance > 0 && chance < 100)) return { units: null, note: 'Enter your own win chance, from 1 to 99.' };
  if (!(Number(unitValue) > 0)) return { units: null, note: 'Set your bankroll % in Profile first.' };
  const k = computeSimulatedKellyStake({ calibratedProb: chance / 100, calibratedProbVerified: true, decimalOdds, bankroll, mode });
  if (!k.available) return { units: null, note: k.fraction === 0 ? 'At this price your win chance has no edge, so Kelly says no bet.' : k.reason };
  const raw = k.stake / Number(unitValue), units = Math.floor(Math.min(raw, maxUnits) * 100 + 1e-9) / 100;
  if (!(units > 0)) return { units: null, note: 'Kelly says this stake is too small to place.' };
  return { units, note: raw > maxUnits ? `Kelly says more, but the limit is ${maxUnits} units.` : null };
}

// Saves the pick to the member's own ladder, starting that ladder first when they have none open.
export async function saveLadderPick({ get, post, ids, startCoins }) {
  const { run } = await get('ladder/personal?mode=member-game');
  const starting = !run || run.finished;
  if (starting && !LADDER_START_COINS.includes(Number(startCoins))) throw new Error('Choose 50, 100 or 200 coins to enter the Ladder.');
  if (starting) await post('ladder/personal', { mode: 'member-game', action: run ? 'reset' : 'start', startCoins });
  try { await post('ladder/personal', { mode: 'member-game', action: 'picks', ids, shared: true }); }
  finally { try { window.dispatchEvent(new Event('ck:coins-change')); } catch { /* not in a browser */ } }
  return starting ? `Your ladder started with ${startCoins} Play Coins, and your pick is saved at Level 1.` : `Saved to your ladder at Level ${run.level}.`;
}

// Two altered lines on Play Coins pay the two listed prices multiplied, the same way the ladder does (owner, 25 Dec 2026).
// It is worked out from both current prices, never guessed, and it is not a sportsbook quote.
export function pairPrice(items) {
  if (slipShape(items).kind !== 'pair' || items.some(i => i.oddsStatus !== 'verified')) return null;
  return Math.round(items[0].decimalOdds * items[1].decimalOdds * 100) / 100;
}

// Moved from Challenge Center (owner, 26 Dec 2026): show this only in the Bet Slip when two ALT legs combine under $1.27.
export const LADDER_HARD_RULE =
  'Hard rule: a single needs the regular line at minimum odds of $1.35, and a 2-leg parlay needs minimum combined odds of $1.27.';
export const LADDER_MIN_PARLAY_ODDS = 1.27;
export function pairHardRuleNotice(items) {
  const combined = pairPrice(items);
  return combined !== null && combined < LADDER_MIN_PARLAY_ODDS ? LADDER_HARD_RULE : null;
}
const slipSummary = (items, stake) => computeSlipReviewSummary(items, stake, { verifiedCombinedQuote: pairPrice(items) });

// Builds the Pro Bettor record, or says why it can't be saved. A price is never guessed.
export function buildProPick(items, units) {
  const { kind, reason } = slipShape(items);
  if (kind === 'invalid') return { error: `Pro Bettor needs a valid slip. ${reason}` };
  if (items.some(i => i.oddsStatus !== 'verified')) return { error: `Pro Bettor needs a current price for ${kind === 'pair' ? 'both picks' : 'this pick'}.` };
  if (kind === 'pair') return { pair: true, payload: null };
  const [i] = items;
  return { payload: { kind: 'single', player: i.player, market: i.marketLabel, side: i.side, line: i.line, game: i.game, odds: i.decimalOdds, stakeMode: 'units', stakeValue: units } };
}

// Members on the Coins ledger: the server prices the pick, takes the stake and settles it from the box score.
// The same key is sent again if the reply is lost, so a retry can never take the stake twice.
let proTry = null;
export async function saveProPick({ get, post, items, payload, units, onStake }) {
  const { pro } = await get('account/my-coins');
  const pair = items.length > 1, odds = pair ? pairPrice(items) : items[0].decimalOdds;
  if (!pro && pair) throw new Error('Choose your starting Coins in Settings first, then save two ALT lines.');
  if (!pro) { await post('props/picks', payload); return 'Saved to Pro Bettor.'; }
  const sig = JSON.stringify([items.map(i => i.id), odds, units]);
  if (proTry?.sig !== sig) proTry = { sig, key: `pro-${crypto.randomUUID()}` };
  const r = await post('account/pro-pick', { ...(pair ? { ids: items.map(i => i.id) } : { id: items[0].id }), odds, units, idempotencyKey: proTry.key });
  try { window.dispatchEvent(new Event('ck:coins-change')); } catch { /* not in a browser */ }
  proTry = null;
  onStake?.(r.nextStake);
  return `Saved to Pro Bettor: ${r.acknowledgedDebitCoins} Coins at ${r.pick.odds}. Balance ${r.balance} Coins.`;
}

// Saves to each chosen place and reports exactly what was and was not saved.
export async function saveSlip({ get, post, items, destination, units, startCoins, onStake, ladderRunning = false }) {
  const missing = slipMissing({ items, destination, units, startCoins, ladderRunning });
  if (missing) throw new Error(missing);
  const wantsLadder = destination !== 'pro', wantsPro = destination !== 'ladder';
  const pro = wantsPro ? buildProPick(items, units) : null;
  if (pro?.error) throw new Error(pro.error);
  const done = [];
  if (wantsLadder) done.push(await saveLadderPick({ get, post, ids: items.slice(0, 2).map(i => i.id), startCoins }));
  if (wantsPro) {
    try {
      done.push(await saveProPick({ get, post, items, payload: pro.payload, units, onStake }));
    } catch (e) {
      if (!wantsLadder) throw e;
      return { proFailed: true, message: `${done[0]} Pro Bettor was not saved: ${e.message}` };
    }
  }
  try { window.dispatchEvent(new Event('ck:bets-change')); } catch { /* not in a browser */ } // My Progress shows it straight away
  return { proFailed: false, message: done.join(' ') };
}

function readStoredSlip() {
  try {
    const raw = JSON.parse(localStorage.getItem(CK_SLIP_STORAGE_KEY) || 'null');
    if (Array.isArray(raw?.items)) {
      return {
        items: raw.items.map(normalizeSlipItem).filter(Boolean),
        destination: VALID_DESTINATIONS.includes(raw.destination) ? raw.destination : 'ladder',
        units: null, // chosen again for every pick
      };
    }
  } catch {}
  return { items: [], destination: 'ladder', units: null };
}

function writeStoredSlip(state) {
  try {
    localStorage.setItem(
      CK_SLIP_STORAGE_KEY,
      JSON.stringify({ items: state.items, destination: state.destination, units: state.units })
    );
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

function activeDisplayCurrency() {
  try {
    return localStorage.getItem('bla.currency') || localStorage.getItem('npb.currency') || 'USD';
  } catch {
    return 'USD';
  }
}

// Coins-per-unit set by the member on the welcome setup / settings page (stake-cap %).
// Read-only here: the slip only uses it to show stake/return, never to change it.
function readUnitValue() {
  try {
    const raw = JSON.parse(localStorage.getItem('ck.unit.value.v1') || 'null');
    const unit = Number(raw?.unit);
    if (Number.isFinite(unit) && unit > 0) return { unit, currency: raw?.currency || 'USD' };
  } catch {}
  return { unit: null, currency: 'USD' };
}

async function getJson(path) {
  const res = await fetch(`/api/${path}`, { credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data;
}

// The next stake is worked out from the balance the server just returned, so winnings and stakes always count.
function rememberUnit(unit) {
  if (!(Number(unit) > 0)) return;
  try { localStorage.setItem('ck.unit.value.v1', JSON.stringify({ unit: Number(unit), currency: readUnitValue().currency })); } catch {}
}

async function postJson(path, payload) {
  const res = await fetch(`/api/${path}`, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || data?.reason || `Request failed (${res.status})`);
  return data;
}

function formatMoneyAmount(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
  const cur = activeDisplayCurrency();
  const prefix = cur === 'AUD' ? 'A$' : cur === 'GBP' ? '£' : cur === 'EUR' ? '€' : cur === 'CAD' ? 'CA$' : cur === 'NZD' ? 'NZ$' : '$';
  return `${prefix}${amount.toFixed(2)} ${cur}`;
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
  };
  const listeners = new Set();

  const emit = () => {
    writeStoredSlip(state);
    writeStoredOpen(state.open);
    listeners.forEach(fn => fn(state));
    if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent('ck:slip-change', {
          detail: { count: state.items.length, open: state.open, items: state.items },
        })
      );
    }
  };

  // A refused pick opens the slip and says why, in red.
  const refuse = reason => {
    state.warning = reason || null;
    state.open = true;
    emit();
    return false;
  };

  const controller = {
    getState: () => state,
    reconcileSlate(slate) {
      if (!Array.isArray(slate?.props)) return;
      registerSlatePropsPayload(slate);
      let changed = false;
      state.items = state.items.map(i => {
        if (i.altTier !== 'medium') return i;
        const current = normalizeSlipItem({...i, oddsStale:false, stale:false});
        if (!current || i.oddsStatus === current.oddsStatus) return i;
        changed = true;
        return current;
      });
      if (changed) emit();
    },
    has(rawOrKey) {
      const k = typeof rawOrKey === 'string' ? rawOrKey : buildSlipSelectionKey(rawOrKey);
      if (rawOrKey?.altTier === 'medium') return state.items.some(i => i.id === rawOrKey.id);
      return state.items.some(i => i.slipKey === k || i.id === rawOrKey);
    },
    add(raw, { autoOpen = true } = {}) {
      const item = normalizeSlipItem(raw);
      if (!item) return false;
      if (item.altTier === 'medium' && item.oddsStatus !== 'verified') return refuse('Medium changed. Pick the current offer again.');
      const result = applySlipSelectionRule(state.items, item);
      if (!result.added) return refuse(result.reason);
      state.warning = null;
      state.items = result.items;
      if (autoOpen) state.open = true;
      emit();
      return true;
    },
    toggle(raw, { autoOpen = true } = {}) {
      const item = normalizeSlipItem(raw);
      if (!item) return false;
      if (state.items.some(i => i.slipKey === item.slipKey && (item.altTier !== 'medium' || i.id === item.id))) {
        state.items = state.items.filter(i => i.slipKey !== item.slipKey);
        state.warning = null;
        emit();
        return false;
      }
      if (item.altTier === 'medium' && item.oddsStatus !== 'verified') return refuse('Medium changed. Pick the current offer again.');
      const result = applySlipSelectionRule(state.items, item);
      if (!result.added) return refuse(result.reason);
      state.warning = null;
      state.items = result.items;
      if (autoOpen) state.open = true;
      emit();
      return true;
    },
    remove(slipKeyOrId) {
      const before = state.items.length;
      state.items = state.items.filter(i => i.slipKey !== slipKeyOrId && i.id !== slipKeyOrId);
      state.warning = null;
      if (state.items.length !== before) emit();
    },
    clear() {
      state.items = [];
      state.warning = null;
      state.units = null;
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
      writeStoredSlip(state);
      listeners.forEach(fn => fn(state));
    },
    setUnits(val) {
      const n = Number(val);
      state.units = Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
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
  let startCoins = null;
  let stakeMode = 'units';
  let kellyMode = 'half';
  let winPct = '';
  let kellyNote = '';
  let bankroll = null;
  const runKelly = async () => {
    const { items } = ctrl.getState();
    if (stakeMode !== 'kelly' || !kellySizes(items).length) return;
    if (!kellySizes(items).includes(kellyMode)) kellyMode = 'half';
    if (bankroll === null) {
      try { bankroll = Number((await getJson('account/my-coins')).balance) || 0; } catch { bankroll = null; }
    }
    const { unit: unitValue } = readUnitValue();
    const r = kellyUnits({ winPct, decimalOdds: slipSummary(items).combinedDecimalOdds, mode: kellyMode, bankroll, unitValue, maxUnits: slipShape(items).maxUnits });
    kellyNote = r.units ? `${kellyMode === 'full' ? 'Full' : 'Half'} Kelly: ${r.units} units.${r.note ? ' ' + r.note : ''}` : r.note;
    ctrl.setUnits(r.units);
  };

  // The member's own ladder. Coins are only asked for when entering, never when one is already running.
  let ladder = null, ladderAsked = 0;
  const ladderRunning = () => Boolean(ladder && !ladder.finished);
  const checkLadder = async (force = false) => {
    if (!force && Date.now() - ladderAsked < 30000) return;
    ladderAsked = Date.now();
    try { ladder = (await getJson('ladder/personal?mode=member-game')).run || null; } catch { return; }
    render();
  };

  let typing = false; // redrawing while someone types would throw them out of the box
  const render = () => {
    if (typing) return;
    const { items, open, destination, units, warning } = ctrl.getState();
    // Hide floating pill on login screen when member shell isn't mounted
    const inMemberShell = Boolean(document.querySelector('.mb-top'));
    host.hidden = !inMemberShell;
    if (!inMemberShell) return;

    const isBeginner = getExperienceMode() === 'beginner';
    const includesPro = destination === 'pro' || destination === 'both';
    const includesLadder = destination === 'ladder' || destination === 'both';
    const { unit: unitValue, currency: unitCurrency } = readUnitValue();
    const stakeInCoins = includesPro && unitValue && units ? Math.round(unitValue * units * 100) / 100 : null;
    const summary = slipSummary(items, stakeInCoins || 0);
    const shape = slipShape(items);
    const hardRule = pairHardRuleNotice(items);
    const sizes = kellySizes(items);
    const kelly = sizes.length > 0 && stakeMode === 'kelly';
    if (!sizes.includes(kellyMode)) kellyMode = 'half';
    if (open && items.length && includesLadder) checkLadder();
    const missing = slipMissing({ items, destination, units, startCoins, ladderRunning: ladderRunning() });
    const canAccept = !missing && !acceptBusy;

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

    host.innerHTML = `
      <section
        class="cks-slip-drawer"
        role="region"
        aria-label="Court Kings Bet Slip"
        data-testid="ck-slip-drawer"
      >
        <header class="cks-slip-head">
          ${items.length && includesPro && sizes.length ? `<button type="button" class="cks-kelly-badge" data-slip-act="stake-mode" data-mode="kelly" data-testid="ck-slip-kelly-badge">${shape.kind === 'pair' ? 'Kelly' : sizes.includes('full') ? 'Full Kelly' : 'Half Kelly'} Available</button>` : ''}
          <div class="cks-slip-title">
            <strong>Court Kings Slip</strong>
            <span class="cks-slip-count" data-testid="ck-slip-count">${items.length}</span>
          </div>
          <div style="display:flex;align-items:center;gap:6px;">
            ${items.length ? `<button type="button" class="cks-slip-clear" data-slip-act="clear" data-testid="ck-slip-clear">Clear</button>` : ''}
            <button type="button" class="cks-slip-close" data-slip-act="close" data-testid="ck-slip-close" aria-label="Close Bet Slip">✕</button>
          </div>
        </header>

        <div class="cks-slip-body">
          ${!items.length ? `
            <div class="cks-slip-empty" data-testid="ck-slip-empty">
              ${acceptMessage ? `<p class="cks-slip-done" role="status" data-testid="ck-slip-accept-message">✓ ${esc(acceptMessage)}</p>` : ''}
              <p style="margin:0;font-size:0.82rem;color:var(--cks-muted, #9da5ba);">Select <b>+ Add to Slip</b> on any player row or card to review lines and verified odds side-by-side while browsing.</p>
            </div>
          ` : `
            <ul class="cks-slip-list" data-testid="ck-slip-items">
              ${items
                .map(item => {
                  const marketText = isBeginner
                    ? beginnerMarketLabel(item.market, item.marketLabel)
                    : item.marketLabel;
                  const sideLabel = item.side === 'under' ? 'Under' : 'Over';
                  let oddsBadge = '';
                  if (item.oddsStatus === 'verified') {
                    const priceStr = item.americanOdds
                      ? `${item.americanOdds} (${item.decimalOdds.toFixed(2)})`
                      : item.decimalOdds.toFixed(2);
                    oddsBadge = `<span class="cks-slip-odds is-verified" data-testid="ck-slip-odds">${esc(priceStr)}${item.bookmaker ? ` · ${esc(item.bookmaker)}` : ''}</span>`;
                  } else if (item.oddsStatus === 'stale') {
                    oddsBadge = `<span class="cks-slip-odds is-stale" data-testid="ck-slip-odds">Stale odds${item.decimalOdds ? ` (${item.decimalOdds.toFixed(2)})` : ''}</span>`;
                  } else {
                    oddsBadge = `<span class="cks-slip-odds is-missing" data-testid="ck-slip-odds">Missing odds</span>`;
                  }
                  return `
                    <li class="cks-slip-item" data-testid="ck-slip-item" data-slip-key="${esc(item.slipKey)}">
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
                    </li>
                  `;
                })
                .join('')}
            </ul>
          `}
        </div>

        <footer class="cks-slip-foot"${items.length ? '' : ' style="display:none"'}>
          ${items.length ? `
            <div class="cks-slip-summary">
              <div class="cks-slip-sum-row">
                <span>${items.length === 1 ? 'Single verified odds' : shape.kind === 'pair' ? 'Both prices multiplied' : `Combined (${items.length} selections)`}</span>
                <strong data-testid="ck-slip-combined-odds">${
                  summary.combinedDecimalOdds !== null
                    ? `${summary.combinedDecimalOdds.toFixed(2)}x`
                    : summary.staleCount > 0
                      ? 'Stale odds present'
                      : 'Awaiting verified odds'
                }</strong>
              </div>
              ${hardRule ? `<p class="cks-slip-hard-rule" role="status" data-testid="ck-slip-hard-rule">${esc(hardRule)}</p>` : ''}

              <div class="cks-slip-dest-row" role="group" aria-label="Add this slip to">
                <button type="button" class="cks-slip-dest-btn ${destination === 'ladder' ? 'is-on' : ''}" data-slip-act="dest" data-dest="ladder" data-testid="ck-slip-dest-ladder">Ladder Challenge</button>
                <button type="button" class="cks-slip-dest-btn ${destination === 'pro' ? 'is-on' : ''}" data-slip-act="dest" data-dest="pro" data-testid="ck-slip-dest-pro">Pro Bettor</button>
                <button type="button" class="cks-slip-dest-btn ${destination === 'both' ? 'is-on' : ''}" data-slip-act="dest" data-dest="both" data-testid="ck-slip-dest-both">Both</button>
              </div>
              ${includesLadder && ladderRunning() ? `
                <p class="cks-slip-running" data-testid="ck-slip-ladder-running">Adds to your ladder at <b>Level ${esc(ladder.level)}</b>. ${ladder.paid === undefined && !ladder.lastPickDay ? `This first pick takes your ${esc(ladder.startCoins)} coins to enter.` : 'Your coins carry on.'}</p>
              ` : includesLadder ? `
                <p class="cks-slip-coin-label">Coins to enter the ladder</p>
                <div class="cks-slip-coin-boxes" role="group" aria-label="Coins to enter the ladder" data-testid="ck-slip-start-coins">
                  ${LADDER_START_COINS.map(c => `<button type="button" class="cks-slip-coin-box ${c === startCoins ? 'is-on' : ''}" data-slip-act="start-coin-pick" data-coins="${c}" aria-pressed="${c === startCoins}">$${c}</button>`).join('')}
                </div>
              ` : ''}

              ${includesPro ? `
                ${sizes.length ? `
                <div class="cks-slip-choice" role="group" aria-label="Pro Bettor stake">
                  <span>Pro Bettor stake</span>
                  <div class="cks-slip-dest-row">
                    <button type="button" class="cks-slip-dest-btn ${stakeMode === 'units' ? 'is-on' : ''}" data-slip-act="stake-mode" data-mode="units" aria-pressed="${stakeMode === 'units'}">Units</button>
                    <button type="button" class="cks-slip-dest-btn ${stakeMode === 'kelly' ? 'is-on' : ''}" data-slip-act="stake-mode" data-mode="kelly" aria-pressed="${stakeMode === 'kelly'}">Kelly stake</button>
                  </div>
                </div>
                ` : ''}
                ${kelly ? `
                  <div class="cks-slip-dest-row" role="group" aria-label="Kelly size">
                    ${sizes.map(size => `<button type="button" class="cks-slip-dest-btn ${kellyMode === size ? 'is-on' : ''}" data-slip-act="kelly" data-mode="${size}" aria-pressed="${kellyMode === size}">${size === 'full' ? 'Full' : 'Half'} Kelly</button>`).join('')}
                  </div>
                  <label class="cks-slip-stake-row">
                    <span>Your win chance %</span>
                    <input type="number" inputmode="decimal" min="1" max="99" step="1" value="${esc(winPct)}" data-slip-act="win-pct" aria-label="Your own win chance, percent">
                  </label>
                  <p class="cks-slip-disclaimer" data-testid="ck-slip-kelly">${esc(kellyNote || 'Kelly needs your own win chance. We never guess it for you.')}</p>
                ` : `
                  <label class="cks-slip-stake-row">
                    <span>Units (max ${shape.maxUnits})</span>
                    <input type="number" inputmode="decimal" min="0.1" max="${shape.maxUnits}" step="0.1" value="${units === null ? '' : esc(units)}" data-slip-act="units" aria-label="Units to stake, up to ${shape.maxUnits}">
                  </label>
                `}
                <div class="cks-slip-sum-row">
                  <span>Stake</span>
                  <strong data-testid="ck-slip-stake-coins">${
                    stakeInCoins !== null ? esc(formatCoins(stakeInCoins)) : unitValue ? '—' : 'Set your bankroll % in Profile first'
                  }</strong>
                </div>
                <div class="cks-slip-sum-row">
                  <span>Return</span>
                  <strong data-testid="ck-slip-est-return">${
                    summary.estimatedReturn !== null ? esc(formatCoins(summary.estimatedReturn)) : '—'
                  }</strong>
                </div>
              ` : ''}

              ${warning || shape.reason ? `<p class="cks-slip-warn" role="alert" data-testid="ck-slip-warning"><span aria-hidden="true">⚠</span> ${esc(warning || shape.reason)}</p>` : ''}
              <button type="button" class="cks-btn cks-btn-primary cks-slip-accept" data-slip-act="accept" data-testid="ck-slip-accept" ${canAccept ? '' : 'disabled'}>
                ${acceptBusy ? 'Adding…' : 'Accept bet'}
              </button>
              <p class="cks-slip-disclaimer cks-slip-missing" data-testid="ck-slip-missing" ${missing && !shape.reason && !acceptMessage ? '' : 'hidden'}>${esc(missing || '')}</p>
              ${acceptMessage ? `<p class="cks-slip-disclaimer" data-testid="ck-slip-accept-message">${esc(acceptMessage)}</p>` : ''}
            </div>
          ` : ''}
        </footer>
      </section>
    `;
  };

  host.addEventListener('click', ev => {
    const btn = ev.target.closest('[data-slip-act]');
    if (!btn) return;
    const act = btn.dataset.slipAct;
    if (act === 'open') ctrl.setOpen(true);
    else if (act === 'close') ctrl.setOpen(false);
    else if (act === 'clear') {
      ctrl.clear();
      acceptMessage = '';
    } else if (act === 'remove') ctrl.remove(btn.dataset.slipKey);
    else if (act === 'start-coin-pick') {
      startCoins = Number(btn.dataset.coins) || null;
      acceptMessage = '';
      render();
    } else if (act === 'dest') {
      acceptMessage = '';
      ctrl.setDestination(btn.dataset.dest);
    } else if (act === 'stake-mode') {
      stakeMode = btn.dataset.mode;
      kellyNote = '';
      acceptMessage = '';
      if (stakeMode === 'kelly' && kellySizes(ctrl.getState().items).includes('full') && btn.classList.contains('cks-kelly-badge') && ctrl.getState().items.length === 1) kellyMode = 'full';
      ctrl.setUnits(null);
      runKelly();
    } else if (act === 'kelly') {
      kellyMode = btn.dataset.mode;
      render();
      runKelly();
    } else if (act === 'accept') {
      if (acceptBusy) return;
      const { items, destination, units } = ctrl.getState();
      if (!items.length) return;
      if (slipMissing({ items, destination, units, startCoins, ladderRunning: ladderRunning() })) return;
      acceptBusy = true;
      acceptMessage = '';
      render();
      saveSlip({ get: getJson, post: postJson, items, destination, units, startCoins, ladderRunning: ladderRunning(), onStake: rememberUnit })
        .then(({ proFailed, message }) => {
          acceptBusy = false;
          acceptMessage = message;
          checkLadder(true);
          // The ladder part is already saved, so a retry must only send the Pro part.
          if (proFailed) ctrl.setDestination('pro');
          else { ctrl.clear(); startCoins = null; } // accepted bets leave the slip and live in My Bets
          render();
        })
        .catch(e => {
          acceptBusy = false;
          acceptMessage = e.message || 'Could not add this pick. Please try again.';
          render();
        });
    }
  });

  host.addEventListener('input', ev => {
    const inp = ev.target;
    if (inp?.dataset?.slipAct === 'win-pct') winPct = inp.value;
    if (inp?.dataset?.slipAct === 'units') {
      typing = true;
      ctrl.setUnits(inp.value);
      typing = false;
      const { items, destination, units: now } = ctrl.getState();
      const missing = slipMissing({ items, destination, units: now, startCoins, ladderRunning: ladderRunning() });
      const accept = host.querySelector('[data-testid="ck-slip-accept"]'), why = host.querySelector('[data-testid="ck-slip-missing"]');
      if (accept) accept.disabled = Boolean(missing) || acceptBusy;
      if (why) { why.textContent = missing || ''; why.hidden = !missing; }
      const { unit: unitValue } = readUnitValue();
      const units = Number(inp.value) || 0;
      const stakeInCoins = unitValue ? Math.round(unitValue * units * 100) / 100 : null;
      const summary = slipSummary(ctrl.getState().items, stakeInCoins || 0);
      const stakeEl = host.querySelector('[data-testid="ck-slip-stake-coins"]');
      if (stakeEl) stakeEl.textContent = stakeInCoins !== null ? formatCoins(stakeInCoins) : 'Set your bankroll % in Profile first';
      const returnEl = host.querySelector('[data-testid="ck-slip-est-return"]');
      if (returnEl) returnEl.textContent = summary.estimatedReturn !== null ? formatCoins(summary.estimatedReturn) : '—';
    }
  });

  host.addEventListener('change', ev => { if (ev.target?.dataset?.slipAct === 'win-pct') runKelly(); });

  // Also mirror any click on existing [data-testid="add-to-slip"] buttons in AI Watching / Today's props into Court Kings Slip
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
