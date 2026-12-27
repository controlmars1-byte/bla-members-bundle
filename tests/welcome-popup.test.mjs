import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { coinsPerUnit, reviewOnlyPrompt, normalizeAiPrompt, COIN_SETUP_MAX, UNIT_PCT_CHOICES, welcomeEligible, welcomeSeen, markWelcomeSeen, sizingLine, connectPhoneHref, welcomePopupHtml, WELCOME_SEEN_KEY } from "../site/court-kings/welcome-popup.mjs";

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test("shows once, only for new signed-in members", () => {
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: false, seen: false }), true);
  assert.equal(welcomeEligible({ guest: true, onboardingCompleted: false, seen: false }), false);
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: true, seen: false }), false);
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: false, seen: true }), false);
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: true, seen: false, setupDone: false }), true);
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: false, seen: false, setupDone: true }), false);
  const s = mem();
  assert.equal(welcomeSeen(s), false);
  markWelcomeSeen(s);
  assert.equal(welcomeSeen(s), true);
  assert.match(WELCOME_SEEN_KEY, /^ck\./, "ck.* keys are synced to the account");
});

test("read-only unit line: percentage and Coins per unit", () => {
  assert.match(sizingLine(500, 5), /1% of 500 play Coins = 5 play Coins per unit/);
  assert.match(sizingLine(500, 10), /2% of 500 play Coins = 10 play Coins per unit/);
  assert.equal(sizingLine(0, 5), "");
  assert.equal(sizingLine(500, NaN), "");
});

test("phone enters the TV code; desktop shows the TV page with the QR", () => {
  assert.equal(connectPhoneHref(true), "/tv-connect");
  assert.equal(connectPhoneHref(false), "/live?tv=1");
});

test("setup overlay asks for username, AI prompt, Play Coins bankroll, and 1-5% allocation", () => {
  const one = welcomePopupHtml({ isPhone: true });
  for (const t of ["Finish your setup", "data-wp-username", "data-wp-prompt", "AI prompt", "Starting bankroll in Play Coins", "100 to 10,000", "Bankroll percentage allocation", "2% recommended", "Save &amp; Start", "welcome-save", "is-sheet", "Play Coins only", "no cash value", "Profile, Settings, and AI"]) assert.ok(one.includes(t), t);
  for (const p of [1, 2, 3, 4, 5]) assert.ok(one.includes(`data-wp-pct="${p}"`), "pct " + p);
  assert.match(one, /data-wp-pct="2"[^>]*class="is-on"/);
  assert.equal((one.match(/data-act="welcome-save"/g) || []).length, 1);
  assert.doesNotMatch(one, /Skip for now|STEP \d OF|email|guaranteed|sure win|proven/i);
  assert.match(welcomePopupHtml({ isPhone: false }), /is-modal/);
  assert.doesNotMatch(one, /<img|<canvas|qr/i);
  assert.match(one, /<textarea[^>]*data-wp-prompt/);
  assert.doesNotMatch(one, /<textarea[^>]*readonly/);
  assert.equal(normalizeAiPrompt("short"), "");
  assert.ok(normalizeAiPrompt(reviewOnlyPrompt({ coins: 500, pct: 2 })).length >= 12);
});

test("settings keeps a permanent pairing shortcut", async () => {
  const html = await readFile(new URL("../site/settings.html", import.meta.url), "utf8");
  assert.match(html, /settings-tv-pairing[\s\S]*href="\/live\?tv=1"[\s\S]*href="\/tv-connect"/);
  assert.doesNotMatch(html, /data-testid="settings-saved-prompt"|data-testid="settings-saved-setup"/);
});

test("preview math with synthetic values: 1-5% of up to 10,000; nothing out of range", () => {
  assert.equal(COIN_SETUP_MAX, 10000);
  assert.deepEqual(UNIT_PCT_CHOICES, [1, 2, 3, 4, 5]);
  assert.equal(coinsPerUnit(500, 1), 5);
  assert.equal(coinsPerUnit(10000, 5), 500);
  assert.equal(coinsPerUnit(333, 3), 9.99);
  assert.equal(coinsPerUnit(10001, 2), null);
  assert.equal(coinsPerUnit(99, 2), null);
  assert.equal(coinsPerUnit(100, 3), 3);
  assert.equal(coinsPerUnit(0, 2), null);
  assert.equal(coinsPerUnit(500, 6), null);
});

test("prompt is review-only: no sportsbook, real money, logins or bet actions", () => {
  const t = reviewOnlyPrompt({ coins: 500, pct: 2 });
  assert.match(t, /10 Coins per unit/);
  assert.match(t, /Do not place, suggest placing, or automate any bet/);
  assert.match(t, /no real-world value/);
  assert.doesNotMatch(t, /sportsbook|deposit|wager with/i);
});

test("overlay loads setup state, saves through welcome-setup and stake-cap, and stays dismissed after completion", async () => {
  const board = await readFile(new URL("../site/court-kings/board.js", import.meta.url), "utf8");
  const css = await readFile(new URL("../site/court-kings/board.css", import.meta.url), "utf8");
  const setupJs = await readFile(new URL("../site/gemini/profile-setup.js", import.meta.url), "utf8");
  assert.match(board, /account\/welcome-setup/);
  assert.match(board, /account\/stake-cap/);
  assert.match(board, /aiPrompt: prompt/);
  assert.match(board, /welcomeSetupDone = true/);
  assert.match(css, /backdrop-filter:blur\(16px\)/);
  assert.match(css, /cks-wp-setup/);
  assert.match(setupJs, /setup\.done !== true/);
  const profile = await readFile(new URL("../site/profile.html", import.meta.url), "utf8");
  const ai = await readFile(new URL("../site/court-kings/ai-hub-ui.js", import.meta.url), "utf8");
  assert.match(profile, /data-testid="profile-saved-prompt"/);
  assert.match(ai, /data-testid="ckai-saved-prompt"/);
});

test("Prompt 1 (one source) is the owner's exact wording", async () => {
  const { reviewOnlyPrompt: r } = await import("../site/court-kings/welcome-popup.mjs");
  assert.equal(r({ coins: 500, pct: 2, mode: "one" }), "Act as my COURT KINGZ NBA research assistant. Use my selected authorized NBA statistics provider. Follow the current COURT KINGZ site rules, verify player availability, matchup, minutes, pace and recent performance, and explain your findings in plain English. Never invent missing data. Use virtual Play Coins only and leave every game decision to me.");
});

test("Prompt 2 (several sources) is the owner's exact wording and is the default in the popup", async () => {
  const want = "Act as my COURT KINGZ NBA research assistant. Cross-check publicly available or authorized basketball statistics from multiple providers. Compare their data, flag discrepancies and explain the evidence behind each finding. Follow the current COURT KINGZ site rules. Never fabricate statistics or automate real-money wagering. Use virtual Play Coins only.";
  assert.equal(reviewOnlyPrompt({ coins: 500, pct: 2, mode: "many" }), want);
  assert.ok(welcomePopupHtml({ isPhone: false }).includes(want));
});
