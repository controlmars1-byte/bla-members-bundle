// Isolated EXAMPLE cards and test accounts. No production credentials or data.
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
const PASSWORD = "local-only-research-test";
const hash = () => {
  const salt = randomBytes(16);
  return `pbkdf2-sha256$100000$${salt.toString("base64url")}$${pbkdf2Sync(PASSWORD, salt, 100000, 32, "sha256").toString("base64url")}`;
};
const future = new Date(Date.now() + 86400000).toISOString();
const past = new Date(Date.now() - 86400000).toISOString();
const row = (id, extra = {}) => ({ id, player: "EXAMPLE Player", game: "AAA @ BBB", market: "Points", line: "Over 19.5", tipAEDT: future, tip: "Tomorrow", l5: 100, l10: 80, l20: 75, odds: null, ...extra });
const legacyResearch = { asOf: "EXAMPLE retained", props: [{ player: "EXAMPLE Legacy", line: 9.5, odds: 1.8 }], alerts: [], officialPick: { private: "must stay hidden" } };
const legacyWatch = { rows: [{ id: "legacy-watch", player: "EXAMPLE Legacy", team: "AAA", game: "AAA @ BBB", tip: "Tomorrow", tipAEDT: future, market: "Points", line: "Over 9.5" }] };
const legacyPick = { id: "PUB-EXAMPLE", version: 1, published_at: "2026-12-01T00:00:00Z", game: "AAA @ BBB", legs: ["EXAMPLE retained"], odds: 1.8 };
const historicalBatch = { batchId: "old-example-batch", importedAt: past, rows: [row("old-expired", { tipAEDT: past })] };
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {
  "research/latest": legacyResearch, "research/greens": legacyWatch, "picks/all": [legacyPick],
  "research/card-batches/v1": { batches: [historicalBatch] }
} };
const batch = { batchId: "example-publish", rows: [
  row("example-no-h2h", { odds: 99, bookmaker: "untrusted seed odds", verificationStatus: "verified", privateNote: "never expose" }),
  row("example-h2h", { h2h: 100, h2hSample: 1 }),
  row("example-missing", { l5: null, l10: "80", l20: 101, h2h: null }),
  row("example-zero", { l5: 0, l10: 0, l20: 0, h2h: 0, h2hSample: 2 }),
  row("example-expired", { tipAEDT: past })
] };
const fixture = mkdtempSync(join(tmpdir(), "ck-publish-server-"));
const source = readFileSync(join(ROOT, "server.mjs"), "utf8");
const roleLine = '    roles: ["member"],\n    iat: nowSec,';
assert.equal(source.split(roleLine).length, 2, "test account role fixture stays isolated");
writeFileSync(join(fixture, "server.mjs"), source.replace(roleLine, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT, "site"), join(fixture, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(fixture, "lolnba-route.mjs"));
const authEnv = { SESSION_SECRET: randomBytes(40).toString("base64url"), TEST_MEMBER_USER: "member@example.com", TEST_MEMBER_PASSWORD_HASH: hash(), TEST_MEMBER_USER_2: "boss@example.com", TEST_MEMBER_PASSWORD_HASH_2: hash(), TEST_COMMUNITY_USER: "free@example.com", TEST_COMMUNITY_PASSWORD_HASH: hash() };
const freePort = () => new Promise(resolve => { const s = createServer(); s.listen(0, () => { const port = s.address().port; s.close(() => resolve(port)); }); });
async function start({ dataDir = mkdtempSync(join(tmpdir(), "ck-publish-data-")), importBatch = batch } = {}) {
  const port = await freePort(), origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], { cwd: fixture, env: { ...process.env, ...authEnv, PORT: String(port), SITE_ORIGIN: origin,
    DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"), DATABASE_URL: "", BLA_DATA_DIR: dataDir,
    BLA_AI_WATCHING_CARDS: typeof importBatch === "string" ? importBatch : JSON.stringify(importBatch), BLA_BLT_NO_TIMER: "1", BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/unavailable"
  }, stdio: ["ignore", "pipe", "pipe"] });
  let errors = ""; child.stderr.on("data", d => { errors += String(d); });
  await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(new Error("server startup timeout: " + errors)), 15000); child.stdout.on("data", d => { if (String(d).includes("members server up")) { clearTimeout(timer); resolve(); } }); child.once("exit", code => { clearTimeout(timer); reject(new Error(`server exited ${code}: ${errors}`)); }); });
  const api = async (cookie, path, method = "GET", data, requestOrigin = origin) => {
    const response = await fetch(origin + "/api/" + path, { method, headers: { cookie, origin: requestOrigin, ...(data === undefined ? {} : { "content-type": "application/json" }) }, body: data === undefined ? undefined : JSON.stringify(data) });
    return { status: response.status, json: await response.json() };
  };
  const login = async username => { const response = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ username, password: PASSWORD }) }); assert.equal(response.status, 200); return response.headers.getSetCookie().map(c => c.split(";")[0]).join("; "); };
  const stop = async () => { if (child.exitCode !== null) return; await new Promise(resolve => { child.once("exit", resolve); child.kill("SIGTERM"); }); };
  return { api, login, stop, dataDir };
}

