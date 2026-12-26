import { test } from "node:test";
import assert from "node:assert/strict";
import { memberTopics, refreshMemberAlerts } from "../site/assets/member-notification-topics.js";
const first = "2026-12-11T00:00:00.000Z";
const second = "2026-12-11T00:01:00.000Z";
const third = "2026-12-11T00:02:00.000Z";

test("all member categories are separate, default off and never replay content on opt-in", () => {
  assert.deepEqual(Object.keys(memberTopics), ["ai-watching","today-bets","rocket-challenge","tiffany-picks"]);
  const snapshots = {"ai-watching":["a"],"today-bets":["b"],"rocket-challenge":["c"]};
  assert.deepEqual(refreshMemberAlerts({}, {}, snapshots, first), {next:{},items:[],fresh:[]});
  const initial = refreshMemberAlerts({}, {"ai-watching":first}, snapshots, first);
  assert.deepEqual(Object.keys(initial.next), ["ai-watching"]);
  assert.equal(initial.fresh.length, 0);
  const delta = refreshMemberAlerts(initial.next, {"ai-watching":first}, {...snapshots,"ai-watching":["a","fresh","fresh"]}, second);
  assert.equal(delta.fresh.length, 1);
  assert.equal(delta.fresh[0].kind, "ai-watching");
  assert.ok(!JSON.stringify(delta.fresh).includes("fresh"));
  assert.equal(refreshMemberAlerts(delta.next, {"ai-watching":first}, {...snapshots,"ai-watching":["a","fresh"]}, third).fresh.length, 0);
});

test("switching off or re-enabling a topic keeps other subscriptions and discards old alerts", () => {
  const tracks = {"ai-watching":first,"today-bets":first,"rocket-challenge":first};
  const initial = refreshMemberAlerts({}, tracks, {"ai-watching":[],"today-bets":[],"rocket-challenge":[]}, first);
  const updated = refreshMemberAlerts(initial.next, tracks, {"ai-watching":["signal"],"today-bets":["pick"],"rocket-challenge":["day 1"]}, second);
  assert.equal(updated.fresh.length, 3);
  const later = {"today-bets":first,"rocket-challenge":third};
  const checked = refreshMemberAlerts(updated.next, later, {"ai-watching":["second signal"],"today-bets":["pick"],"rocket-challenge":["day 1","day 2"]}, third);
  assert.deepEqual(checked.items.map(x=>x.kind), ["today-bets"]);
});

test("a temporary unavailable source does not erase the baseline or invent new alerts", () => {
  const prefs = {"ai-watching":first};
  const initial=refreshMemberAlerts({},prefs,{"ai-watching":["one"]},first);
  const error=refreshMemberAlerts(initial.next,prefs,{},second);
  assert.deepEqual(error.next,initial.next);
  assert.equal(refreshMemberAlerts(error.next,prefs,{"ai-watching":["one"]},third).fresh.length,0);
});
