// Free read-only accounts and new-account limits: server rules.
// Local only: throwaway test accounts (one of them a free account) and EXAMPLE posts on a copy of server.mjs.
// Run: node --test tests/free-accounts.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PW = "local-test-only";
const b64u = (b) => Buffer.from(b).toString("base64url");
const hash = (pw) => { const salt = randomBytes(16); return `pbkdf2-sha256$100000$${b64u(salt)}$${b64u(pbkdf2Sync(pw, salt, 100000, 32, "sha256"))}`; };
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [{ id: "C001", date: "2026-12-06", legs: ["EXAMPLE leg"], odds: 1.9, stake: 2, result: "WON", pnl: 1.8, bookie: "EXAMPLE" }] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-free-"));
const src = readFileSync(join(ROOT, "server.mjs"), "utf8");
const roleLine = '    roles: ["member"],\n    iat: nowSec,';
assert.equal(src.split(roleLine).length, 2, "test-login role line not found");
writeFileSync(join(work, "server.mjs"), src.replace(roleLine, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = { DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"), SESSION_SECRET: randomBytes(36).toString("base64url"),
  TEST_MEMBER_USER: "tester@example.com", TEST_MEMBER_PASSWORD_HASH: hash(PW), TEST_MEMBER_USER_2: "boss@example.com", TEST_MEMBER_PASSWORD_HASH_2: hash(PW),
  TEST_MEMBER_USER_3: "pilot@example.com", TEST_MEMBER_PASSWORD_HASH_3: hash(PW), TEST_COMMUNITY_USER: "free@example.com", TEST_COMMUNITY_PASSWORD_HASH: hash(PW) };
const LAD = { player: "EXAMPLE Player", market: "Points", side: "over", line: 20.5, odds: "1.90", level: 1, game: "EXAMPLE game" };
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
async function startServer(extra = {}) {
  const port = await freePort(); const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], { cwd: work, env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json", ...extra }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("server did not start")), 15000); child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } }); child.once("exit", (c) => rej(new Error("server exited " + c))); });
  const login = async (user) => { const r = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ username: user, password: PW }) }); assert.equal(r.status, 200); return { cookie: r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "), roles: (await r.json()).roles }; };
  const api = async (cookie, path, method = "GET", body) => { const r = await fetch(origin + "/api/" + path, { method, headers: { cookie, origin, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { login, api, stop };
}

test("free accounts read the forums and nothing else", async (t) => {
  const s = await startServer();
  try {
    const free = await s.login("free@example.com"), me = (await s.login("tester@example.com")).cookie;
    assert.deepEqual(free.roles, ["community"]);
    const f = free.cookie;
    await t.test("home has no paid data", async () => {
      const h = (await s.api(f, "home")).json;
      assert.equal(h.role, "community"); assert.equal(h.community, true); assert.deepEqual(h.boxes, []);
      for (const k of ["settings", "sizing", "entries", "bot", "storage"]) assert.equal(k in h, false, k);
      const m = (await s.api(me, "home")).json;
      assert.equal(m.role, "member"); assert.ok(Array.isArray(m.entries), "members unchanged");
    });
    await t.test("paid areas are refused", async () => {
      for (const p of ["bot", "research", "watchlist", "me", "member", "picks", "rocket", "settings", "prefs", "visibility", "nba?feed=scoreboard", "multis", "admin/bot-inbox", "admin/members"]) {
        const r = await s.api(f, p);
        assert.equal(r.status, 403, p);
      }
      assert.equal((await s.api(f, "bets", "POST", { label: "EXAMPLE", stake: 1, odds: 1.5 })).status, 403);
    });
    await t.test("forums and chat are read-only", async () => {
      assert.equal((await s.api(me, "profile", "PUT", { username: "Tester_1" })).status, 200);
      const post = await s.api(me, "forum/post", "POST", { forum: "ladder", data: LAD, title: "EXAMPLE member post" });
      assert.equal(post.status, 200);
      const id = post.json.thread.id;
      // Forums v2: a new post is pending, so other accounts can't see it until an admin approves it.
      assert.equal((await s.api(f, "forum?f=ladder")).json.threads.length, 0);
      assert.equal((await s.api(f, "forum/thread?id=" + id)).status, 404);
      assert.equal((await s.api(f, "profile")).json.readOnly, true);
      assert.equal((await s.api(me, "profile")).json.readOnly, false);
      const chat = await s.api(f, "live-chat");
      assert.equal(chat.status, 200); assert.equal(chat.json.me.readOnly, true);
      for (const [p, b] of [["profile", { username: "Freebie" }], ["forum/post", { forum: "ladder", data: LAD, title: "EXAMPLE free post" }], ["forum/reply", { id, body: "EXAMPLE free reply" }], ["forum/like", { id }], ["forum/report", { id }], ["forum/remove", { id }], ["live-chat", { text: "EXAMPLE free chat", kind: "lag", game: { away: "MIA", home: "IND", state: "in" } }]]) {
        const r = await s.api(f, p, p === "profile" ? "PUT" : "POST", b);
        assert.equal(r.status, 403, p); assert.match(r.json.error, /read-only/);
      }
    });
    await t.test("free accounts keep their own alerts", async () => {
      assert.equal((await s.api(f, "notifications")).status, 200);
      assert.equal((await s.api(f, "notifications/prefs", "PUT", { ladder: true })).json.prefs.ladder, true);
      assert.equal((await s.api(f, "notifications/seen", "POST", {})).status, 200);
      const attempt = (await s.api(f, "notifications/prefs", "PUT", {"ai-watching":true,"today-bets":true,"rocket-challenge":true})).json;
      assert.equal(attempt.topicPrefs, undefined);
      assert.equal(attempt.memberScope, undefined);
      assert.equal(attempt.prefs.ladder, true);
    });
  } finally { await s.stop(); }
});

test("new accounts get tighter limits once storage is permanent", async () => {
  let s = await startServer({ BLA_DATA_DIR: mkdtempSync(join(tmpdir(), "bla-free-data-")) });
  try {
    const me = (await s.login("tester@example.com")).cookie;
    await s.api(me, "home");
    assert.equal((await s.api(me, "profile", "PUT", { username: "Newbie_1" })).status, 200);
    const link = await s.api(me, "forum/post", "POST", { forum: "ladder", data: LAD, title: "EXAMPLE with a link", link: "https://example.com/x.png" });
    assert.equal(link.status, 400); assert.match(link.json.error, /New accounts can't post links/);
    assert.equal((await s.api(me, "forum/post", "POST", { forum: "ladder", data: LAD, title: "EXAMPLE new post one" })).status, 200);
    assert.equal((await s.api(me, "forum/post", "POST", { forum: "ladder", data: LAD, title: "EXAMPLE new post two" })).status, 200);
    const third = await s.api(me, "forum/post", "POST", { forum: "ladder", data: LAD, title: "EXAMPLE new post three" });
    assert.equal(third.status, 429); assert.match(third.json.error, /twice an hour/);
  } finally { await s.stop(); }
  s = await startServer();
  try {
    const me = (await s.login("tester@example.com")).cookie;
    await s.api(me, "home");
    assert.equal((await s.api(me, "profile", "PUT", { username: "Newbie_2" })).status, 200);
    assert.equal((await s.api(me, "forum/post", "POST", { forum: "ladder", data: LAD, title: "EXAMPLE link without storage", link: "https://example.com/x.png" })).status, 200, "no storage: no new-account limits");
  } finally { await s.stop(); }
});

test("TV Mode cannot be hidden from members; other controls and access stay unchanged", async () => {
  const visibility = { tv: true, progress: true };
  const dataSeed = gzipSync(Buffer.from(JSON.stringify({
    ...seed, kv: { "admin/visibility": visibility }
  }))).toString("base64");
  const s = await startServer({ DATA_SEED: dataSeed });
  try {
    const member = (await s.login("tester@example.com")).cookie;
    const admin = await s.login("boss@example.com");
    const community = (await s.login("free@example.com")).cookie;
    assert.ok(admin.roles.includes("admin"));
    const hasBox = async (cookie, id) => (await s.api(cookie, "home")).json.boxes.some((box) => box.id === id);
    assert.equal(await hasBox(member, "tv"), true, "old stored hide flag must not block members");
    assert.equal(await hasBox(member, "progress"), false, "respect other stored hide flags");
    assert.equal(await hasBox(community, "tv"), false);
    const guestHome = await s.api("", "home");
    assert.equal(guestHome.status, 200);
    assert.equal(guestHome.json.guest, true);
    assert.equal("settings" in guestHome.json, false);
    assert.equal("sizing" in guestHome.json, false);
    assert.equal((await s.api(member, "visibility", "PUT", { box: "progress", hidden: false })).status, 403);

    const adminHome = (await s.api(admin.cookie, "home")).json;
    assert.equal(adminHome.boxes.find((box) => box.id === "tv")?.hidden, false);
    assert.deepEqual((await s.api(admin.cookie, "visibility")).json.visibility, { progress: true });
    for (const method of ["PUT", "POST"]) {
      assert.equal((await s.api(admin.cookie, "visibility", method, { box: "tv", hidden: true })).status, 400);
    }
    assert.equal((await s.api(admin.cookie, "visibility", "PUT", { box: "progress", hidden: false })).status, 200);
    assert.equal(await hasBox(member, "progress"), true);
    assert.equal(await hasBox(member, "tv"), true);
  } finally { await s.stop(); }
});
