// Odds format setting (decimal or American): display only, saved in the member's own prefs.
// Local only: throwaway test accounts and EXAMPLE data on a copy of server.mjs.
// Run: node --test tests/odds-format.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PW = "local-test-only";
const b64u = (b) => Buffer.from(b).toString("base64url");
const hash = (pw) => { const salt = randomBytes(16); return `pbkdf2-sha256$100000$${b64u(salt)}$${b64u(pbkdf2Sync(pw, salt, 100000, 32, "sha256"))}`; };
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-odds-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = { DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"), SESSION_SECRET: randomBytes(36).toString("base64url"),
  TEST_MEMBER_USER: "tester@example.com", TEST_MEMBER_PASSWORD_HASH: hash(PW), TEST_COMMUNITY_USER: "free@example.com", TEST_COMMUNITY_PASSWORD_HASH: hash(PW) };
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
async function startServer() {
  const port = await freePort(); const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], { cwd: work, env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json" }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("server did not start")), 15000); child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } }); child.once("exit", (c) => rej(new Error("server exited " + c))); });
  const login = async (user) => { const r = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ username: user, password: PW }) }); assert.equal(r.status, 200); return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); };
  const api = async (cookie, path, method = "GET", body) => { const r = await fetch(origin + "/api/" + path, { method, headers: { cookie, origin, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { login, api, stop };
}

test("the odds format is saved in the member's own prefs", async (t) => {
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com");
    await t.test("starts unset, so the site keeps decimal", async () => {
      const h = (await s.api(me, "home")).json;
      assert.equal(h.prefs.odds, undefined);
    });
    await t.test("saves American and returns it on home", async () => {
      assert.equal((await s.api(me, "prefs", "PUT", { palette: "emerald", style: "c", name: "EXAMPLE name" })).status, 200);
      const before = (await s.api(me, "home")).json.prefs;
      const r = await s.api(me, "prefs", "PUT", { odds: "us" });
      assert.equal(r.status, 200);
      assert.equal(r.json.prefs.odds, "us");
      const after = (await s.api(me, "home")).json.prefs;
      assert.equal(after.odds, "us");
      for (const k of ["style", "palette", "name"]) assert.equal(after[k], before[k], k + " unchanged");
    });
    await t.test("rejects anything but dec or us", async () => {
      for (const bad of ["fractional", "", 1, null, "US"]) {
        const r = await s.api(me, "prefs", "PUT", { odds: bad });
        assert.equal(r.status, 400, String(bad));
      }
      assert.equal((await s.api(me, "home")).json.prefs.odds, "us", "bad input changed nothing");
    });
    await t.test("switches back to decimal", async () => {
      assert.equal((await s.api(me, "prefs", "PUT", { odds: "dec" })).json.prefs.odds, "dec");
    });
    await t.test("free accounts still can't save prefs", async () => {
      const free = await s.login("free@example.com");
      assert.equal((await s.api(free, "prefs", "PUT", { odds: "us" })).status, 403);
      assert.deepEqual((await s.api(free, "home")).json.prefs, {});
    });
  } finally { await s.stop(); }
});

test("odds convert for display only", () => {
  const js = readdirSync(join(ROOT, "site/assets")).find((f) => /^index-.*\.js$/.test(f));
  const src = readFileSync(join(ROOT, "site/assets", js), "utf8");
  const i = src.indexOf("var blaOddsUS="), j = src.indexOf("function blaOddsHome");
  assert.ok(i > 0 && j > i, "odds helpers found in the site code");
  const load = (stored) => {
    const ctx = { localStorage: { getItem: (k) => (k === "bla.odds" ? stored : null) } };
    vm.runInNewContext(src.slice(i, j) + ";this.blaOd=blaOd;this.blaOdX=blaOdX;", ctx);
    return ctx;
  };
  const dec = load(null), us = load("us");
  assert.equal(dec.blaOd(1.91), "1.91"); assert.equal(dec.blaOdX(1.53), "1.53x"); assert.equal(dec.blaOd("2.5"), "2.50");
  const cases = [[1.91, "-110"], [2.5, "+150"], [2, "+100"], [1.5, "-200"], [3.4, "+240"], [1.18, "-556"], [1.3, "-333"]];
  for (const [d, a] of cases) { assert.equal(us.blaOd(d), a, String(d)); assert.equal(us.blaOdX(d), a, "no x in American"); }
  for (const bad of [0, 1, -2, "abc", null, undefined]) { assert.equal(dec.blaOd(bad), ""); assert.equal(us.blaOd(bad), ""); }
  // The betting tools' own converter gives the same American price.
  const k = src.indexOf("function blaAm("), blaAm = vm.runInNewContext("(" + src.slice(k, src.indexOf("\n", k)).replace(/^function blaAm/, "function") + ")");
  for (const [d, a] of cases) assert.equal(blaAm(d), a, "tools agree at " + d);
});
