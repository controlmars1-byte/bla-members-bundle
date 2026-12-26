// Forums, usernames, alerts and the Master Bot steam feed: server rules.
// Local only: throwaway test accounts and EXAMPLE posts on a copy of server.mjs.
// Run: node --test tests/forums.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PW = "local-test-only";
const TOKEN = randomBytes(24).toString("base64url");
const b64u = (b) => Buffer.from(b).toString("base64url");
const hash = (pw) => { const salt = randomBytes(16); return `pbkdf2-sha256$100000$${b64u(salt)}$${b64u(pbkdf2Sync(pw, salt, 100000, 32, "sha256"))}`; };
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };

// A throwaway copy of the server where boss@example.com signs in as an admin (test only).
const work = mkdtempSync(join(tmpdir(), "bla-forums-"));
const src = readFileSync(join(ROOT, "server.mjs"), "utf8");
const gateLine='const CK_FORUM_ADMIN_ONLY = true;';
assert.equal(src.split(gateLine).length,2,"production forum admin gate must be explicit");
// Test only: exercise retained legacy moderation rules with the archived
// member-access policy in a disposable copied server; never change production.
const legacySrc = src.replace(gateLine,'const CK_FORUM_ADMIN_ONLY = false;');
const roleLine = '    roles: ["member"],\n    iat: nowSec,';
assert.equal(src.split(roleLine).length, 2, "test-login role line not found");
writeFileSync(join(work, "server.mjs"), legacySrc.replace(roleLine, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = { DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"), SESSION_SECRET: randomBytes(36).toString("base64url"),
  TEST_MEMBER_USER: "tester@example.com", TEST_MEMBER_PASSWORD_HASH: hash(PW), TEST_MEMBER_USER_2: "boss@example.com", TEST_MEMBER_PASSWORD_HASH_2: hash(PW),
  TEST_MEMBER_USER_3: "pilot@example.com", TEST_MEMBER_PASSWORD_HASH_3: hash(PW) };

const LAD = { player: "EXAMPLE Player", market: "Points", side: "over", line: 20.5, odds: "1.90", level: 1, game: "EXAMPLE game" };
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
async function startServer(extra = {}) {
  const port = await freePort(); const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], { cwd: work, env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, ...extra }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("server did not start")), 15000); child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } }); child.once("exit", (c) => rej(new Error("server exited " + c))); });
  const login = async (user) => { const r = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ username: user, password: PW }) }); assert.equal(r.status, 200, "login " + user); return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); };
  const api = async (cookie, path, method = "GET", body) => { const r = await fetch(origin + "/api/" + path, { method, headers: { ...(cookie ? { cookie } : {}), origin, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
  // Forums v2: new posts start pending. These legacy tests cover post behaviour after approval,
  // so an admin approves each successful post here. tests/forums-v2.test.mjs covers the pending flow.
  const api0 = api; let bossCookie = null;
  const apiA = async (cookie, path, method = "GET", body) => {
    const r = await api0(cookie, path, method, body);
    if (path === "forum/post" && r.status === 200 && r.json && r.json.thread) {
      bossCookie = bossCookie || await login("boss@example.com");
      const a = await api0(bossCookie, "forum/approve", "POST", { id: r.json.thread.id });
      assert.equal(a.status, 200, "auto-approve");
    }
    return r;
  };
  const raw = (path, headers = {}) => fetch(origin + "/api/" + path, { headers }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { login, api: api0, raw, stop };
}

test("Forums v2: pending posts, admin approval, likes after approval, bot token, pending slips Kelly off", async () => {
  const s = await startServer({ FORUM_BOT_TOKEN: "x".repeat(32) });
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com"), pilot = await s.login("pilot@example.com");
    for (const [c, u] of [[me, "Tester_1"], [boss, "Boss_1"], [pilot, "Pilot_1"]]) assert.equal((await s.api(c, "profile", "PUT", { username: u })).status, 200);
    const post = await s.api(me, "forum/post", "POST", { forum: "ladder", title: "EXAMPLE v2 post", data: LAD });
    assert.equal(post.status, 200); const id = post.json.thread.id;
    assert.equal(post.json.thread.moderationStatus, "pending");
    assert.equal((await s.api(pilot, "forum?f=ladder")).json.threads.length, 0, "hidden from others");
    assert.equal((await s.api(pilot, "forum/thread?id=" + id)).status, 404);
    assert.equal((await s.api(me, "forum?f=ladder")).json.threads.length, 1, "author sees own pending");
    assert.equal((await s.api(boss, "forum?f=ladder")).json.threads.length, 1, "admin sees pending");
    assert.equal((await s.api(pilot, "forum/like", "POST", { id })).status, 409);
    assert.equal((await s.api(pilot, "forum/reply", "POST", { id, body: "EXAMPLE reply" })).status, 409);
    assert.equal((await s.api(me, "forum/approve", "POST", { id })).status, 403, "members can't approve");
    assert.equal((await s.raw("forum/bot-moderate")).status, 405);
    assert.equal((await s.api(boss, "forum/approve", "POST", { id })).status, 200);
    assert.equal((await s.api(pilot, "forum?f=ladder")).json.threads.length, 1, "visible after approval");
    assert.equal((await s.api(pilot, "forum/like", "POST", { id })).status, 200);
    assert.equal((await s.api(pilot, "forum/reply", "POST", { id, body: "EXAMPLE approved reply" })).status, 200, "approved threads accept replies");

    const rejected = await s.api(me, "forum/post", "POST", { forum: "ladder", title: "EXAMPLE rejected post", data: LAD });
    assert.equal(rejected.status, 200);
    const rejectedId = rejected.json.thread.id;
    assert.equal((await s.api(boss, "forum/reject", "POST", { id: rejectedId, reason: "EXAMPLE moderation rejection" })).status, 200);
    const rejectedThread = await s.api(me, "forum/thread?id=" + rejectedId);
    assert.equal(rejectedThread.json.thread.moderationStatus, "rejected");
    assert.equal((await s.api(me, "forum/reply", "POST", { id: rejectedId, body: "EXAMPLE rejected reply" })).status, 409);
    assert.equal((await s.api(pilot, "forum/thread?id=" + rejectedId)).status, 404, "rejected posts remain private");

    const middle = { subject: "EXAMPLE matchup", over: { line: 12.5, price: "-110", dec: 1.91, book: "Sportsbet" }, under: { line: 13, price: "-110", dec: 1.91, book: "Bet365" } };
    const added = await s.api(me, "ps/add", "POST", middle);
    assert.equal(added.status, 201);
    assert.equal(added.json.slip.status, "pending");
    assert.equal(added.json.slip.stakePerSide, null, "calculator add does not set a stake");
    assert.equal((await s.api(me, "ps/pending")).json.pending.length, 1);
    assert.equal((await s.api(pilot, "ps/pending")).json.pending.length, 0, "pending slips are member-isolated");
    assert.equal((await s.api(me, "ps/add", "POST", middle)).status, 409, "duplicate middle is blocked");
    assert.equal((await s.api(me, "ps/add", "POST", { ...middle, over: { ...middle.over, line: 13.5 }, under: { ...middle.under, line: 12.5 } })).status, 400, "reversed lines fail");
    assert.equal((await s.api(me, "ps/add", "POST", { ...middle, over: { ...middle.over, line: 12.5 }, under: { ...middle.under, line: 13.5 } })).status, 400, "two half-point lines fail");
    const ps = await s.api(me, "ps/approve", "POST", { id: "nope", sizing: "kelly" });
    assert.equal(ps.status, 403, "Kelly stays off");
    assert.equal((await s.api(me, "ps/pending")).status, 200);
  } finally { await s.stop(); }
});
