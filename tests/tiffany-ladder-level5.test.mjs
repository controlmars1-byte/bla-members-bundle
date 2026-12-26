// Official Ai_Tiffany Ladder Challenge: Day 3 and Day 4 settled WON/HIT, Level 5,
// and Day 5 pending single Dyson Daniels 8+ Rebounds at 1.56.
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

test("Day 3 and Day 4 are settled WON/HIT and the official ladder is Level 7", () => {
  const day3 = CK_OFFICIAL_LADDER.days.find((day) => day.day === 3);
  const day4 = CK_OFFICIAL_LADDER.days.find((day) => day.day === 4);
  const day5 = CK_OFFICIAL_LADDER.days.find((day) => day.day === 5);
  assert.equal(day3.result, "WON");
  assert.equal(day3.statResult, "HIT");
  assert.equal(day3.note, "Wembanyama 50 PRA (40+ target), Castle 4 assists (4+ target). Confirmed HIT.");
  assert.equal(day4.result, "WON");
  assert.equal(day4.statResult, "HIT");
  assert.equal(day4.trackingOnly, false);
  assert.equal(day5.result, "WON");
  assert.equal(day5.statResult, "HIT");
  assert.equal(day5.slipLegs[0].player, "Dyson Daniels");
  assert.equal(day5.odds, 1.56);
  assert.equal(day5.slipLegs[0].line, "8+");

  const progress = ckOfficialLadderLevel();
  assert.equal(progress.done, 6);
  assert.equal(progress.level, 7);
  assert.equal(progress.tier, "Franchise");
  assert.equal(progress.progressPct, 70);

  const view = ckOfficialLadderView();
  assert.equal(view.level, 7);
  assert.equal(view.done, 6);
  assert.equal(view.compound.multiplier, 7.8);
  assert.deepEqual(view.compound.missingDays, [3, 4]);
  assert.equal(view.pendingPicks.length, 1);
  assert.equal(view.pendingPicks[0].outcome, "PENDING");
  assert.equal(view.pendingPicks[0].day, 7);
  assert.equal(view.lastThreeProps[0].day, 7);
  assert.equal(view.lastThreeProps[0].outcome, "PENDING");
  assert.equal(view.lastThreeProps.length, 4);
  assert.deepEqual(view.lastThreeProps.map((card) => card.day), [7, 6, 5, 4]);
  assert.ok(view.lastThreeProps.slice(1).every((card) => card.outcome === "HIT" && card.result === "HIT"));
  assert.doesNotMatch(JSON.stringify(view.lastThreeProps.map((card) => [card.outcome, card.result])), /WON/);
  assert.equal(view.lastThreeProps[1].legs[0].player, "Shai Gilgeous-Alexander");
  assert.equal(view.lastThreeProps[2].legs[0].player, "Dyson Daniels");
  assert.equal(view.lastThreeProps[3].legs[0].player, "Walker Kessler");
  assert.equal(view.betHistory.length, 7);
  assert.equal(view.resultedBets[0].legs[0].player, "Neemias Queta");
  assert.equal(ckOfficialRollover().balance, 390.07);
  assert.equal(view.rolloverBalance, 390.07);
});

test("Bot tab keeps Tiffany Ladder Challenge props and drops the duplicate pending picks section", () => {
  const html = readFileSync(join(ROOT, "site/bot.html"), "utf8");
  const js = readFileSync(join(ROOT, "site/gemini/bot.js"), "utf8");
  assert.doesNotMatch(html, /Current AI Level/);
  assert.match(html, /id="list-tiffany"/);
  assert.doesNotMatch(html, /Last 3 Ladder Props/);
  assert.doesNotMatch(html, /Two-Leg Parlay Unit Bet/);
  assert.doesNotMatch(html, /data-box="your-bot"/);
  assert.match(html, /data-box="ai-tiffany"/);
  assert.match(html, /Ladder Challenge Leaderboard/);
  assert.doesNotMatch(html, /Pending Picks/);
  assert.doesNotMatch(html, /tiffany-pending/);
  assert.doesNotMatch(js, /tiffany-pending/);
  assert.doesNotMatch(js, /pendingPicks/);
});
