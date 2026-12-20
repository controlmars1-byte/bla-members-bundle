import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLadderDaySlots } from "../site/gemini/ladder-days.mjs";

test("the ladder always returns Days 1–10 in order, without hidden or overflow slots", () => {
  const days = buildLadderDaySlots([{ day: 1, result: "WON" }, { day: 10, result: "PENDING" }]);
  assert.equal(days.length, 10);
  assert.deepEqual(days.map((row) => row.day), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(days[0].result, "WON");
  assert.equal(days[1].notPublished, true);
  assert.equal(days[9].result, "PENDING");
});

test("a settled Day 5 hit replaces a duplicate pending Day 5 card", () => {
  const days = buildLadderDaySlots([
    { day: 5, pendingSlot: true, result: "PENDING", legs: [{ player: "Dyson Daniels" }] },
    { day: 5, result: "HIT", outcome: "HIT", legs: [{ player: "Dyson Daniels" }] },
  ]);
  assert.equal(days.length, 10);
  assert.equal(days[4].day, 5);
  assert.equal(days[4].outcome, "HIT");
  assert.equal(days[4].result, "HIT");
});

test("member records without a valid ladder day are not guessed into a day slot", () => {
  const days = buildLadderDaySlots([{ player: "Example Player", result: "WON" }, { day: 11, result: "HIT" }]);
  assert.equal(days[0].notPublished, true);
  assert.equal(days[9].notPublished, true);
});