test("member research publishes available percentages without prices or missing H2H and preserves prior data", async () => {
  const s = await start();
  try {
    const member = await s.login("member@example.com"), admin = await s.login("boss@example.com"), free = await s.login("free@example.com");
    assert.equal((await s.api("", "research")).status, 401);
    assert.equal((await s.api(free, "research")).status, 403);
    const response = await s.api(member, "research");
    assert.equal(response.status, 200);
    const { testerCards, ...old } = response.json.research;
    const { officialPick, ...publicLegacy } = legacyResearch;
    assert.deepEqual(old, publicLegacy);
    assert.equal(testerCards.length, 4, "expired cards stay out of active response");
    const noH2h = testerCards.find(r => r.id === "example-no-h2h");
    assert.deepEqual([noH2h.l5, noH2h.l10, noH2h.l20], [100, 80, 75]);
    assert.equal(Object.hasOwn(noH2h, "h2h"), false);
    assert.equal(Object.hasOwn(noH2h, "h2hSample"), false);
    assert.equal(Object.hasOwn(noH2h, "privateNote"), false);
    assert.equal(noH2h.odds, null, "batch cannot smuggle prices into published cards");
    assert.equal(noH2h.bookmaker, null);
    assert.equal(noH2h.verificationStatus, "pending");
    const withH2h = testerCards.find(r => r.id === "example-h2h");
    assert.deepEqual([withH2h.h2h, withH2h.h2hSample], [100, 1]);
    const missing = testerCards.find(r => r.id === "example-missing");
    assert.deepEqual([missing.l5, missing.l10, missing.l20], [null, null, null]);
    assert.equal(Object.hasOwn(missing, "h2h"), false);
    const zero = testerCards.find(r => r.id === "example-zero");
    assert.deepEqual([zero.l5, zero.l10, zero.l20, zero.h2h], [0, 0, 0, 0]);
    assert.deepEqual((await s.api(member, "watchlist")).json.rows, legacyWatch.rows);
    assert.deepEqual((await s.api(admin, "picks?history=1")).json.picks, [legacyPick]);
    assert.equal((await s.api(member, "research", "PUT", {})).status, 405);
  } finally { await s.stop(); }
  const saved = JSON.parse(readFileSync(join(s.dataDir, "bla-members-kv.json"), "utf8")).kv;
  assert.equal(saved["research/latest"], undefined, "original research is never rewritten");
  assert.equal(saved["research/greens"], undefined, "watchlist is never rewritten");
  assert.equal(saved["picks/all"], undefined, "published picks are never rewritten");
  assert.deepEqual(saved["research/card-batches/v1"].batches[0], historicalBatch);
  assert.equal(saved["research/card-batches/v1"].batches[1].rows.length, 5, "expired records stay in history");
});

