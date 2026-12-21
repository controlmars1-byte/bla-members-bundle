import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { welcomeEligible, welcomeSeen, markWelcomeSeen, sizingLine, connectPhoneHref, welcomePopupHtml, WELCOME_SEEN_KEY } from "../site/court-kings/welcome-popup.mjs";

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

test("popup offers TV Mode, Connect Phone and Skip; no QR, no settings saved", () => {
  const html = welcomePopupHtml({ bankroll: 500, unit: 10, isPhone: true });
  for (const t of ["TV Mode", "Connect Phone", "Skip for now", "is-sheet", "enter the code shown on your TV"]) assert.ok(html.includes(t), t);
  assert.doesNotMatch(html, /<img|<canvas|qr/i);
  assert.match(welcomePopupHtml({ bankroll: 500, unit: 10, isPhone: false }), /is-modal/);
});

test("settings keeps a permanent pairing shortcut", async () => {
  const html = await readFile(new URL("../site/settings.html", import.meta.url), "utf8");
  assert.match(html, /settings-tv-pairing[\s\S]*href="\/live\?tv=1"[\s\S]*href="\/tv-connect"/);
});
