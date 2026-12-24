// Starting Coins: chosen once, 10,000 on monthly, no plan limit on yearly. Top-up stays off unless both Render settings are present.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { randomBytes, createHmac } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SECRET = "test-webhook-secret", YEARLY = "plan_testyearly", MONTHLY = "plan_testmonthly", TOPUP = "plan_testtopup";
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
async function start(extra = {}) {
  const work = mkdtempSync(join(tmpdir(), "ck-coins-"));
  writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
  for (const f of ["site", "lolnba-route.mjs"]) symlinkSync(join(ROOT, f), join(work, f));
  const port = await freePort(), origin = `http://localhost:${port}`;
  const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
  const child = spawn(process.execPath, ["server.mjs"], { cwd: work, stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PORT: String(port), SITE_ORIGIN: origin,
    DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"), SESSION_SECRET: randomBytes(36).toString("base64url"), BLA_LADDER_NO_TIMER: "1",
    BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json", WHOP_TEST_PAID_EMAILS: "*@example.com", WHOP_API_KEY: "", WHOP_WEBHOOK_SECRET: SECRET, WHOP_SEASON_PLAN_ID: YEARLY, WHOP_MONTHLY_PLAN_ID: MONTHLY, ...extra } });
  let out = "";
  child.stderr.on("data", (d) => { out += d; });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error(out)), 20000); child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } }); child.once("exit", () => rej(new Error(out))); });
  const call = async (path, method = "GET", payload, cookie = "") => { const r = await fetch(origin + path, { method, headers: { origin, cookie, "content-type": "application/json" }, body: payload && JSON.stringify(payload) }); return { status: r.status, json: await r.json().catch(() => ({})), r }; };
  return { call, stop: () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); }),
    async member(email) { const c = await call("/api/auth/signup", "POST", { email, displayName: email.split("@")[0], password: "correct-horse", maxStakePct: 2 }); assert.equal(c.status, 201); const cookie = c.r.headers.getSetCookie().map((x) => x.split(";")[0]).join("; "); return (p, m, b) => call(p, m, b, cookie); },
    async whop(type, data) { const raw = JSON.stringify({ type, data }), id = "msg_1", ts = String(Math.floor(Date.now() / 1000)); const sig = createHmac("sha256", SECRET).update(id + "." + ts + "." + raw).digest("base64"); return (await fetch(origin + "/api/whop/webhook", { method: "POST", headers: { "webhook-id": id, "webhook-timestamp": ts, "webhook-signature": "v1," + sig }, body: raw })).status; } };
}
const setup = (coins, username) => ["/api/account/welcome-setup", "POST", { coins, pct: 2, username }];
const bankroll = async (as) => (await as("/api/home")).json.sizing.bankroll;

test("monthly stops at 10,000 and yearly has no plan limit", async () => {
  const s = await start();
  try {
    assert.equal(await s.whop("membership.activated", { user: { email: "y@example.com" }, plan_id: YEARLY, status: "active" }), 200);
    assert.equal(await s.whop("membership.activated", { user: { email: "m@example.com" }, plan_id: MONTHLY, status: "active" }), 200);
    const y = await s.member("y@example.com"), m = await s.member("m@example.com"), unknown = await s.member("u@example.com");
    assert.equal((await y("/api/account/welcome-setup")).json.maxCoins, 10000000);
    for (const as of [m, unknown]) { assert.equal((await as("/api/account/welcome-setup")).json.maxCoins, 10000); assert.equal((await as(...setup(10001, "Too1"))).status, 400); }
    assert.equal((await y(...setup(10000001, "Yearly1"))).status, 400);
    assert.equal((await y(...setup(250000, "Yearly1"))).status, 200);
    assert.equal(await bankroll(y), 250000);
  } finally { await s.stop(); }
});
test("starting Coins are chosen once; Settings can't add more", async () => {
  const s = await start();
  try {
    const a = await s.member("a@example.com");
    assert.equal((await a(...setup(500, "OnceA"))).status, 200);
    assert.equal((await a("/api/settings", "PUT", { startBankroll: 9000 })).status, 409);
    assert.equal((await a("/api/settings", "PUT", { startBankroll: 500, unitPct: 0.03 })).status, 200, "unit % still changes");
    assert.equal(await bankroll(a), 500);
    const b = await s.member("b@example.com");
    assert.equal((await b("/api/settings", "PUT", { startBankroll: 10001 })).status, 400);
    assert.equal((await b("/api/settings", "PUT", { startBankroll: 750 })).status, 200);
    assert.equal((await b("/api/settings", "PUT", { startBankroll: 800 })).status, 409);
  } finally { await s.stop(); }
});
test("top-up is off by default, even with a payment", async () => {
  const s = await start({ WHOP_TOPUP_PLAN_ID: TOPUP });
  try {
    const a = await s.member("a@example.com");
    await s.whop("payment.succeeded", { id: "pay_1", user: { email: "a@example.com" }, plan_id: TOPUP, status: "paid" });
    assert.equal((await a("/api/account/coin-topup")).json.enabled, false);
    assert.equal((await a("/api/account/coin-topup", "POST", { coins: 500 })).status, 409);
  } finally { await s.stop(); }
});
test("when switched on, one payment gives one top-up, only near zero, and never a membership", async () => {
  const s = await start({ WHOP_TOPUP_PLAN_ID: TOPUP, CK_COIN_TOPUP: "on" });
  try {
    const a = await s.member("a@example.com"), pay = { id: "pay_1", user: { email: "a@example.com" }, plan_id: TOPUP };
    const top = (coins) => a("/api/account/coin-topup", "POST", { coins });
    assert.equal((await top(500)).status, 409, "still has 500 Coins");
    assert.equal((await a("/api/settings", "PUT", { startBankroll: 10 })).status, 200);
    assert.equal((await top(500)).status, 402, "no payment yet");
    await s.whop("payment.succeeded", pay); await s.whop("payment.succeeded", pay);
    assert.equal((await top(10001)).status, 400);
    assert.equal((await top(40 + 60)).status, 200);
    assert.equal(await bankroll(a), 110);
    assert.equal((await top(500)).status, 409);
    await s.whop("payment.succeeded", { id: "pay_2", user: { email: "nobody@else.test" }, plan_id: TOPUP });
    const blocked = await s.call("/api/auth/signup", "POST", { email: "nobody@else.test", displayName: "No", password: "correct-horse", maxStakePct: 2 });
    assert.notEqual(blocked.status, 201, "a top-up payment is not a membership");
  } finally { await s.stop(); }
});
