// COURT KINGZ AI — Pure Engine (Zero I/O)
// Powers 7-step onboarding, virtual coin tracking (non-custodial), 2%–5% conservative unit sizing,
// sportsbook alt-line enforcement, personalised Grok bot prompt generation, decision tracking,
// Challenge Center sync (Live 3PM Challenge & Rocket Ladder Challenge), and AI notifications.

// Entries saved before 24 Dec 2026 use the old name. They are shown under the new one and left as saved.
export const currentChallengeName = text => String(text ?? '').replace(/Rocket Ladder(?: Challenge)?/g, 'Ladder Challenge');

export const SPORTSBOOK_OPTIONS = Object.freeze([
  { id: 'sportsbet', label: 'Sportsbet', defaultAltLines: true },
  { id: 'ladbrokes', label: 'Ladbrokes', defaultAltLines: true },
  { id: 'pointsbet', label: 'PointsBet', defaultAltLines: true },
  { id: 'bet365', label: 'bet365', defaultAltLines: true },
  { id: 'tab', label: 'TAB', defaultAltLines: false },
  { id: 'draftkings', label: 'DraftKings', defaultAltLines: true },
  { id: 'fanduel', label: 'FanDuel', defaultAltLines: true },
  { id: 'other', label: 'Other Sportsbook', defaultAltLines: false },
]);

export const BANKROLL_EXAMPLE_ROWS = Object.freeze([
  { setting: 'Existing sportsbook deposit', amount: '$10,000' },
  { setting: 'COURT KINGZ starting balance', amount: '10,000 coins' },
  { setting: '2% virtual unit', amount: '200 coins' },
  { setting: '3% virtual unit', amount: '300 coins' },
  { setting: '4% virtual unit', amount: '400 coins' },
  { setting: '5% virtual unit', amount: '500 coins' },
]);

export const MIN_UNIT_PCT = 2;
export const MAX_UNIT_PCT = 5;

export const AI_HUB_DEFAULTS = Object.freeze({
  sportsbookId: 'sportsbet',
  sportsbookName: 'Sportsbet',
  supportsAltLines: true,
  betFormat: 'two_leg_alt_parlay', // 'two_leg_alt_parlay' | 'single_leg'
  referenceBankroll: 10000,
  startingCoins: 10000,
  hardBudgetCoins: 1500,
  unitPct: 2,
  mode: 'manual', // 'manual' | 'autopilot'
  connectLive3pm: true,
  connectRocketLadder: true,
  grokConnected: false,
  alertsEnabled: true,
  realMoneyApprovedIntegration: false,
  onboardingCompleted: false,
  updatedAt: null,
});

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function round1(val) {
  return Math.round(val * 10) / 10;
}

function round2(val) {
  return Math.round(val * 100) / 100;
}

export function calculateUnitCoins(bankrollCoins, unitPct) {
  const b = Number(bankrollCoins);
  const p = clamp(Number(unitPct) || MIN_UNIT_PCT, MIN_UNIT_PCT, MAX_UNIT_PCT);
  if (!Number.isFinite(b) || b <= 0) return 0;
  return round2((b * p) / 100);
}

/**
 * Normalizes a member's COURT KINGZ AI onboarding & Grok settings profile.
 * Enforces:
 * - Virtual coins strictly equal the private reference bankroll (tracking units only; non-custodial).
 * - Unit size strictly bounded between 2% and 5% of bankroll.
 * - If the member's sportsbook does NOT support alternate lines, betFormat is locked to 'single_leg' (AI Single-Leg Bets).
 * - Real-money execution stays locked off unless an approved sportsbook integration is explicitly verified.
 */
