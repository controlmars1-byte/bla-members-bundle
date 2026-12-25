// Real-browser smoke: the "Start free, no card" button leads to a form that makes a no-card free account.
// Run: node --test tests/free-join-browser.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:net";
const { chromium } = await import("playwright").catch(() => ({}));

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-whop-gate-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const WEBHOOK_SECRET = "ws_test_court_kingz_membership_gate_secret";
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_WEBHOOK_SECRET: WEBHOOK_SECRET,
  ADMIN_EMAILS: "owner@example.com",
  BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json",
};
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

async function startServer(extra = {}) {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: work,
    env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, ...extra },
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
  const cookieOf = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, cookieOf, stop };
}


test("browser: Start free, no card -> /join form -> free account -> signed in to the dashboard", { skip: !chromium }, async () => {
  const s = await startServer();
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ["--no-sandbox"] });
  try {
    const page = await (await browser.newContext()).newPage();
    await page.goto(s.origin + "/signup");
    const cta = page.locator("a", { hasText: "Start free, no card" }).first();
    assert.equal(await cta.getAttribute("href"), "/join");
    await cta.click();
    await page.waitForURL("**/join");
    assert.equal(await page.locator("[data-testid=free-signup-form]").count(), 1, "the form is on the page");
    assert.equal(await page.locator("input[type=email]").count(), 1);
    // A short password is refused before anything is sent.
    await page.fill("#js-email", "smoke.test@example.com");
    await page.fill("#js-pass", "short");
    await page.click("button[type=submit]");
    assert.match(await page.locator("[data-si-msg]").innerText(), /8 characters/);
    await page.fill("#js-pass", "correct-horse-1");
    const answer = async (pg) => { await pg.waitForFunction(() => /\d+ \+ \d+/.test(document.querySelector("[data-check-label]").textContent)); const m = /(\d+) \+ (\d+)/.exec(await pg.locator("[data-check-label]").innerText()); await pg.fill("#js-check", String(Number(m[1]) + Number(m[2]))); };
    assert.equal(await page.locator("#js-stay").isChecked(), true, "Stay signed in is ticked by default");
    await answer(page);
    await Promise.all([page.waitForURL("**/dashboard**", { timeout: 15000 }), page.click("button[type=submit]")]);
    const session = await page.request.get(s.origin + "/api/session");
    assert.equal(session.status(), 200, "signed in after creating the free account");
    // The same email can't start a second free month.
    const other = await (await browser.newContext()).newPage();
    await other.goto(s.origin + "/join");
    await other.fill("#js-email", "Smoke.Test+again@example.com");
    await other.fill("#js-pass", "correct-horse-2");
    await other.waitForFunction(() => /\d+ \+ \d+/.test(document.querySelector("[data-check-label]").textContent)); const mm = /(\d+) \+ (\d+)/.exec(await other.locator("[data-check-label]").innerText()); await other.fill("#js-check", String(Number(mm[1]) + Number(mm[2])));
    await other.click("button[type=submit]");
    await other.waitForFunction(() => /already used its free month/.test(document.querySelector("[data-si-msg]").textContent));
  } finally {
    await browser.close();
    await s.stop();
  }
});
