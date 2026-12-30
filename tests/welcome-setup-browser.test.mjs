import { PROVIDER_PROMPT } from '../site/court-kings/provider-prompts.mjs';
// Browser: transparent post-sign-in setup overlay validates and saves username, AI prompt, Play Coins, and 1-5%.
// Run: node --test tests/welcome-setup-browser.test.mjs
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
const { chromium } = await import("playwright").catch(() => ({}));

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-setup-overlay-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_TEST_PAID_EMAILS: "*@example.com",
  BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json",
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

function cookiePairs(res) {
  return res.headers.getSetCookie().map((c) => {
    const [nv] = c.split(";");
    const eq = nv.indexOf("=");
    return { name: nv.slice(0, eq), value: nv.slice(eq + 1) };
  });
}

async function signup(origin, email, displayName, password) {
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName, password, maxStakePct: 2 }),
  });
  assert.equal(created.status, 201, JSON.stringify(await created.clone().json().catch(() => ({}))));
  return cookiePairs(created);
}

async function openSignedIn(browser, origin, cookies, viewport) {
  const context = await browser.newContext({ viewport, extraHTTPHeaders: { origin } });
  await context.addCookies(cookies.map((c) => ({ ...c, url: origin })));
  // Do not send mock member activity to external analytics or wait on third-party CDNs.
  await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await context.newPage();
  return { context, page };
}

test("browser: transparent setup overlay appears after sign-in, saves 4 fields, and stays dismissed", { skip: !chromium, timeout: 120000 }, async () => {
  const s = await startServer();
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ["--no-sandbox"] });
  const password = randomBytes(12).toString("base64url");
  const prompt = "Scout NBA props with verified stats only. Play Coins only.";
  try {
    const cookies = await signup(s.origin, "overlay1@example.com", "Overlay One", password);
    const { context, page } = await openSignedIn(browser, s.origin, cookies, { width: 1280, height: 800 });
    await page.goto(s.origin + "/dashboard#/?member=court-kings", { waitUntil: "domcontentloaded" });
    const overlay = page.getByTestId("ck-welcome-popup");
    await overlay.waitFor({ timeout: 20000 });
    assert.equal(await page.getByTestId("profile-setup-modal").count(), 0, "profile-setup modal does not stack on the setup overlay");
    const blur = await page.locator(".cks-wp-backdrop").evaluate((el) => getComputedStyle(el).backdropFilter || getComputedStyle(el).webkitBackdropFilter);
    assert.match(String(blur), /blur\(/);
    assert.equal(await overlay.getByTestId("ck-welcome-username").count(), 1);
    assert.equal(await overlay.getByTestId("ck-welcome-prompt").count(), 1);
    assert.equal(await overlay.getByTestId("ck-welcome-prompt").inputValue(), PROVIDER_PROMPT);
    assert.equal(await overlay.getByTestId("ck-welcome-coins").count(), 1);
    for (const p of [1, 2, 3, 4, 5]) assert.equal(await overlay.getByTestId("ck-welcome-pct-" + p).count(), 1);
    assert.match(await overlay.innerText(), /Play Coins/);
    assert.doesNotMatch(await overlay.innerText(), /guaranteed|sure win|proven/i);

    await overlay.getByTestId("ck-welcome-username").fill("ab");
    await overlay.getByTestId("ck-welcome-prompt").fill("too short");
    await overlay.getByTestId("ck-welcome-coins").fill("50");
    assert.equal(await overlay.getByTestId("ck-welcome-save").isDisabled(), true);

    await overlay.getByTestId("ck-welcome-username").fill("OverlayAce");
    await overlay.getByTestId("ck-welcome-prompt").fill(prompt);
    await overlay.getByTestId("ck-welcome-coins").fill("750");
    await overlay.getByTestId("ck-welcome-pct-4").click();
    assert.equal(await overlay.getByTestId("ck-welcome-save").isDisabled(), false);
    await overlay.getByTestId("ck-welcome-save").click();
    await overlay.waitFor({ state: "detached", timeout: 15000 }).catch(async () => {
      await page.getByTestId("ck-welcome-popup").waitFor({ state: "hidden", timeout: 5000 });
    });

    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    assert.equal(await page.getByTestId("ck-welcome-popup").count(), 0, "overlay stays dismissed after setup is saved");

    await page.goto(s.origin + "/profile", { waitUntil: "domcontentloaded" });
    await page.getByTestId("profile-saved-username").filter({ hasText: "OverlayAce" }).waitFor();
    assert.match(await page.getByTestId("profile-saved-coins").innerText(), /750/);
    assert.match(await page.getByTestId("profile-saved-pct").innerText(), /4%/);
    assert.equal(await page.getByTestId("profile-saved-prompt").inputValue(), prompt);

    await page.goto(s.origin + "/settings", { waitUntil: "domcontentloaded" });
    // One settings page: the account cards and the guides are both on the dashboard Settings tab.
    assert.match(page.url(), /\/dashboard#\/\?member=settings/);
    await page.getByTestId("my-coins-balance").filter({ hasText: /\d/ }).waitFor();
    assert.equal(await page.getByTestId("settings-saved-setup").count(), 0);
    await page.getByTestId("settings-ai-mode").waitFor();
    await page.getByTestId("settings-change-password").waitFor();
    assert.equal(await page.getByTestId("settings-nba-guides").isVisible(), false);
    if (process.env.ARTIFACT_DIR) await page.screenshot({ path: process.env.ARTIFACT_DIR + "/one-settings.png", fullPage: true });
    await page.getByTestId("settings-tab-info").click();
    await page.getByTestId("settings-nba-guides").waitFor();
    assert.equal(await page.getByTestId("settings-change-password").isVisible(), false);
    if (process.env.ARTIFACT_DIR) await page.screenshot({ path: process.env.ARTIFACT_DIR + "/one-info.png", fullPage: true });
    await page.goto(s.origin + "/info?slate=2026-12-26&signal=King#signal-results-info", { waitUntil: "domcontentloaded" });
    await page.locator("#signal-results-audit").filter({ hasText: /2026-12-26 · King Props/ }).waitFor({ timeout: 20000 });
    assert.match(page.url(), /\/dashboard#\/\?member=settings/);

    await page.goto(s.origin + "/profile", { waitUntil: "domcontentloaded" });
    await page.getByTestId("profile-bankroll").waitFor();
    assert.equal(await page.locator("[data-bankroll-pct='4']").getAttribute("aria-pressed"), "true");

    await page.goto(s.origin + "/dashboard#/?member=bot", { waitUntil: "domcontentloaded" });
    await page.getByTestId("ckai-grok-textarea").waitFor({ timeout: 15000 });
    await page.waitForFunction((want) => document.querySelector("[data-testid=ckai-grok-textarea]")?.value === want, PROVIDER_PROMPT);
    await context.close();

    const mobileCookies = await signup(s.origin, "overlay2@example.com", "Overlay Two", password);
    const mobile = await openSignedIn(browser, s.origin, mobileCookies, { width: 390, height: 844 });
    await mobile.page.goto(s.origin + "/dashboard#/?member=court-kings", { waitUntil: "domcontentloaded" });
    const phoneOverlay = mobile.page.getByTestId("ck-welcome-popup");
    await phoneOverlay.waitFor({ timeout: 20000 });
    const box = await phoneOverlay.boundingBox();
    assert.ok(box && box.width <= 390 && box.height <= 844, "overlay fits a 390x844 phone");
    assert.equal(await mobile.page.getByTestId("profile-setup-modal").count(), 0);
    await mobile.context.close();
  } finally {
    await browser.close();
    await s.stop();
  }
});
