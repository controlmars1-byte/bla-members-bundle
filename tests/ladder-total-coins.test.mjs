// Challenge Center total coins: signed-in members see their account bankroll, not a hardcoded 7,220.
// Run: node --test tests/ladder-total-coins.test.mjs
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

let ckTestCookieSeq = 0;
async function ckTestCookie(origin) {
  const email = "viewer" + Date.now() + "x" + (ckTestCookieSeq++) + "@example.com";
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName: "Viewer " + ckTestCookieSeq, password: "correct-horse" }),
  });
  return created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}


const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-ladder-coins-"));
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

async function signup(origin, email, displayName) {
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName, password: "correct-horse" }),
  });
  assert.equal(created.status, 201);
  return created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

test("challenge center total coins bind to the signed-in account bankroll", () => {
  const html = readFileSync(join(ROOT, "site/challenge-center.html"), "utf8");
  const ladderJs = readFileSync(join(ROOT, "site/gemini/challenge-ladder.js"), "utf8");
  const centerJs = readFileSync(join(ROOT, "site/gemini/challenge-center.js"), "utf8");
  assert.doesNotMatch(html, /7,220/);
  assert.doesNotMatch(html, /7220/);
  assert.match(html, /id="header-balance"/);
  assert.match(html, /data-ladder-total-coins/);
  assert.match(html, /data-ladder-total-coins-value[^>]*>\s*—/);
  assert.match(html, /paintAccountCoins\(true, state\.json\.bankroll\)/);
  assert.match(html, /paintAccountCoins\(false\)/);
  assert.match(ladderJs, /paintLadderTotalCoins\(true, personal\.json\.bankroll\)/);
  assert.match(ladderJs, /paintLadderTotalCoins\(false\)/);
  assert.match(centerJs, /refreshAccountCoins/);
  assert.match(centerJs, /state\.bankroll/);
  assert.match(html, /AI Tiffany Rocket Ladder Props/);
  assert.match(html, /Walker Kessler|challenge-ladder\.js/);
});

test("a signed-in member who starts with 500 coins has a 500 account bankroll, not 7,220", async () => {
  const s = await startServer();
  try {
    const guest = await fetch(s.origin + "/api/ladder/personal");
    assert.equal(guest.status, 401);

    const cookie = await signup(s.origin, "coins500@example.com", "Coins Five");
    const personal = await fetch(s.origin + "/api/ladder/personal", { headers: { cookie } });
    assert.equal(personal.status, 200);
    const state = await personal.json();
    assert.equal(state.bankroll, 500);
    assert.notEqual(state.bankroll, 7220);
    assert.equal(state.started, false);

    const started = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", startCoins: 50 }),
    });
    assert.equal(started.status, 200);
    const afterStart = await started.json();
    assert.equal(afterStart.balance, 50);
    assert.equal(afterStart.bankroll, 500);

    const home = await fetch(s.origin + "/api/home", { headers: { cookie } });
    assert.equal(home.status, 200);
    const homeJson = await home.json();
    assert.equal(homeJson.settings.startBankroll, 500);
    assert.equal(homeJson.sizing.bankroll, 500);

    const updated = await fetch(s.origin + "/api/settings", {
      method: "PUT",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ startBankroll: 750 }),
    });
    assert.equal(updated.status, 200);
    const afterUpdate = await (await fetch(s.origin + "/api/ladder/personal", { headers: { cookie } })).json();
    assert.equal(afterUpdate.bankroll, 750);

    const official = await (await fetch(s.origin + "/api/ladder/official", { headers: { cookie: await ckTestCookie(s.origin) } })).json();
    assert.equal(official.lastThreeProps[1].day, 6);
    assert.equal(official.lastThreeProps[1].outcome, "HIT");
    assert.equal(official.lastThreeProps[2].day, 5);
    assert.equal(official.lastThreeProps[2].outcome, "HIT");
    assert.equal(official.lastThreeProps[3].day, 4);
    assert.equal(official.lastThreeProps[3].outcome, "HIT");
    const day1 = (official.days || []).find((day) => day.day === 1);
    assert.ok(day1, "Day 1 official ladder card stays published");
    assert.ok(day1.result === "WON" || day1.statResult === "HIT" || day1.outcome === "HIT");

    const page = await (await fetch(s.origin + "/challenge-center", { headers: { cookie: await ckTestCookie(s.origin) } })).text();
    assert.doesNotMatch(page, /7,220/);
    assert.doesNotMatch(page, /7220/);
    assert.match(page, /id="header-balance"/);
    assert.match(page, /AI Tiffany Rocket Ladder Props/);
  } finally {
    await s.stop();
  }
});
