import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { chromium, request } from "playwright";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PW = "local-browser-smoke-only";
const b64u = b => Buffer.from(b).toString("base64url");
const hash = pw => {
  const salt = randomBytes(16);
  return `pbkdf2-sha256$100000$${b64u(salt)}$${b64u(pbkdf2Sync(pw, salt, 100000, 32, "sha256"))}`;
};
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "court-kingz-browser-"));
const src = readFileSync(join(ROOT, "server.mjs"), "utf8");
const roleLine = '    roles: ["member"],\n    iat: nowSec,';
assert.equal(src.split(roleLine).length, 2, "test-login role line not found");
writeFileSync(join(work, "server.mjs"), src.replace(roleLine, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));

const freePort = () => new Promise(resolve => {
  const s = createServer();
  s.listen(0, () => { const port = s.address().port; s.close(() => resolve(port)); });
});
const port = await freePort();
const origin = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  PORT: String(port),
  SITE_ORIGIN: origin,
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  TEST_MEMBER_USER: "tester@example.com",
  TEST_MEMBER_PASSWORD_HASH: hash(PW),
  TEST_MEMBER_USER_2: "boss@example.com",
  TEST_MEMBER_PASSWORD_HASH_2: hash(PW),
  TEST_MEMBER_USER_3: "pilot@example.com",
  TEST_MEMBER_PASSWORD_HASH_3: hash(PW)
};
const child = spawn(process.execPath, ["server.mjs"], { cwd: work, env, stdio: ["ignore", "pipe", "pipe"] });
let serverOutput = "";
child.stdout.on("data", d => { serverOutput += String(d); });
child.stderr.on("data", d => { serverOutput += String(d); });
const waitServer = new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error("server startup timed out: " + serverOutput)), 15000);
  child.stdout.on("data", d => {
    if (String(d).includes("members server up")) { clearTimeout(timer); resolve(); }
  });
  child.once("exit", code => reject(new Error("server exited " + code + ": " + serverOutput)));
});
let browser;
let memberContext;
let adminApi;
try {
  await waitServer;
  browser = await chromium.launch({ headless: true, executablePath: process.env.PILOT_CHROMIUM_PATH || undefined });
  memberContext = await browser.newContext({ extraHTTPHeaders: { origin } });
  const login = async (api, username) => {
    const r = await api.post(origin + "/api/auth/test-login", { headers: { origin }, data: { username, password: PW } });
    assert.equal(r.status(), 200, "test login " + username);
  };
  await login(memberContext.request, "tester@example.com");
  adminApi = await request.newContext({ extraHTTPHeaders: { origin } });
  await login(adminApi, "boss@example.com");
  const pilotApi = await request.newContext({ extraHTTPHeaders: { origin } });
  await login(pilotApi, "pilot@example.com");
  for (const [api, username] of [[memberContext.request, "Tester_1"], [adminApi, "Boss_1"], [pilotApi, "Pilot_1"]]) {
    const r = await api.put(origin + "/api/profile", { headers: { origin }, data: { username } });
    assert.equal(r.status(), 200, "set test username " + username);
  }

  const ladderData = { player: "EXAMPLE Player", market: "Points", side: "over", line: 20.5, odds: "1.90", level: 1, game: "EXAMPLE game" };
  const makePost = async title => {
    const r = await memberContext.request.post(origin + "/api/forum/post", { headers: { origin }, data: { forum: "ladder", title, data: ladderData } });
    assert.equal(r.status(), 200, "create forum post");
    return (await r.json()).thread.id;
  };
  const pendingId = await makePost("EXAMPLE browser pending");
  const rejectedId = await makePost("EXAMPLE browser rejected");
  const approvedId = await makePost("EXAMPLE browser approved");
  assert.equal((await adminApi.post(origin + "/api/forum/reject", { headers: { origin }, data: { id: rejectedId, reason: "EXAMPLE browser rejection" } })).status(), 200);
  assert.equal((await adminApi.post(origin + "/api/forum/approve", { headers: { origin }, data: { id: approvedId } })).status(), 200);

  const page = await memberContext.newPage();
  const pageErrors = [];
  const legacyPendingRequests = [];
  const psPendingRequests = [];
  page.on("pageerror", e => pageErrors.push(e.message));
  page.on("request", r => {
    if (r.url().includes("/api/mh/pending")) legacyPendingRequests.push(r.url());
    if (r.url().includes("/api/ps/pending")) psPendingRequests.push(r.url());
  });
  await page.goto(origin + "/dashboard#/?member=court-kings", { waitUntil: "domcontentloaded" });
  await page.locator('.mb-side button[data-main-nav="court-kings"], .mb-tabbar button[data-main-nav="court-kings"]').first().waitFor();
  assert.equal(await page.locator('[data-main-nav="forums"]').count(), 0, "Hub tab stays hidden in the member nav");
  await page.goto(origin + "/hub", { waitUntil: "domcontentloaded" });
  await page.getByTestId("forums").waitFor().catch(async error => {
    console.error("Fixture navigation failed", new URL(page.url()).pathname, pageErrors, await page.locator("h1,h2").allTextContents());
    throw error;
  });
  await page.getByTestId("forums").getByRole("button", { name: "Ladder Challenge", exact: true }).click();

  const openThread = async id => {
    const card = page.locator(`[data-testid="forum-thread"][data-id="${id}"]`);
    await card.waitFor();
    await card.locator(".fm-title").click();
  };
  await openThread(pendingId);
  await page.getByText("Replies open after approval.", { exact: true }).waitFor();
  assert.equal(await page.locator('textarea[placeholder="Write a reply"]').count(), 0, "pending reply composer is hidden");

  await openThread(rejectedId);
  await page.getByText("Replies are closed on rejected posts.", { exact: true }).waitFor();
  assert.equal(await page.locator('textarea[placeholder="Write a reply"]').count(), 0, "rejected reply composer is hidden");

  await openThread(approvedId);
  const reply = page.locator('textarea[placeholder="Write a reply"]');
  await reply.waitFor();
  await reply.fill("EXAMPLE browser approved reply");
  await page.getByTestId("forum-reply-send").click();
  await page.getByText("EXAMPLE browser approved reply", { exact: true }).waitFor();

  await page.locator(".mb-side-i").filter({ hasText: "Settings" }).click();
  await page.getByTestId("settings-tab-tools").click();
  // Exercise the actual Settings picker through a normal test member session.
  const styleCard = page.getByTestId("settings-site-style");
  for (const [label, value, canvas] of [
    ["Red and black", "red", "rgb(8, 5, 6)"],
    ["Black", "black", "rgb(3, 3, 3)"],
    ["Black and green", "green", null],
  ]) {
    const button = styleCard.getByRole("button", {name:label, exact:true});
    await button.click();
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    assert.equal(await page.locator("html").getAttribute("data-site-style"), value);
    if (canvas) assert.equal(await page.locator("body").evaluate(el=>getComputedStyle(el).backgroundColor), canvas);
  }
  await page.locator('[data-set="calc-middle"]').click();
  await page.getByTestId("tool-middle").waitFor();
  const add = page.getByRole("button", { name: "Add to Pending", exact: true });
  await add.waitFor();
  assert.equal(await add.isDisabled(), true, "metadata is required before adding");
  await page.getByLabel("Under line").fill("13");
  await page.getByLabel("Subject / matchup").fill("EXAMPLE browser matchup");
  await page.getByLabel("Over bookmaker").fill("Sportsbet");
  await page.getByLabel("Under bookmaker").fill("Bet365");
  assert.equal(await add.isDisabled(), false, "valid middle plus required metadata enables add");
  await add.click();
  await page.getByText("Added to Pending Slips.", { exact: true }).waitFor();
  await add.click();
  await page.getByText("That middle is already in your Pending slips.", { exact: true }).waitFor();

  await page.getByTestId("settings-back").click();
  await page.getByTestId("settings-tab-tools").click();
  await page.locator('[data-set="slip"]').click();
  await page.locator(".ps-wrap").waitFor();
  await page.getByText("EXAMPLE browser matchup", { exact: true }).waitFor();
  assert.ok(psPendingRequests.length > 0, "new Pending Slips panel requested its member list");
  assert.ok(legacyPendingRequests.length > 0, "existing Middling Hub pending card remains mounted in Slip tab");
  const options = await page.locator("select option").allTextContents();
  assert.equal(options.some(x => /Kelly/i.test(x)), false, "no Kelly selection is exposed");

  assert.deepEqual(pageErrors, [], "browser page has no uncaught errors");
  console.log("Browser smoke PASS: pending/rejected reply composers hidden; approved reply works; Middle Calculator adds once; duplicate blocked; both pending panels mount; Kelly remains unavailable.");
} finally {
  if (memberContext) await memberContext.close().catch(() => {});
  if (browser) await browser.close().catch(() => {});
  if (adminApi) await adminApi.dispose().catch(() => {});
  child.kill("SIGTERM");
}

// Run the additive website foundations against their own isolated server.
// Keeping this in the existing browser gate also checks future main merges.
await import("./foundations-browser-smoke.mjs");
