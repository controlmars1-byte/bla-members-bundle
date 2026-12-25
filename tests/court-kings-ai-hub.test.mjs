import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BANKROLL_EXAMPLE_ROWS,
  buildGrokAssistantPrompt,
  calculateUnitCoins,
  createAiNotification,
  createGrokDecision,
  describeBothReview,
  normalizeAiProfile,
  summarizeAiPerformance,
} from '../site/court-kings/ai-hub.mjs';

test('Step 1 Alt-Line Enforcement: sportsbooks without alternate lines automatically lock to AI Single-Leg Bets', () => {
  const noAlt = normalizeAiProfile({
    sportsbookId: 'tab',
    supportsAltLines: false,
    betFormat: 'two_leg_alt_parlay',
  });
  assert.equal(noAlt.supportsAltLines, false);
  assert.equal(noAlt.betFormat, 'single_leg');
  assert.equal(noAlt.betFormatLabel, 'AI Single-Leg Bets');
  assert.ok(noAlt.betFormatLockedReason);

  const withAlt = normalizeAiProfile({
    sportsbookId: 'sportsbet',
    supportsAltLines: true,
    betFormat: 'two_leg_alt_parlay',
  });
  assert.equal(withAlt.betFormat, 'two_leg_alt_parlay');
  assert.equal(withAlt.betFormatLabel, '2-Leg Alt-Line Parlays');
  assert.equal(withAlt.betFormatLockedReason, null);
});

test('Steps 2–4 Virtual Coins & 2%–5% Unit Math match $10,000 bankroll example and clamp conservative bounds', () => {
  assert.equal(BANKROLL_EXAMPLE_ROWS.length, 6);
  assert.equal(calculateUnitCoins(10000, 2), 200);
  assert.equal(calculateUnitCoins(10000, 3), 300);
  assert.equal(calculateUnitCoins(10000, 4), 400);
  assert.equal(calculateUnitCoins(10000, 5), 500);

  const tooLow = normalizeAiProfile({ referenceBankroll: 10000, unitPct: 0.5 });
  assert.equal(tooLow.unitPct, 2);
  assert.equal(tooLow.unitCoins, 200);

  const tooHigh = normalizeAiProfile({ referenceBankroll: 10000, unitPct: 15 });
  assert.equal(tooHigh.unitPct, 5);
  assert.equal(tooHigh.unitCoins, 500);
  assert.equal(tooHigh.realMoneyApprovedIntegration, false);
});

test('Step 6 Personalised Grok Prompt includes member settings, Challenge Center, and password-free safety guardrails', () => {
  const profile = normalizeAiProfile({
    sportsbookId: 'ladbrokes',
    supportsAltLines: false,
    referenceBankroll: 10000,
    unitPct: 3,
    hardBudgetCoins: 1200,
    mode: 'autopilot',
    connectLive3pm: true,
    connectRocketLadder: true,
  });

  const prompt = buildGrokAssistantPrompt(profile, {
    memberName: 'Tiffany',
    topProps: [{ player: 'Stephen Curry', team: 'GSW', side: 'over', line: 4.5, marketLabel: '3PM', score: 78.4, topGroup: { l5HitPct: 80 } }],
  });

  assert.match(prompt, /COURT KINGZ AI/);
  assert.match(prompt, /AI Single-Leg Bets/);
  assert.match(prompt, /3% \(300 virtual coins per unit\)/);
  assert.doesNotMatch(prompt, /Live 3PM Challenge/);
  assert.match(prompt, /Ladder Challenge/);
  assert.match(prompt, /NEVER ask for, accept, or store my sportsbook password/);
  assert.match(prompt, /approved sportsbook integration/);
  assert.match(prompt, /Stephen Curry/);
});

test('Step 7 Performance Summary tracks virtual coins, pending/confirmed decisions, hit rate, and Challenge counts', () => {
  const profile = normalizeAiProfile({ referenceBankroll: 10000, unitPct: 2, hardBudgetCoins: 1000 });
  const d1 = createGrokDecision(profile, { title: 'Curry Over 4.5 3PM', challenge: 'Live 3PM Challenge', decimalOdds: 2.0, status: 'hit' });
  const d2 = createGrokDecision(profile, { title: 'Jokic Over 27.5 PTS', challenge: 'Ladder Challenge', decimalOdds: 1.9, status: 'miss' });
  const d3 = createGrokDecision(profile, { title: 'Tatum Over 2.5 3PM', challenge: 'Live 3PM Challenge', decimalOdds: 1.85, status: 'pending' });
  const n1 = createAiNotification({ title: 'Grok Alert', body: 'Tracked decision', challenge: 'Live 3PM Challenge', severity: 'success' });

  assert.equal(n1.read, false);
  const perf = summarizeAiPerformance(profile, [d1, d2, d3]);
  assert.equal(perf.startingCoins, 10000);
  assert.equal(perf.currentCoins, 10000); // +200 from hit at 2.0, -200 from miss
  assert.equal(perf.pending, 1);
  assert.equal(perf.confirmed, 2);
  assert.equal(perf.hits, 1);
  assert.equal(perf.misses, 1);
  assert.equal(perf.hitRatePct, 50);
  assert.equal(perf.live3pmCount, 2);
  assert.equal(perf.rocketCount, 1);
  assert.equal(perf.budgetRemainingCoins, 800);
});