test("only admins can add sourced decimal odds and clear them without changing research", async () => {
  const s = await start();
  try {
    const member = await s.login("member@example.com"), admin = await s.login("boss@example.com"), free = await s.login("free@example.com");
    const edit = { id: "example-no-h2h", odds: 1.91, bookmaker: "EXAMPLE Book", priceReadAt: new Date().toISOString() };
    for (const [who, expected] of [["", 401], [member, 403], [free, 403]]) assert.equal((await s.api(who, "admin/research-card", "PUT", edit)).status, expected);
    assert.equal((await s.api(admin, "admin/research-card", "PUT", edit, "https://untrusted.example")).status, 403);
    assert.equal((await s.api(admin, "admin/research-card", "GET")).status, 405);
    assert.equal((await s.api(admin, "admin/research-card", "POST", edit)).status, 405);
    assert.equal((await s.api(admin, "admin/research-card", "PUT", { ...edit, id: "unknown" })).status, 404);
    const invalid = [
      { id: edit.id }, ...[0, 1, -2, 1001, "abc", true, {}, []].map(odds => ({ ...edit, odds })),
      { ...edit, bookmaker: "" }, { ...edit, priceReadAt: null }, { ...edit, priceReadAt: "yesterday" }, { ...edit, priceReadAt: future }
    ];
    for (const data of invalid) assert.equal((await s.api(admin, "admin/research-card", "PUT", data)).status, 400, JSON.stringify(data));
    const updated = await s.api(admin, "admin/research-card", "PUT", { ...edit, l5: 1, player: "Changed", verificationStatus: "verified" });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.card.odds, 1.91);
    assert.equal(updated.json.card.l5, 100);
    assert.equal(updated.json.card.player, "EXAMPLE Player");
    assert.equal(updated.json.card.verificationStatus, "pending");
    const card = (await s.api(member, "research")).json.research.testerCards.find(r => r.id === edit.id);
    assert.deepEqual([card.odds, card.bookmaker, card.priceReadAt], [edit.odds, edit.bookmaker, edit.priceReadAt]);
    assert.equal((await s.api(admin, "admin/research-card", "PUT", { id: edit.id, odds: null })).status, 200);
    const cleared = (await s.api(member, "research")).json.research.testerCards.find(r => r.id === edit.id);
    assert.deepEqual([cleared.odds, cleared.bookmaker, cleared.priceReadAt], [null, null, null]);
    assert.deepEqual((await s.api(admin, "picks?history=1")).json.picks, [legacyPick]);
  } finally { await s.stop(); }
  const saved = JSON.parse(readFileSync(join(s.dataDir, "bla-members-kv.json"), "utf8")).kv;
  assert.deepEqual(saved["research/card-edits/v1"]["example-no-h2h"], { odds: null, bookmaker: null, priceReadAt: null });
  assert.equal(saved["admin/audit"].filter(e => e.action === "research.price").length, 2);
});

test("imports append once, survive restart and reject malformed batches without damaging history", async () => {
  let s = await start();
  const dataDir = s.dataDir;
  await s.stop();
  const first = JSON.parse(readFileSync(join(dataDir, "bla-members-kv.json"), "utf8")).kv["research/card-batches/v1"];
  s = await start({ dataDir }); await s.stop();
  const second = JSON.parse(readFileSync(join(dataDir, "bla-members-kv.json"), "utf8")).kv["research/card-batches/v1"];
  assert.deepEqual(second, first, "restarting with the same batch is idempotent");
  for (const importBatch of ["not-json", { batchId: "duplicate", rows: [row("same"), row("same")] }, { batchId: "bad-time", rows: [row("bad-time", { tipAEDT: "no date" })] }]) {
    s = await start({ dataDir, importBatch });
    try {
      const member = await s.login("member@example.com");
      assert.equal((await s.api(member, "research")).json.research.testerCards.length, 4);
    } finally { await s.stop(); }
    const history = JSON.parse(readFileSync(join(dataDir, "bla-members-kv.json"), "utf8")).kv["research/card-batches/v1"];
    assert.deepEqual(history, first, "invalid import preserves prior history");
  }
  s = await start({ dataDir, importBatch: { batchId: "next-example", rows: [row("next-example")] } }); await s.stop();
  const final = JSON.parse(readFileSync(join(dataDir, "bla-members-kv.json"), "utf8")).kv["research/card-batches/v1"];
  assert.equal(final.batches.length, 3);
  assert.deepEqual(final.batches.slice(0, 2), first.batches);
});
