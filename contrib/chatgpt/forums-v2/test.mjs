import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(join(ROOT, "server.js"), "utf8");
const sandbox = {
  process: { env: {} },
  blaLine: (v, n = 200) => typeof v === "string" ? v.trim().slice(0, n) : "",
  blaText: (v, n = 200) => typeof v === "string" ? v.trim().replace(/[<>]/g, "").slice(0, n) : "",
  blaOdds: (v) => { const n = Number(v); return Number.isFinite(n) && n > 1 ? n : null; },
  blaR: (v, n = 2) => Number(Number(v).toFixed(n)),
  num2: (v) => { if (v === null || v === undefined || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; },
  safeEqStr: (a, b) => String(a) === String(b),
  K: { forum: "forum/v1" },
  console
};
const api = vm.runInNewContext(source + ";({f2Status,f2CanSee,f2CanInteract,f2ThreadModerationOut,f2SortForumThreads,f2LadderData,f2BotTokenValid})", sandbox);
const { f2Status, f2CanSee, f2CanInteract, f2ThreadModerationOut, f2SortForumThreads, f2LadderData, f2BotTokenValid } = api;

test("legacy forum posts without moderation metadata remain approved", () => {
  const legacy = { id: "t1", by: "member-a", likes: [], at: "2026-12-08T00:00:00Z" };
  assert.equal(f2Status(legacy), "approved");
  assert.equal(f2CanSee(legacy, "member-b", false), true);
  assert.equal(f2CanInteract(legacy), true);
});

test("pending posts are visible only to their author and admins", () => {
  const pending = { id: "t2", by: "member-a", moderationStatus: "pending" };
  assert.equal(f2CanSee(pending, "member-a", false), true);
  assert.equal(f2CanSee(pending, "member-b", false), false);
  assert.equal(f2CanSee(pending, "member-b", true), true);
  assert.equal(f2CanInteract(pending), false);
});

test("rejected posts stay private and rejection reason is private to author/admin", () => {
  const rejected = { id: "t3", by: "member-a", moderationStatus: "rejected", rejectionReason: "Please add a valid line." };
  assert.equal(f2CanSee(rejected, "member-b", false), false);
  assert.equal(f2ThreadModerationOut(rejected, "member-b", false).rejectionReason, undefined);
  assert.equal(f2ThreadModerationOut(rejected, "member-a", false).rejectionReason, "Please add a valid line.");
  assert.equal(f2ThreadModerationOut(rejected, "member-b", true).rejectionReason, "Please add a valid line.");
});

test("members can interact only after approval", () => {
  for (const status of ["pending", "rejected"]) {
    assert.equal(f2CanInteract({ moderationStatus: status }), false);
  }
  assert.equal(f2CanInteract({ moderationStatus: "approved" }), true);
});

test("Top sorting uses likes then newest; New sorting uses newest", () => {
  const rows = [
    { id: "old", moderationStatus: "approved", likes: ["a", "b"], at: "2026-12-01T00:00:00Z" },
    { id: "new", moderationStatus: "approved", likes: ["a"], at: "2026-12-08T00:00:00Z" },
    { id: "top", moderationStatus: "approved", likes: ["a", "b", "c"], at: "2026-12-02T00:00:00Z" }
  ];
  assert.deepEqual(Array.from(f2SortForumThreads(rows, null, false).threads, x => x.id), ["top", "old", "new"]);
  assert.deepEqual(Array.from(f2SortForumThreads(rows, "new", false).threads, x => x.id), ["new", "top", "old"]);
  assert.equal(f2SortForumThreads(rows, null, false).sort, "top");
});

test("Ladder forum form validates and normalizes display-only custom picks", () => {
  const good = f2LadderData({ player: "Example Player", market: "Points", side: "over", line: "24.5", odds: "1.91", level: "3", game: "Example vs Example" });
  assert.equal(good.error, undefined);
  assert.equal(good.data.level, 3);
  assert.equal(good.data.side, "over");
  assert.match(f2LadderData({ player: "", market: "Points", side: "over", line: 24.5, odds: 1.91, level: 3 }).error, /player/);
  assert.match(f2LadderData({ player: "Example", market: "Points", side: "over", line: 24.5, odds: 1.91, level: 11 }).error, /level/);
});

test("Grok bot moderation fails closed without a long environment token", () => {
  sandbox.process.env.FORUM_BOT_TOKEN = "";
  assert.equal(f2BotTokenValid({ headers: { get: () => "Bearer " + "x".repeat(32) } }), false);
  sandbox.process.env.FORUM_BOT_TOKEN = "short";
  assert.equal(f2BotTokenValid({ headers: { get: () => "Bearer short" } }), false);
});

test("Grok bot moderation requires an exact bearer or header token match", () => {
  const token = "court-kingz-test-token-32-characters";
  sandbox.process.env.FORUM_BOT_TOKEN = token;
  assert.equal(f2BotTokenValid({ headers: { get: (name) => name === "authorization" ? "Bearer " + token : null } }), true);
  assert.equal(f2BotTokenValid({ headers: { get: (name) => name === "x-forum-bot-token" ? token : null } }), true);
  assert.equal(f2BotTokenValid({ headers: { get: () => "Bearer wrong-token" } }), false);
});

test("forum moderation plugin contains no Coin, Boost Point or leaderboard writes", () => {
  assert.doesNotMatch(source, /(?:award|credit|grant|increment|add)[A-Za-z0-9_]*(?:Coin|BP|Boost|leaderboard)/i);
  assert.match(source, /FORUM_BOT_TOKEN/);
  assert.match(source, /f2CanInteract/);
  assert.match(source, /f2CanSee/);
});
