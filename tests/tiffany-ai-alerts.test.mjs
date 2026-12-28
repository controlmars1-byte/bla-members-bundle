// Tiffany AI bet alerts: public JSON endpoint, deterministic alertId, and in-site bell/prompt.
// Run: node --test tests/tiffany-ai-alerts.test.mjs
import { unsettledLadderView } from './helpers/unsettled-day6.mjs';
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
import {
  ckOfficialLadderView,
  ckTiffanyAlertLadderBet,
  ckTiffanyAlertUnitValueBet,
  ckTiffanyAlertMessage,
  CK_TIFFANY_UNIT_VALUE_PRO,
} from "../site/ladder-official.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-tiffany-alerts-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_TEST_PAID_EMAILS: "*@example.com",
};
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

async function startServer() {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: work,
    env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json" },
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

test("alert helpers post a published pending pick; Unit Value stays empty", () => {
  assert.equal(ckTiffanyAlertLadderBet(ckOfficialLadderView()), null, "a settled Level 6 is no longer a waiting bet");
  const official = unsettledLadderView();
  assert.equal(official.level, 6);
  const ladder = ckTiffanyAlertLadderBet(official);
  assert.equal(ladder.pick, "Shai Gilgeous-Alexander Over 29.5 Points");
  assert.equal(ladder.odds, 1.9);
  assert.equal(ladder.status, "PENDING");
  assert.equal(CK_TIFFANY_UNIT_VALUE_PRO, null);
  assert.equal(ckTiffanyAlertUnitValueBet(null), null);
  assert.equal(ckTiffanyAlertMessage(null, null), "No Tiffany AI bets are waiting right now.");
  const sample = { leg: 6, level: 6, player: "Example", pick: "Example 8+ Rebounds", status: "PENDING" };
  assert.equal(ckTiffanyAlertMessage(sample, null), "Tiffany AI posted 1 bet waiting: Ladder Challenge");
  assert.equal(ckTiffanyAlertMessage(sample, { pick: "Example" }), "Tiffany AI posted 2 bets waiting: Ladder Challenge + Unit Value Pro");
});

test("GET /api/tiffany-ai/alerts needs sign-in and returns cache-busted live Tiffany JSON", async () => {
  const s = await startServer();
  try {
    assert.equal((await fetch(s.origin + "/api/tiffany-ai/alerts")).status, 401);
    const made = await fetch(s.origin + "/api/auth/signup", { method: "POST", headers: { origin: s.origin, "content-type": "application/json" }, body: JSON.stringify({ email: "alerts@example.com", displayName: "Alerts", password: "correct-horse" }) });
    const headers = { cookie: made.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") };
    const res = await fetch(s.origin + "/api/tiffany-ai/alerts", { headers });
    assert.equal(res.status, 200);
    assert.match(String(res.headers.get("cache-control") || ""), /no-store/);
    assert.match(String(res.headers.get("content-type") || ""), /application\/json/);
    const json = await res.json();
    assert.equal(typeof json.alertId, "string");
    assert.ok(json.alertId.length >= 16);
    assert.equal(typeof json.updatedAt, "string");
    assert.ok(Number.isFinite(Date.parse(json.updatedAt)));
    assert.equal(json.ladderChallenge, null);
    assert.equal(json.unitValuePro, null);
    assert.equal(json.activeCount, 0);
    assert.match(json.message, /No Tiffany AI bets are waiting/);
    const again = await (await fetch(s.origin + "/api/tiffany-ai/alerts", { headers })).json();
    assert.equal(again.alertId, json.alertId);
    assert.equal(again.updatedAt, json.updatedAt);
  } finally {
    await s.stop();
  }
});

test("alert bell, bot banner hooks, and Grok Bot hourly prompt are wired without restoring the old BELL control", () => {
  const js = readFileSync(join(ROOT, "site/gemini/ck-tiffany-alerts.js"), "utf8");
  const nav = readFileSync(join(ROOT, "site/gemini/ck-nav.js"), "utf8");
  const bot = readFileSync(join(ROOT, "site/bot.html"), "utf8");
  const landing = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  assert.match(js, /\/api\/tiffany-ai\/alerts/);
  assert.match(js, /ck\.tiffany\.alert\.lastSeenId/);
  assert.match(js, /Auto-Check with Grok Bot \(Every Hour\)/);
  assert.match(js, /api\/bot\/alerts every hour/); assert.match(js, /Never press Place Bet, submit or confirm a bet/); assert.match(js, /Never ask for or store a password/);
  assert.match(js, /https:\/\/court-kingz.com\/api\/tiffany-ai\/alerts and/);
  assert.match(js, /data-ck-tiffany-alert-bell/);
  assert.match(js, /Mark as read/);
  assert.match(nav, /ck-tiffany-alerts\.js/);
  assert.match(bot, /ck-tiffany-alerts\.js/);
  assert.match(readFileSync(join(ROOT, "site/index.html"), "utf8"), /ck-tiffany-alerts\.js/);
  assert.doesNotMatch(landing, /data-notify|bell-btn|>BELL</);
  assert.doesNotMatch(js, /bell-btn|>BELL</);
});
