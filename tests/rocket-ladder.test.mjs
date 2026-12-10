// Rocket Ladder Challenge: server rules (duplicate advancement, invalid slips, double clicks,
// one level per day, admin verification, level 10, persistence, storage-off pause).
// Local only: builds a synthetic seed and throwaway test accounts, starts server.mjs on a free port,
// and talks to it over HTTP. Run: node --test tests/rocket-ladder.test.mjs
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
const TESTER = "whop:user_BLATESTER1", PILOT = "whop:user_BLAMEMBER3";
const b64u = (b) => Buffer.from(b).toString("base64url");
const hash = (pw) => { const salt = randomBytes(16); return `pbkdf2-sha256$100000$${b64u(salt)}$${b64u(pbkdf2Sync(pw, salt, 100000, 32, "sha256"))}`; };
const entry = (trackId, date, result, label) => ({ trackId, label: label || `EXAMPLE slip ${trackId}`, legs: [], date, stake: 10, odds: 1.9, result, pnl: result === "WON" ? 9 : result === "LOST" ? -10 : result === "VOID" ? 0 : null, settledAt: result === "PENDING" ? undefined : `${date}T12:00:00.000Z`, settledBy: result === "PENDING" ? undefined : "manual", source: "manual", createdAt: `${date}T01:00:00.000Z` });
const ver = (...ids) => Object.fromEntries(ids.map((id) => [id, { by: "seed@example.com", at: "2026-12-06T00:00:00.000Z" }]));
const member = (id, email, entries) => ({ id, email, settings: { startBankroll: 500, startDate: "2026-12-01", unitPct: 0.02, currency: "USD" }, entries, createdAt: "2026-12-01T00:00:00.000Z" });
const pilotDays = Array.from({ length: 10 }, (_, i) => `2026-11-${String(20 + i).padStart(2, "0")}`);
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {
  "members/index": [TESTER, PILOT],
  [`members/${TESTER}`]: member(TESTER, "tester@example.com", [entry("T1", "2026-12-01", "WON"), entry("T2", "2026-12-02", "WON"), entry("T3", "2026-12-03", "LOST"), entry("T4", "2026-12-04", "PENDING"), entry("T5", "2026-12-02", "WON"), entry("T6", "2026-12-05", "WON"), entry("T7", "2026-12-06", "VOID")]),
  [`rocket/verified/${TESTER}`]: ver("T1", "T2", "T5", "T7"),
  [`members/${PILOT}`]: member(PILOT, "pilot@example.com", pilotDays.map((d, i) => entry("P" + (i + 1), d, "WON"))),
  [`rocket/verified/${PILOT}`]: ver(...pilotDays.map((_, i) => "P" + (i + 1))),
  [`rocket/${PILOT}`]: { v: 1, startedAt: "2026-11-20T00:00:00.000Z", completedAt: null, levels: pilotDays.slice(0, 9).map((d, i) => ({ level: i + 1, at: `${d}T13:00:00.000Z`, slip: { trackId: "P" + (i + 1), label: "EXAMPLE", date: d, odds: 1.9 } })) },
} };

