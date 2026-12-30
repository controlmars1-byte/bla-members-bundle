// Phone layout: Bot/Leaderboard tables shrink on small screens and shared nav stays tappable.
// Run: node --test tests/mobile-layout.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("bot and leaderboard tables drop desktop min-widths on phones", () => {
  const bot = read("site/bot.html");
  const leaderboard = read("site/leaderboard.html");
  const landing = read("site/landing.html");
  const challenge = read("site/challenge-center.html");
  const emerald = read("site/gemini/ck-emerald.css");

  assert.match(bot, /table\.bot-board \{ width: 100%; border-collapse: collapse; min-width: 640px; \}/);
  assert.match(bot, /@media \(max-width: 720px\) \{[\s\S]*table\.bot-board \{ min-width: 0; width: 100%; \}/);
  assert.match(bot, /html \{ overflow-x: clip; \}/);

  assert.match(leaderboard, /min-w-\[680px\]/);
  assert.match(leaderboard, /@media \(max-width: 760px\) \{[\s\S]*\.full-lb-scroll table \{ min-width: 0 !important; width: 100%; \}/);

  assert.match(landing, /@media \(max-width: 640px\) \{[\s\S]*\[data-compact-leaderboard\] table \{ min-width: 0 !important; width: 100%; \}/);
  assert.doesNotMatch(challenge, /data-compact-leaderboard|Top 10 preview|View Full Leaderboard/);
  assert.match(challenge, /id="ladder-balls"/);
  assert.match(challenge, /Settled progress/);

  assert.match(emerald, /@media \(max-width: 900px\) \{[\s\S]*\.ck-nav-toggle \{[\s\S]*width: 44px;/);
  assert.match(emerald, /\[data-lb-board\] tr \{[\s\S]*display: grid;/);
  assert.match(emerald, /background: #070e0b;/);
  assert.match(emerald, /html \{\s*overflow-x: clip;\s*\}/);
});

test("mobile layout work does not rewrite the sign-in card", () => {
  const landing = read("site/landing.html");
  assert.match(landing, /<h1 data-acc-title>Sign In<\/h1>/);
  assert.match(landing, /Sign in with Whop/);
  assert.match(landing, /id="account"/);
});
