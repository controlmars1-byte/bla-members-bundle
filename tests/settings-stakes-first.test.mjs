// Settings opens on stake and betting-mode first, and selections save/load.
// Run: node --test tests/settings-stakes-first.test.mjs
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
const work = mkdtempSync(join(tmpdir(), "bla-settings-stakes-"));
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
    env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, NODE_ENV: "test" },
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

test("Settings markup puts stake and betting-mode first and keeps profile setup", () => {
  const settings = readFileSync(join(ROOT, "site/settings.html"), "utf8");
  const dash = readFileSync(join(ROOT, "site/index.html"), "utf8");
  const stakesJs = readFileSync(join(ROOT, "site/gemini/settings-stakes.js"), "utf8");
  const setupJs = readFileSync(join(ROOT, "site/gemini/profile-setup.js"), "utf8");
  const stakeAt = settings.indexOf('data-testid="settings-stake-mode"');
  const themeAt = settings.indexOf('data-testid="settings-site-theme"');
  const coinsAt = settings.indexOf('data-testid="settings-my-coins"');
  assert.ok(stakeAt > 0 && themeAt > stakeAt, "stake and betting mode is the first Settings section");
  assert.ok(coinsAt > themeAt, "later Settings sections stay after the stake section");
  assert.match(settings, /data-testid="settings-stake-2"/);
  assert.match(settings, /data-testid="settings-stake-4"/);
  assert.match(settings, /One-leg/);
  assert.match(settings, /Multis/);
  assert.match(settings, /Auto mode with AI/);
  assert.match(settings, /settings-stakes\.js/);
  assert.match(settings, /settings-stakes\.css/);
  assert.doesNotMatch(settings, /data-stake-cap-form|settings-max-stake|Max Stake % of Port/);
  assert.match(dash, /settings-stakes\.js/);
  assert.match(dash, /settings-stakes\.css/);
  assert.match(dash, /profile-setup\.js/);
  assert.match(stakesJs, /Choose your stakes/);
  assert.match(stakesJs, /data-testid="settings-stake-2"/);
  assert.match(stakesJs, /data-testid="settings-stake-4"/);
  assert.match(stakesJs, /One-leg/);
  assert.match(stakesJs, /Multis/);
  assert.match(stakesJs, /Auto mode with AI/);
  assert.match(stakesJs, /\/api\/account\/stake-cap/);
  assert.match(stakesJs, /\/api\/bot-hub/);
  assert.match(stakesJs, /settings-hub/);
  assert.match(setupJs, /Set up your profile/);
  assert.match(setupJs, /completeSetup: true/);
});

test("stake and betting-mode selections save and load through existing APIs", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "stakes@example.com", displayName: "Stake King", password: "correct-horse", maxStakePct: 2 }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);

    const welcome = await (await fetch(s.origin + "/api/account/welcome-setup", { headers: { cookie } })).json();
    assert.equal(welcome.done, false);

    const setup = await fetch(s.origin + "/api/account/welcome-setup", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ coins: 500, pct: 2, username: "StakeKing", aiPrompt: "Scout NBA props with verified stats only. Play Coins only." }),
    });
    assert.equal(setup.status, 200);
    assert.equal((await setup.json()).saved.aiPrompt, "Scout NBA props with verified stats only. Play Coins only.");

    const capBefore = await (await fetch(s.origin + "/api/account/stake-cap", { headers: { cookie } })).json();
    assert.equal(capBefore.maxStakePct, 2);
    assert.deepEqual(capBefore.allowed, [1, 2, 3, 4, 5]);

    const hubBefore = await (await fetch(s.origin + "/api/bot-hub", { headers: { cookie } })).json();
    assert.equal(hubBefore.yourBot.unitMode, "single");

    const saveStake = await fetch(s.origin + "/api/account/stake-cap", {
      method: "PUT",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ maxStakePct: 4 }),
    });
    assert.equal(saveStake.status, 200);
    assert.equal((await saveStake.json()).maxStakePct, 4);

    const saveMode = await fetch(s.origin + "/api/bot-hub", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ ladderPath: "personal", unitMode: "parlay", ladderPct: 2, stakePct: 2 }),
    });
    assert.equal(saveMode.status, 200);
    assert.equal((await saveMode.json()).yourBot.unitMode, "parlay");

    const saveAuto = await fetch(s.origin + "/api/bot-hub", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ ladderPath: "personal", unitMode: "tiffany", ladderPct: 2, stakePct: 2 }),
    });
    assert.equal(saveAuto.status, 200);
    assert.equal((await saveAuto.json()).yourBot.unitMode, "tiffany");

    const capAfter = await (await fetch(s.origin + "/api/account/stake-cap", { headers: { cookie } })).json();
    const hubAfter = await (await fetch(s.origin + "/api/bot-hub", { headers: { cookie } })).json();
    assert.equal(capAfter.maxStakePct, 4);
    assert.equal(hubAfter.yourBot.unitMode, "tiffany");

    const settingsPage = await fetch(s.origin + "/settings", { headers: { cookie } });
    assert.equal(settingsPage.status, 200);
    const html = await settingsPage.text();
    assert.match(html, /data-testid="settings-stake-mode"/);
    assert.ok(html.indexOf('data-testid="settings-stake-mode"') < html.indexOf('data-testid="settings-site-theme"'));
  } finally {
    await s.stop();
  }
});
