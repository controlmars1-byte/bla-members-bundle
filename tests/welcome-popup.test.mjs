import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { coinsPerUnit, reviewOnlyPrompt, COIN_SETUP_MAX, UNIT_PCT_CHOICES, welcomeEligible, welcomeSeen, markWelcomeSeen, sizingLine, connectPhoneHref, welcomePopupHtml, WELCOME_SEEN_KEY } from "../site/court-kings/welcome-popup.mjs";

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };

test("shows once, only for new signed-in members", () => {
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: false, seen: false }), true);
  assert.equal(welcomeEligible({ guest: true, onboardingCompleted: false, seen: false }), false);
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: true, seen: false }), false);
  assert.equal(welcomeEligible({ guest: false, onboardingCompleted: false, seen: true }), false);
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

test("one compact screen: prompt + one/several sources, username, coins, unit % (2% recommended), one Save & Start", () => {
  const one = welcomePopupHtml({ isPhone: true });
  for (const t of ["Connect your AI", "Claude (our top pick)", "ChatGPT, MiniMax or Grok", "data-wp-mode=\"one\"", "Several sources · recommended", "data-wp-prompt", "Copy prompt", "data-wp-username", "100 to 10,000", "2% recommended", "Save &amp; Start", "welcome-save", "is-sheet", "Profile"]) assert.ok(one.includes(t), t);
  for (const p of [1, 2, 3, 4, 5]) assert.ok(one.includes(`data-wp-pct="${p}"`), "pct " + p);
  assert.match(one, /data-wp-pct="2" class="is-on"/);
  assert.equal((one.match(/data-act="welcome-save"/g) || []).length, 1);
  assert.doesNotMatch(one, /Skip for now|STEP \d OF|email/i);
  assert.match(welcomePopupHtml({ isPhone: false }), /is-modal/);
  assert.doesNotMatch(one, /<img|<canvas|qr/i);
  assert.match(reviewOnlyPrompt({ coins: 500, pct: 2, mode: "one" }), /ONE authorized/);
  assert.match(reviewOnlyPrompt({ coins: 500, pct: 2, mode: "many" }), /SEVERAL authorized/);
  assert.doesNotMatch(reviewOnlyPrompt({ coins: 500, pct: 2, mode: "many" }), /sportsbook|\bbanned?\b|deposit/i);
});

test("settings keeps a permanent pairing shortcut", async () => {
  const html = await readFile(new URL("../site/settings.html", import.meta.url), "utf8");
  assert.match(html, /settings-tv-pairing[\s\S]*href="\/live\?tv=1"[\s\S]*href="\/tv-connect"/);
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

test("popup preview saves nothing", async () => {
  const board = await readFile(new URL("../site/court-kings/board.js", import.meta.url), "utf8");
  const start = board.indexOf("function syncWelcomePopup"), end = board.indexOf("function closeWelcomePopup");
  assert.doesNotMatch(board.slice(start, end), /apiJson|fetch\(|setItem/);
});
