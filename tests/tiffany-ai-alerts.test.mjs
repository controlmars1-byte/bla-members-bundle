// Tiffany AI bet alerts: public JSON endpoint, deterministic alertId, and in-site bell/prompt.
// Run: node --test tests/tiffany-ai-alerts.test.mjs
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

test("alert helpers map the live Day 5 Ladder Challenge wait and leave unpublished Unit Value empty", () => {
  const official = ckOfficialLadderView();
  const ladder = ckTiffanyAlertLadderBet(official);
  assert.equal(ladder.leg, 5);
  assert.equal(ladder.level, 5);
  assert.equal(ladder.player, "Dyson Daniels");
  assert.equal(ladder.pick, "Dyson Daniels 8+ Rebounds");
  assert.equal(ladder.market, "Rebounds");
  assert.equal(ladder.line, "8+");
  assert.equal(ladder.odds, 1.56);
  assert.equal(ladder.bookmaker, null);
  assert.equal(ladder.status, "PENDING");
  assert.equal(CK_TIFFANY_UNIT_VALUE_PRO, null);
  assert.equal(ckTiffanyAlertUnitValueBet(null), null);
  assert.equal(ckTiffanyAlertMessage(ladder, null), "Tiffany AI posted 1 bet waiting: Ladder Challenge");
  assert.equal(ckTiffanyAlertMessage(ladder, { pick: "Example" }), "Tiffany AI posted 2 bets waiting: Ladder Challenge + Unit Value Pro");
});

test("GET /api/tiffany-ai/alerts returns cache-busted live Tiffany JSON", async () => {
  const s = await startServer();
  try {
    const res = await fetch(s.origin + "/api/tiffany-ai/alerts");
    assert.equal(res.status, 200);
    assert.match(String(res.headers.get("cache-control") || ""), /no-store/);
    assert.match(String(res.headers.get("content-type") || ""), /application\/json/);
    const json = await res.json();
    assert.equal(typeof json.alertId, "string");
    assert.ok(json.alertId.length >= 16);
    assert.equal(typeof json.updatedAt, "string");
    assert.ok(Number.isFinite(Date.parse(json.updatedAt)));
    assert.equal(json.ladderChallenge.player, "Dyson Daniels");
    assert.equal(json.ladderChallenge.line, "8+");
    assert.equal(json.ladderChallenge.odds, 1.56);
    assert.equal(json.ladderChallenge.status, "PENDING");
    assert.equal(json.unitValuePro, null);
    assert.equal(json.activeCount, 1);
    assert.equal(json.message, "Tiffany AI posted 1 bet waiting: Ladder Challenge");
    const again = await (await fetch(s.origin + "/api/tiffany-ai/alerts")).json();
    assert.equal(again.alertId, json.alertId);
    assert.equal(again.updatedAt, json.updatedAt);
  } finally {
    await s.stop();
  }
});

test("alert bell, bot banner hooks, and Grok Bot 2-hour prompt are wired without restoring the old BELL control", () => {
  const js = readFileSync(join(ROOT, "site/gemini/ck-tiffany-alerts.js"), "utf8");
  const nav = readFileSync(join(ROOT, "site/gemini/ck-nav.js"), "utf8");
  const bot = readFileSync(join(ROOT, "site/bot.html"), "utf8");
  const landing = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  assert.match(js, /\/api\/tiffany-ai\/alerts/);
  assert.match(js, /ck\.tiffany\.alert\.lastSeenId/);
  assert.match(js, /Auto-Check with Grok Bot \(Every 2 Hours\)/);
  assert.match(js, /https:\/\/court-kingz.com\/api\/tiffany-ai\/alerts every 2 hours/);
  assert.match(js, /data-ck-tiffany-alert-bell/);
  assert.match(js, /Mark as read/);
  assert.match(nav, /ck-tiffany-alerts\.js/);
  assert.match(bot, /ck-tiffany-alerts\.js/);
  assert.match(readFileSync(join(ROOT, "site/index.html"), "utf8"), /ck-tiffany-alerts\.js/);
  assert.doesNotMatch(landing, /data-notify|bell-btn|>BELL</);
  assert.doesNotMatch(js, /bell-btn|>BELL</);
});
