// Welcome setup: one-time starting play-Coin bankroll (100-10,000) + 1-5% unit for brand-new members.
// Run: node --test tests/welcome-setup.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-welcome-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  BLA_LADDER_NO_TIMER: "1",
  BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json",
  WHOP_TEST_PAID_EMAILS: "*@example.com",
};
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

async function startServer() {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: work,
    env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (d) => { output += String(d); });
  child.stderr.on("data", (d) => { output += String(d); });
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("server did not start: " + output)), 20000);
    child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } });
    child.once("exit", (c) => rej(new Error("server exited " + c + ": " + output)));
  });
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, stop };
}

async function signup(origin, email, displayName, maxStakePct = 2) {
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName, password: "correct-horse", maxStakePct }),
  });
  assert.equal(created.status, 201, JSON.stringify(await created.clone().json().catch(() => ({}))));
  return { cookie: created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "), json: await created.json() };
}


const post = (s, user, path, method, payload) => fetch(s.origin + path, { method, headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" }, body: payload === undefined ? undefined : JSON.stringify(payload) });

test("new member saves coins and unit once; idempotent; Settings % edit keeps the balance", async () => {
  const s = await startServer();
  try {
    const u = await signup(s.origin, "ws1@example.com", "WS One");
    for (const bad of [{ coins: 99, pct: 2 }, { coins: 10001, pct: 2 }, { coins: 500.5, pct: 2 }, { coins: 500, pct: 6 }, { coins: 500, pct: 0 }, {}].map((x) => ({ username: "Valid1", ...x })).concat([{ coins: 500, pct: 2 }, { coins: 500, pct: 2, username: "ab" }, { coins: 500, pct: 2, username: "has space" }, { coins: 500, pct: 2, username: "waytoolongname1" }])) {
      assert.equal((await post(s, u, "/api/account/welcome-setup", "POST", bad)).status, 400, JSON.stringify(bad));
    }
    const prompt = "Scout NBA props with verified stats only. Play Coins only.";
    assert.equal((await post(s, u, "/api/account/welcome-setup", "POST", { coins: 500, pct: 2, username: "WsOne", aiPrompt: "short" })).status, 400);
    const before = await (await fetch(s.origin + "/api/account/welcome-setup", { headers: { cookie: u.cookie } })).json();
    assert.equal(before.done, false);
    const ok = await post(s, u, "/api/account/welcome-setup", "POST", { coins: 500, pct: 2, username: "WsOne", aiPrompt: prompt });
    assert.equal(ok.status, 200);
    const j = await ok.json();
    assert.equal(j.already, false);
    assert.equal(j.sizing.bankroll, 500);
    assert.equal(j.sizing.unit, 10);
    assert.equal(j.saved.aiPrompt, prompt);
    const profile = await (await fetch(s.origin + "/api/account/profile", { headers: { cookie: u.cookie } })).json();
    assert.equal(profile.aiPrompt, prompt);
    assert.equal(profile.welcomeSetupComplete, true);
    const capGet = await (await fetch(s.origin + "/api/account/stake-cap", { headers: { cookie: u.cookie } })).json();
    assert.equal(capGet.maxStakePct, 2);
    // 100 and 10,000 are inclusive; every percentage 1-5 is accepted (checked on fresh members below)
    const again = await post(s, u, "/api/account/welcome-setup", "POST", { coins: 9000, pct: 5, username: "Other", aiPrompt: prompt });
    assert.equal(again.status, 200);
    const aj = await again.json();
    assert.equal(aj.already, true);
    assert.deepEqual(aj.saved, { coins: 500, pct: 2, username: "WsOne", aiPrompt: prompt }, "replay returns the ORIGINAL saved values");
    assert.equal(aj.sizing.bankroll, 500, "second call must not change or re-credit the balance");
    assert.equal(aj.sizing.unit, 10);
    // Profile: change the bankroll % only
    const cap = await post(s, u, "/api/account/stake-cap", "PUT", { maxStakePct: 3 });
    assert.equal(cap.status, 200);
    const home = await (await fetch(s.origin + "/api/home", { headers: { cookie: u.cookie } })).json();
    assert.equal(home.sizing.bankroll, 500);
    assert.equal(home.sizing.unit, 15);
  } finally { await s.stop(); }
});

test("username: reserved and duplicate names are refused", async () => {
  const s = await startServer();
  try {
    const a = await signup(s.origin, "un-a@example.com", "UN A");
    const b = await signup(s.origin, "un-b@example.com", "UN B");
    assert.equal((await post(s, a, "/api/account/welcome-setup", "POST", { coins: 500, pct: 2, username: "Admin" })).status, 409);
    assert.equal((await post(s, a, "/api/account/welcome-setup", "POST", { coins: 500, pct: 2, username: "HoopKing" })).status, 200);
    assert.equal((await post(s, b, "/api/account/welcome-setup", "POST", { coins: 500, pct: 2, username: "hoopking" })).status, 409);
    assert.equal((await post(s, b, "/api/account/welcome-setup", "POST", { coins: 500, pct: 2, username: "HoopKing2" })).status, 200);
  } finally { await s.stop(); }
});

test("bounds and every percentage choice, per member", async () => {
  const s = await startServer();
  try {
    const cases = [[100, 1, 1], [10000, 5, 500], [1000, 3, 30], [250, 4, 10]];
    for (const [i, [coins, pct, unit]] of cases.entries()) {
      const u = await signup(s.origin, `ws-b${i}@example.com`, "WS B" + i);
      const r = await post(s, u, "/api/account/welcome-setup", "POST", { coins, pct, username: "Bnd" + i });
      assert.equal(r.status, 200, `${coins}/${pct}`);
      const j = await r.json();
      assert.equal(j.sizing.bankroll, coins);
      assert.equal(j.sizing.unit, unit);
    }
  } finally { await s.stop(); }
});

test("existing/customised accounts and signed-out callers are untouched", async () => {
  const s = await startServer();
  try {
    const u = await signup(s.origin, "ws-old@example.com", "WS Old");
    // An account whose bankroll was already set in Settings is not brand new.
    const set = await post(s, u, "/api/settings", "PUT", { startBankroll: 777 });
    assert.equal(set.status, 200);
    const r = await post(s, u, "/api/account/welcome-setup", "POST", { coins: 5000, pct: 4, username: "OldUser" });
    assert.equal(r.status, 409);
    const home = await (await fetch(s.origin + "/api/home", { headers: { cookie: u.cookie } })).json();
    assert.equal(home.sizing.bankroll, 777);
    // Member A's save never touches member B.
    const a = await signup(s.origin, "ws-a@example.com", "WS A");
    const b = await signup(s.origin, "ws-c@example.com", "WS C");
    assert.equal((await post(s, a, "/api/account/welcome-setup", "POST", { coins: 2000, pct: 5, username: "AlphaA" })).status, 200);
    const hb = await (await fetch(s.origin + "/api/home", { headers: { cookie: b.cookie } })).json();
    assert.equal(hb.sizing.bankroll, 500);
    const anon = await fetch(s.origin + "/api/account/welcome-setup", { method: "POST", headers: { origin: s.origin, "content-type": "application/json" }, body: JSON.stringify({ coins: 500, pct: 2, username: "WsOne" }) });
    assert.ok([401, 403].includes(anon.status));
  } finally { await s.stop(); }
});