export function normalizeAiProfile(raw = {}) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const sbMatch = SPORTSBOOK_OPTIONS.find(s => s.id === input.sportsbookId) || SPORTSBOOK_OPTIONS[0];
  const sportsbookId = sbMatch.id;
  const sportsbookName =
    sportsbookId === 'other' && typeof input.sportsbookName === 'string' && input.sportsbookName.trim()
      ? input.sportsbookName.trim().slice(0, 60)
      : sbMatch.label;

  const supportsAltLines =
    typeof input.supportsAltLines === 'boolean' ? input.supportsAltLines : sbMatch.defaultAltLines;

  // Hard rule: sportsbooks without alternate lines MUST use AI Single-Leg Bets
  const requestedFormat = ['single_leg', 'both'].includes(input.betFormat) ? input.betFormat : 'two_leg_alt_parlay';
  const betFormat = supportsAltLines ? requestedFormat : 'single_leg';
  const betFormatLockedReason = supportsAltLines
    ? null
    : 'Your selected sportsbook does not support alternate lines, so AI Single-Leg Bets are required.';

  const rawBankroll = Number(input.referenceBankroll ?? input.startingCoins ?? AI_HUB_DEFAULTS.referenceBankroll);
  const referenceBankroll = Number.isFinite(rawBankroll) && rawBankroll >= 0 ? round2(rawBankroll) : AI_HUB_DEFAULTS.referenceBankroll;
  const startingCoins = referenceBankroll;

  const rawUnitPct = Number(input.unitPct ?? AI_HUB_DEFAULTS.unitPct);
  const unitPct = Number.isFinite(rawUnitPct) ? round1(clamp(rawUnitPct, MIN_UNIT_PCT, MAX_UNIT_PCT)) : MIN_UNIT_PCT;
  const unitCoins = calculateUnitCoins(startingCoins, unitPct);

  const rawBudget = Number(input.hardBudgetCoins ?? Math.round(startingCoins * 0.15));
  const hardBudgetCoins =
    Number.isFinite(rawBudget) && rawBudget >= 0
      ? startingCoins > 0
        ? Math.min(round2(rawBudget), startingCoins)
        : round2(rawBudget)
      : round2(startingCoins * 0.15);

  const mode = input.mode === 'autopilot' && betFormat !== 'both' ? 'autopilot' : 'manual';

  return {
    sportsbookId,
    sportsbookName,
    supportsAltLines,
    betFormat,
    betFormatLabel: betFormat === 'both' ? 'Both (Research only)' : betFormat === 'two_leg_alt_parlay' ? '2-Leg Alt-Line Parlays' : 'AI Single-Leg Bets',
    betFormatLockedReason,
    referenceBankroll,
    startingCoins,
    hardBudgetCoins,
    unitPct,
    unitCoins,
    mode,
    modeLabel: mode === 'autopilot' ? 'AI Autopilot (Simulated Competition)' : 'Manual Research',
    connectLive3pm: input.connectLive3pm !== false,
    connectRocketLadder: input.connectRocketLadder !== false,
    grokConnected: Boolean(input.grokConnected),
    alertsEnabled: input.alertsEnabled !== false,
    realMoneyApprovedIntegration: false, // Always requires explicit approved sportsbook integration + user confirmation
    onboardingCompleted: Boolean(input.onboardingCompleted),
    updatedAt: typeof input.updatedAt === 'string' ? input.updatedAt : null,
  };
}

/**
 * Generates a personalised, copy-ready Grok Research Assistant prompt wired to the member's
 * COURT KINGZ settings, unit size, sportsbook alt-line rule, Challenge Center, and safety guardrails.
 */
