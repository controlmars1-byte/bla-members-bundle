// Official Ai_Tiffany Rocket Ladder: Day 3 and Day 4 settled WON/HIT, Level 5, empty pending picks.
// Run: node --test tests/tiffany-ladder-level5.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import {
  CK_OFFICIAL_LADDER,
  ckOfficialLadderLevel,
  ckOfficialLadderView,
  ckOfficialRollover,
} from "../site/ladder-official.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

test("Day 3 and Day 4 are settled WON/HIT and the official ladder is Level 5", () => {
  const day3 = CK_OFFICIAL_LADDER.days.find((day) => day.day === 3);
  const day4 = CK_OFFICIAL_LADDER.days.find((day) => day.day === 4);
  assert.equal(day3.result, "WON");
  assert.equal(day3.statResult, "HIT");
  assert.equal(day3.note, "Wembanyama 50 PRA (40+ target), Castle 4 assists (4+ target). Confirmed HIT.");
  assert.equal(day4.result, "WON");
  assert.equal(day4.statResult, "HIT");
  assert.equal(day4.trackingOnly, false);

  const progress = ckOfficialLadderLevel();
  assert.equal(progress.done, 4);
  assert.equal(progress.level, 5);
  assert.equal(progress.tier, "Sixth Man");
  assert.equal(progress.progressPct, 50);

  const view = ckOfficialLadderView();
  assert.equal(view.level, 5);
  assert.equal(view.done, 4);
  assert.deepEqual(view.pendingPicks, []);
  assert.deepEqual(view.lastThreeProps.map((card) => card.day), [2, 3, 4]);
  assert.deepEqual(view.lastThreeProps.map((card) => card.result), ["WON", "WON", "WON"]);
  assert.equal(ckOfficialRollover().balance, 131.6);
  assert.equal(view.rolloverBalance, 131.6);
});

test("Bot tab keeps Tiffany last 3 props and drops the duplicate pending picks section", () => {
  const html = readFileSync(join(ROOT, "site/bot.html"), "utf8");
  const js = readFileSync(join(ROOT, "site/gemini/bot.js"), "utf8");
  assert.match(html, /Rocket Ladder Level 5/);
  assert.match(html, /Last 3 Ladder Props/);
  assert.match(html, /Two-Leg Parlay Unit Bet/);
  assert.match(html, /data-box="your-bot"/);
  assert.doesNotMatch(html, /Pending Picks/);
  assert.doesNotMatch(html, /tiffany-pending/);
  assert.doesNotMatch(js, /tiffany-pending/);
  assert.doesNotMatch(js, /pendingPicks/);
});
