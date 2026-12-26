// Bankroll % lives on Profile, saves through the existing stake-cap API, and is gone from Settings.
import test from "node:test";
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
const read = (p) => readFileSync(join(ROOT, p), "utf8");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "ck-profile-bankroll-"));
writeFileSync(join(work, "server.mjs"), read("server.mjs"));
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

test("Profile hosts bankroll %, Settings does not, and Info is its own page", () => {
  const profile = read("site/profile.html");
  const settings = read("site/settings.html");
  const info = read("site/info.html");
  const script = read("site/gemini/profile-bankroll.js");
  assert.match(profile, /id="profile-bankroll"/);
  assert.match(profile, /profile-bankroll\.js/);
  assert.match(profile, /Save bankroll %/);
  for (const n of [1, 2, 3, 4, 5]) assert.match(profile, new RegExp(`data-bankroll-pct="${n}"`));
  assert.match(script, /\/api\/account\/stake-cap/);
  assert.match(script, /maxStakePct/);
  assert.doesNotMatch(settings, /data-stake-cap-form|settings-max-stake|Max Stake % of Port/);
  assert.doesNotMatch(settings, /id="settings-info"/);
  assert.match(settings, /href="\/info"/);
  assert.match(info, /How COURT KINGZ works/);
  assert.match(info, /id="signal-results-info"/);
  assert.match(read("site/court-kings/scorecard.js"), /href="\/info\?slate=/);
});

test("bankroll % loads and saves from Profile through the existing stake-cap API", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "bankroll@example.com", displayName: "Bankroll", password: "correct-horse", maxStakePct: 2 }),
    });
    assert.equal(created.status, 201);
    const cookie = created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

    const profile = await fetch(s.origin + "/profile", { headers: { cookie } });
    assert.equal(profile.status, 200);
    assert.match(await profile.text(), /Bankroll %/);

    const settings = await fetch(s.origin + "/settings", { headers: { cookie } });
    assert.equal(settings.status, 200);
    const settingsHtml = await settings.text();
    assert.match(settingsHtml, /My Coins/);
    assert.doesNotMatch(settingsHtml, /Max Stake % of Port/);

    const before = await (await fetch(s.origin + "/api/account/stake-cap", { headers: { cookie } })).json();
    assert.equal(before.maxStakePct, 2);

    const saved = await fetch(s.origin + "/api/account/stake-cap", {
      method: "PUT",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ maxStakePct: 4 }),
    });
    assert.equal(saved.status, 200);
    assert.equal((await saved.json()).maxStakePct, 4);

    const after = await (await fetch(s.origin + "/api/account/stake-cap", { headers: { cookie } })).json();
    assert.equal(after.maxStakePct, 4);
    const home = await (await fetch(s.origin + "/api/home", { headers: { cookie } })).json();
    assert.equal(home.sizing.unit, Math.round(home.sizing.bankroll * 0.04 * 100) / 100);

    const info = await fetch(s.origin + "/info", { headers: { cookie } });
    assert.equal(info.status, 200);
    assert.match(await info.text(), /Signal Results/);
  } finally {
    await s.stop();
  }
});
