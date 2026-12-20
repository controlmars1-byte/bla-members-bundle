import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CK_LADDER_JOIN_STAKES, ckLadderJoinToday, ckOfficialLadderCompound, ckOfficialLadderView } from "../site/ladder-official.mjs";

test("late joiners start at today's level with 50/100/150 coins and only grow from their join day", () => {
  assert.deepEqual([...CK_LADDER_JOIN_STAKES], [50, 100, 150]);
  const join = ckLadderJoinToday();
  assert.equal(join.joinDay, 6);
  assert.equal(join.joinLevel, 6);
  assert.deepEqual(join.stakes.map((s) => s.now), [50, 100, 150]);
  assert.equal(join.dayOneStarter.now, 205.3);
  assert.ok(join.stakes.every((s) => s.now < join.dayOneStarter.now), "a Day 1 starter is ahead of every entry joining today");
  assert.equal(ckOfficialLadderCompound(undefined, { fromDay: 5, stake: 150 }).stakeNow, 234);
  assert.equal(ckOfficialLadderCompound(undefined, { fromDay: 1 }).stakeNow, 205.3);
  assert.ok(ckOfficialLadderView().joinToday);
});

test("the late-join rule is shown in Settings and on the Challenge Center picker", () => {
  const settings = readFileSync(new URL("../site/foundations/settings.js", import.meta.url), "utf8");
  const cc = readFileSync(new URL("../site/challenge-center.html", import.meta.url), "utf8");
  assert.match(settings, /Joining a ladder late/);
  assert.match(cc, /data-ladder-join-compare/);
  assert.match(cc, /Joining late — the rule/);
});