export function buildGrokAssistantPrompt(rawProfile, { memberName = 'Member', topProps = [], challengeStatus = null } = {}) {
  const p = normalizeAiProfile(rawProfile);
  if (p.betFormat === 'both') return 'Both is read-only. Choose one format for a virtual Play Coins educational review. No selection logging, coin commitments, automation, real-money activity or provider access.';
  const challenges = [];
  if (p.connectRocketLadder) challenges.push('Ladder Challenge');

  const topPropsLines = Array.isArray(topProps) && topProps.length
    ? topProps
        .slice(0, 5)
        .map(
          (r, i) =>
            `  ${i + 1}. ${r.player} (${r.team || 'NBA'}) — ${r.side === 'under' ? 'Under' : 'Over'} ${r.line} ${r.marketLabel || r.market} | Score ${Number(r.score || 0).toFixed(1)}${r.topGroup?.l5HitPct != null ? ` | L5 ${Math.round(r.topGroup.l5HitPct)}%` : ''}`
        )
        .join('\n')
    : '  - Pull live qualifying COURT KINGZ Top Props (2 greens from Matchup, Shot Zones and Pace + Score over 60).';

  const ladderLine = challengeStatus?.rocketLevel
    ? `Ladder Challenge: Level ${challengeStatus.rocketLevel}/10`
    : 'Ladder Challenge: 10 Days · 10 Levels · One Mission';

  return [
    `You are my personal COURT KINGZ AI sports analyst powered by Grok.`,
    `Research like a pro. Track every decision, monitor challenge progress, and relay clear alerts back to me.`,
    ``,
    `MEMBER PROFILE & BANKROLL (VIRTUAL COINS — TRACKING UNITS ONLY)`,
    `- Member: ${memberName || 'COURT KINGZ Member'}`,
    `- Independent Sportsbook: ${p.sportsbookName} (Alternate lines for 2-leg parlays: ${p.supportsAltLines ? 'YES' : 'NO'})`,
    `- Required Selection Format: ${p.betFormatLabel}${p.supportsAltLines ? '' : ' (MANDATORY because sportsbook does not support alternate lines)'}`,
    `- Private Reference Bankroll: ${p.startingCoins.toLocaleString('en-AU')} virtual coins (1 coin = $1 reference; COURT KINGZ does not hold or move funds)`,
    `- Conservative Unit Size: ${p.unitPct}% (${p.unitCoins.toLocaleString('en-AU')} virtual coins per unit)`,
    `- Hard Budget Limit: ${p.hardBudgetCoins.toLocaleString('en-AU')} virtual coins`,
    `- Active Mode: ${p.modeLabel}`,
    ``,
    `CONNECTED CHALLENGE CENTER`,
    `- Active Challenges: ${challenges.length ? challenges.join(' + ') : 'None selected'}`,
    `- ${ladderLine}`,
    ``,
    `CURRENT COURT KINGZ TOP PROPS (2 GREENS + SCORE OVER 60)`,
    topPropsLines,
    ``,
    `WORKFLOW & BACKGROUND ALERT RULES`,
    `1. Research using verified NBA statistics, DvP, Shot Zones, Last 5/Last 10 form, and game pace — never invent odds or stats.`,
    `2. Respect my ${p.betFormatLabel} rule and ${p.unitPct}% (${p.unitCoins} virtual coins) unit size. Never exceed my ${p.hardBudgetCoins} coin hard budget.`,
    `3. In ${p.modeLabel}, track every decision (player, market, line, unit coins, rationale, challenge tag) and relay concise alert updates for:`,
    `   - New qualifying Top Prop or Challenge entry`,
    `   - Unit sizing & hard-budget check`,
    `   - Ladder Challenge milestone updates`,
    `   - Official final confirmation (Hit / Miss / Push / Void)`,
    `4. Every hour, through my own signed-in session, check https://court-kingz.com/api/bot/alerts for new bets from the member I copy. Alert me straight away, get the same bet ready in my ${p.sportsbookName} bet slip, then tell me it is ready to check. Never press Place Bet or confirm it. I do that myself.`,
    ``,
    `MANDATORY SAFETY & COMPLIANCE GUARDRAILS`,
    `- NEVER ask for, accept, or store my sportsbook password or login credentials.`,
    `- Virtual coins are tracking units only — COURT KINGZ never holds or moves customer money.`,
    `- Any real-money bet placement requires an approved sportsbook integration, explicit limits, and my direct confirmation before submission.`,
  ].join('\n');
}