// A throwaway copy of the server where boss@example.com signs in as an admin (test only).
const work = mkdtempSync(join(tmpdir(), "bla-rocket-"));
const src = readFileSync(join(ROOT, "server.mjs"), "utf8");
const roleLine = '    roles: ["member"],\n    iat: nowSec,';
assert.equal(src.split(roleLine).length, 2, "test-login role line not found");
writeFileSync(join(work, "server.mjs"), src.replace(roleLine, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const dataDir = join(work, "data"); mkdirSync(dataDir);
const env0 = { DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"), SESSION_SECRET: randomBytes(36).toString("base64url"),
  TEST_MEMBER_USER: "tester@example.com", TEST_MEMBER_PASSWORD_HASH: hash(PW), TEST_MEMBER_USER_2: "boss@example.com", TEST_MEMBER_PASSWORD_HASH_2: hash(PW), TEST_MEMBER_USER_3: "pilot@example.com", TEST_MEMBER_PASSWORD_HASH_3: hash(PW) };

const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
async function startServer(storageDir) {
  const port = await freePort(); const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], { cwd: work, env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, BLA_DATA_DIR: storageDir }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("server did not start")), 15000); child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } }); child.on("exit", (c) => rej(new Error("server exited " + c))); });
  const login = async (user) => { const r = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ username: user, password: PW }) }); assert.equal(r.status, 200, "login " + user); return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); };
  const api = async (cookie, path, method = "GET", body) => { const r = await fetch(origin + "/api/" + path, { method, headers: { cookie, origin, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { login, api, stop };
}

test("Rocket Ladder rules with permanent storage", async (t) => {
  let s = await startServer(dataDir);
  let me = await s.login("tester@example.com"), boss = await s.login("boss@example.com"), pilot = await s.login("pilot@example.com");
  const advance = (cookie, trackId, extra) => s.api(cookie, "rocket/advance", "POST", { trackId, ...extra });

  await t.test("starts at level 0 with the earliest verified win qualifying", async () => {
    const r = await s.api(me, "rocket");
    assert.equal(r.status, 200); assert.equal(r.json.done, 0); assert.equal(r.json.total, 10); assert.equal(r.json.permanent, true);
    assert.equal(r.json.qualifying.trackId, "T1");
  });
  await t.test("invalid slips never launch: unverified, lost, pending, void, unknown, missing", async () => {
    for (const id of ["T6", "T3", "T4", "T7", "NOPE", undefined]) {
      const r = await advance(me, id);
      assert.equal(r.status, 409, `slip ${id} should be refused`);
    }
    assert.equal((await s.api(me, "rocket")).json.done, 0);
  });
  await t.test("a member cannot pick their own level", async () => {
    const r = await advance(me, undefined, { level: 10 });
    assert.equal(r.status, 409); assert.equal((await s.api(me, "rocket")).json.done, 0);
  });
  await t.test("a verified win launches exactly one level", async () => {
    const r = await advance(me, "T1");
    assert.equal(r.status, 200); assert.equal(r.json.done, 1); assert.equal(r.json.levels[0].slip.trackId, "T1");
  });
  await t.test("the same slip cannot be used twice", async () => {
    const r = await advance(me, "T1");
    assert.equal(r.status, 409); assert.equal((await s.api(me, "rocket")).json.done, 1);
  });
  await t.test("repeated clicks advance only once", async () => {
    const rs = await Promise.all([advance(me, "T2"), advance(me, "T2"), advance(me, "T2")]);
    assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409, 409]);
    assert.equal((await s.api(me, "rocket")).json.done, 2);
  });
  await t.test("one level per bet day: a second verified win from the same day doesn't qualify", async () => {
    const r = await s.api(me, "rocket");
    assert.equal(r.json.qualifying, null); assert.equal(r.json.waiting, "unverified");
    assert.equal((await advance(me, "T5")).status, 409);
  });
  await t.test("members can't use the admin routes", async () => {
    assert.equal((await s.api(me, "admin/rocket")).status, 403);
    assert.equal((await s.api(me, "admin/verify-slip", "PUT", { memberId: TESTER, trackId: "T6", verified: true })).status, 403);
  });
  await t.test("admins can only verify settled wins", async () => {
    assert.equal((await s.api(boss, "admin/verify-slip", "PUT", { memberId: TESTER, trackId: "T3", verified: true })).status, 409);
    assert.equal((await s.api(boss, "admin/verify-slip", "PUT", { memberId: TESTER, trackId: "T4", verified: true })).status, 409);
    const r = await s.api(boss, "admin/verify-slip", "PUT", { memberId: TESTER, trackId: "T6", verified: true });
    assert.equal(r.status, 200); assert.ok(r.json.verified);
  });
  await t.test("a newly verified win launches the next level", async () => {
    assert.equal((await s.api(me, "rocket")).json.qualifying.trackId, "T6");
    const r = await advance(me, "T6"); assert.equal(r.status, 200); assert.equal(r.json.done, 3);
  });
  await t.test("a slip that launched a level stays verified", async () => {
    assert.equal((await s.api(boss, "admin/verify-slip", "PUT", { memberId: TESTER, trackId: "T1", verified: false })).status, 409);
  });
  await t.test("level 10 completes the challenge and nothing launches after it", async () => {
    const r = await advance(pilot, "P10");
    assert.equal(r.status, 200); assert.equal(r.json.done, 10); assert.ok(r.json.completedAt);
    assert.equal((await advance(pilot, "P10")).status, 409);
    assert.equal((await s.api(pilot, "rocket")).json.qualifying, null);
  });
  await t.test("every advance is in the admin log", async () => {
    const log = (await s.api(boss, "admin/edits")).json.audit.map((l) => l.action);
    assert.ok(log.includes("Rocket Ladder level 3")); assert.ok(log.includes("Rocket Ladder level 10")); assert.ok(log.includes("Win verified"));
  });
  await t.test("progress survives a restart", async () => {
    await s.stop(); s = await startServer(dataDir);
    me = await s.login("tester@example.com"); pilot = await s.login("pilot@example.com");
    assert.equal((await s.api(me, "rocket")).json.done, 3);
    const p = (await s.api(pilot, "rocket")).json; assert.equal(p.done, 10); assert.ok(p.completedAt);
  });
  await s.stop();
});

test("Rocket Ladder pauses launches while permanent storage is off", async (t) => {
  const s = await startServer(join(work, "no-disk-here"));
  const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
  await t.test("nothing qualifies and the page is told why", async () => {
    const r = await s.api(me, "rocket");
    assert.equal(r.json.permanent, false); assert.equal(r.json.qualifying, null); assert.equal(r.json.waiting, "storage_off");
  });
  await t.test("launching and verifying are refused", async () => {
    assert.equal((await s.api(me, "rocket/advance", "POST", { trackId: "T1" })).status, 409);
    assert.equal((await s.api(boss, "admin/verify-slip", "PUT", { memberId: TESTER, trackId: "T6", verified: true })).status, 409);
  });
  await s.stop();
});