test('Both is a persisted research preference, requires an explicit supported review format, and cannot create decisions', () => {
  const both = normalizeAiProfile({ supportsAltLines: true, betFormat: 'both', mode: 'autopilot', referenceBankroll: 10000, hardBudgetCoins: 1000, unitPct: 2 });
  assert.equal(both.betFormat, 'both');
  assert.equal(both.mode, 'manual');
  assert.equal(both.hardBudgetCoins, 1000);
  assert.equal(both.unitCoins, 200);
  assert.equal(normalizeAiProfile(both).betFormat, 'both');
  assert.equal(normalizeAiProfile({ ...both, supportsAltLines: false }).betFormat, 'single_leg');
  assert.equal(describeBothReview(both, ''), null);
  assert.equal(describeBothReview(both, 'both'), null);
  assert.match(describeBothReview(both, 'single_leg'), /Single-Leg.*No coins are committed/);
  assert.match(describeBothReview(both, 'two_leg_alt_parlay'), /2-Leg Alt.*No coins are committed/);
  assert.equal(describeBothReview({ ...both, supportsAltLines: false }, 'two_leg_alt_parlay'), null);
  assert.throws(() => createGrokDecision(both, { betFormat: 'single_leg' }), /research only/);
  assert.match(buildGrokAssistantPrompt(both), /No selection logging, coin commitments, automation/);
  const old = createGrokDecision({ ...both, betFormat: 'single_leg' }, { id: 'old' });
  assert.equal(old.betFormat, 'AI Single-Leg Bets');
  assert.equal(summarizeAiPerformance(both, [old]).pendingCoins, 200);
});

test('Both UI allows only explicit review and cannot append or settle a local decision', async () => {
  const { mountCourtKingzAiHub, addAiDecision, settleAiDecision } = await import('../site/court-kings/ai-hub-ui.js');
  const old = createGrokDecision({ supportsAltLines: true, betFormat: 'single_leg' }, { id: 'old' });
  const storage = new Map([
    ['ck.ai.profile.v1', JSON.stringify({ supportsAltLines: true, betFormat: 'both' })],
    ['ck.ai.decisions.v1', JSON.stringify([old])],
  ]);
  const oldStorage = globalThis.localStorage, oldWindow = globalThis.window;
  globalThis.localStorage = { getItem: key => storage.get(key), setItem: (key, val) => storage.set(key, val) };
  globalThis.window = { addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
  const listeners = new Map();
  const container = { innerHTML: '', addEventListener: (name, fn) => listeners.set(name, fn), removeEventListener() {} };
  try {
    const before = storage.get('ck.ai.decisions.v1');
    let dispose = mountCourtKingzAiHub(container);
    assert.match(container.innerHTML, /data-val="both">Both/);
    assert.match(container.innerHTML, /Research only — no coin commitments/);
    assert.match(container.innerHTML, /Choose review format/);
    assert.doesNotMatch(container.innerHTML, /data-ckai-log-form|ckai-hero|data-ckai-input="sportsbookId"|ckai-track-step/);
    assert.match(container.innerHTML, /Six-Step Bot Setup/);
    listeners.get('change')({ target: { closest: selector => selector === '[data-ckai-review-format]' ? { value: 'single_leg' } : null } });
    assert.match(container.innerHTML, /Single-Leg: review one individual statistic/);
    assert.equal(addAiDecision({ title: 'No' }), null);
    assert.equal(settleAiDecision('old', 'hit'), null);
    assert.equal(storage.get('ck.ai.decisions.v1'), before);
    dispose();
  } finally {
    if (oldStorage === undefined) delete globalThis.localStorage; else globalThis.localStorage = oldStorage;
    if (oldWindow === undefined) delete globalThis.window; else globalThis.window = oldWindow;
  }
});