export function createGrokDecision(rawProfile, input = {}) {
  const p = normalizeAiProfile(rawProfile);
  if (p.betFormat === 'both') throw new Error('Both is research only; new decision tracking is unavailable.');
  const now = input.createdAt || new Date().toISOString();
  const unitCoins = typeof input.unitCoins === 'number' && Number.isFinite(input.unitCoins) && input.unitCoins > 0
    ? round2(input.unitCoins)
    : p.unitCoins;
  const odds = typeof input.decimalOdds === 'number' && Number.isFinite(input.decimalOdds) && input.decimalOdds > 1
    ? round2(input.decimalOdds)
    : null;
  const status = ['pending', 'hit', 'miss', 'push', 'void'].includes(input.status) ? input.status : 'pending';
  return {
    id: input.id || `dec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    title: String(input.title || 'COURT KINGZ AI Selection').slice(0, 140),
    challenge: input.challenge || 'Court Kings AI', // 'Live 3PM Challenge' | 'Ladder Challenge' | 'Court Kings AI'
    betFormat: p.betFormatLabel,
    mode: p.mode,
    unitPct: p.unitPct,
    unitCoins,
    decimalOdds: odds,
    status,
    source: input.source || 'Grok Bot',
    note: String(input.note || '').slice(0, 240),
  };
}

export function createAiNotification(input = {}) {
  const now = input.createdAt || new Date().toISOString();
  const severity = ['info', 'success', 'warning'].includes(input.severity) ? input.severity : 'info';
  return {
    id: input.id || `ntf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    title: String(input.title || 'COURT KINGZ AI Update').slice(0, 100),
    body: String(input.body || '').slice(0, 260),
    challenge: input.challenge || 'Court Kings AI',
    severity,
    read: Boolean(input.read),
  };
}

export function summarizeAiPerformance(rawProfile, decisions = []) {
  const p = normalizeAiProfile(rawProfile);
  const list = Array.isArray(decisions) ? decisions : [];

  let pending = 0;
  let hits = 0;
  let misses = 0;
  let pushes = 0;
  let voids = 0;
  let pendingCoins = 0;
  let netCoins = 0;
  let totalRisked = 0;
  let live3pmCount = 0;
  let rocketCount = 0;

  for (const d of list) {
    if (!d || typeof d !== 'object') continue;
    const coins = Number(d.unitCoins) || 0;
    const odds = Number(d.decimalOdds) > 1 ? Number(d.decimalOdds) : 1.9;
    if (d.challenge === 'Live 3PM Challenge') live3pmCount++;
    if (currentChallengeName(d.challenge) === 'Ladder Challenge') rocketCount++;

    if (d.status === 'pending') {
      pending++;
      pendingCoins += coins;
    } else if (d.status === 'hit') {
      hits++;
      totalRisked += coins;
      netCoins += coins * (odds - 1);
    } else if (d.status === 'miss') {
      misses++;
      totalRisked += coins;
      netCoins -= coins;
    } else if (d.status === 'push') {
      pushes++;
    } else if (d.status === 'void') {
      voids++;
    }
  }

  const decided = hits + misses;
  const hitRatePct = decided > 0 ? round1((hits / decided) * 100) : null;
  const currentCoins = round2(Math.max(0, p.startingCoins + netCoins));
  const budgetRemainingCoins = round2(Math.max(0, p.hardBudgetCoins - pendingCoins));

  return {
    startingCoins: p.startingCoins,
    currentCoins,
    netCoins: round2(netCoins),
    unitPct: p.unitPct,
    unitCoins: p.unitCoins,
    hardBudgetCoins: p.hardBudgetCoins,
    pendingCoins: round2(pendingCoins),
    budgetRemainingCoins,
    totalDecisions: list.length,
    pending,
    confirmed: hits + misses + pushes + voids,
    hits,
    misses,
    pushes,
    voids,
    decided,
    hitRatePct,
    roiPct: totalRisked > 0 ? round1((netCoins / totalRisked) * 100) : null,
    live3pmCount,
    rocketCount,
  };
}

/** Explicit per-review choice, never a decision, stake, acceptance or ledger mutation. */
export function describeBothReview(rawProfile, format) {
  const p = normalizeAiProfile(rawProfile);
  if (p.betFormat !== 'both' || !p.supportsAltLines) return null;
  if (format === 'single_leg') return 'Single-Leg: review one individual statistic in a virtual Play Coins example. No coins are committed.';
  if (format === 'two_leg_alt_parlay') return '2-Leg Alt: review two alternate-line statistics together in a virtual Play Coins example. No coins are committed.';
  return null;
}
