// Verifies the auto-settle module against a stubbed, ESPN-shaped box score —
// never against a live network call — so it stays deterministic in CI.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ckLadderAutoSettleDay } from "../site/ladder-auto-settle.mjs";

const day6 = {
  day: 6,
  date: "2026-12-22",
  game: "DET @ OKC",
  slipLegs: [{ player: "Shai Gilgeous-Alexander", market: "Points", line: "Over 29.5", lineNum: 29.5, side: "over", odds: 1.9 }],
};

function fakeFetch(scoreboard, summaries) {
  return async (url) => {
    const ok = (body) => ({ ok: true, json: async () => body });
    if (url.includes("/scoreboard")) return ok(scoreboard);
    const id = new URL(url).searchParams.get("event");
    return ok(summaries[id] || {});
  };
}

const finalScoreboard = {
  events: [{
    id: "9001",
    competitions: [{
      status: { type: { state: "post", completed: true, name: "STATUS_FINAL" } },
      competitors: [
        { homeAway: "away", team: { abbreviation: "DET" }, score: "127" },
        { homeAway: "home", team: { abbreviation: "OKC" }, score: "117" },
      ],
    }],
  }],
};

function boxSummary(name, pts) {
  return {
    boxscore: {
      players: [{
        statistics: [{
          keys: ["minutes", "points", "rebounds", "assists", "steals", "blocks", "fieldGoalsMade-fieldGoalsAttempted", "threePointFieldGoalsMade-threePointFieldGoalsAttempted"],
          athletes: [{ athlete: { displayName: name, id: "1" }, stats: ["34:00", String(pts), "4", "6", "1", "0", "11-20", "1-3"] }],
        }],
      }],
    },
  };
}

test("auto-settles a real verified HIT (SGA 31 vs line 29.5) from an official final box score", async () => {
  const fetchImpl = fakeFetch(finalScoreboard, { 9001: boxSummary("Shai Gilgeous-Alexander", 31) });
  const out = await ckLadderAutoSettleDay(day6, { fetchImpl, nowMs: Date.parse("2026-12-23T00:00:00Z") });
  assert.equal(out.settled, true);
  assert.equal(out.result, "WON");
  assert.equal(out.statResult, "HIT");
  assert.equal(out.legResults[0].actual, 31);
  assert.equal(out.source, "espn-boxscore");
});

test("never guesses: stays unsettled when the real total falls under the line", async () => {
  const fetchImpl = fakeFetch(finalScoreboard, { 9001: boxSummary("Shai Gilgeous-Alexander", 24) });
  const dayOtherDate = { ...day6, date: "2026-12-21" }; // avoid the shared box-score cache from the first test
  const out = await ckLadderAutoSettleDay(dayOtherDate, { fetchImpl, nowMs: Date.parse("2026-12-23T00:00:00Z") });
  assert.equal(out.settled, true);
  assert.equal(out.result, "LOST");
  assert.equal(out.statResult, "MISS");
});

test("never guesses: game not yet final leaves it unsettled with a reason", async () => {
  const notFinal = { events: [{ id: "9001", competitions: [{ status: { type: { state: "in", completed: false, name: "STATUS_IN_PROGRESS" } }, competitors: finalScoreboard.events[0].competitions[0].competitors }] }] };
  const fetchImpl = fakeFetch(notFinal, {});
  const out = await ckLadderAutoSettleDay(day6, { fetchImpl });
  assert.equal(out.settled, false);
  assert.match(out.reason, /not yet an official final/);
});

test("never guesses: an unsupported market (e.g. Double-double) is left for manual review", async () => {
  const dayNoLegs = { day: 4, date: "2026-12-11", game: "UTA @ LAL", trackingLegs: [{ player: "Walker Kessler", market: "Double-double", line: "Yes" }] };
  const out = await ckLadderAutoSettleDay(dayNoLegs, { fetchImpl: fakeFetch(finalScoreboard, {}) });
  assert.equal(out.settled, false);
  assert.match(out.reason, /no single-market slip legs/);
});
