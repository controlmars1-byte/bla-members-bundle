// Challenge Center total coins: signed-in members see their account bankroll, not a hardcoded 7,220.
// Run: node --test tests/ladder-total-coins.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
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

const html = readFileSync(join(ROOT, "site/challenge-center.html"), "utf8");
const centerJs = readFileSync(join(ROOT, "site/gemini/challenge-center.js"), "utf8");

test("only the original court heading, one nested balance and the primary profile chip remain", () => {
  assert.doesNotMatch(html, /Weekly NBA Ladder Bonus|Rule the court\. Every court has a king|hud-fps-tier|hud\.tierText/);
  const arena = html.match(/<section class="sa-arena\b[\s\S]*?<\/section>/)?.[0];
  assert.match(arena, /<h1 id="ladder-arena-title" class="sr-only">NBA Ladder Challenge 10 Levels<\/h1>/, "title is for screen readers only");
  assert.doesNotMatch(arena, /data-ladder-total-coins|header-balance/, "the court shows game tokens only, never the coin balance");
  const picker = html.slice(html.indexOf('data-ladder-picker'));
  assert.match(html, /body > header\.ck-page-nav > \.ck-page-brand > img \{ transform: scale\(1\.3\)/, "bigger logo takes no layout space");
  assert.match(picker, /data-ladder-total-coins hidden role="status"[\s\S]*?Your Coins<\/span> <span[^>]*>\$<span id="header-balance" data-ladder-total-coins-value>—/);
  assert.equal((html.match(/id="header-balance"/g) || []).length, 1);
  assert.match(html, /<header class="ck-page-nav\b[\s\S]*?<a class="ck-profile-chip" href="\/profile" data-signed-in hidden data-profile-chip/);
  assert.equal((html.match(/ hidden data-profile-chip>/g) || []).length, 1);
  assert.match(html, /id="ladder-canvas"/);
  assert.match(html, /AI LADDER CHALLENGE PROPS/);
  assert.match(html, /id="hud-main-mult"/);
});

function mountBalance(responseFor) {
  const pill = { hidden: true };
  const amount = { textContent: "—" };
  const calls = [];
  let refresh;
  runInNewContext(centerJs, {
    document: {
      querySelector: (selector) => selector === "[data-ladder-total-coins]" ? pill : null,
      getElementById: (id) => id === "header-balance" ? amount : null,
    },
    window: { CKLiveRefresh: { register: (fn) => { refresh = fn; } } },
    fetch: async (url, options) => {
      assert.equal(options.credentials, "same-origin");
      assert.equal(options.cache, "no-store");
      assert.equal(options.method, undefined, "reads only");
      calls.push(url);
      return responseFor(url);
    },
  });
  return { pill, amount, calls, refresh };
}
const response = (data, ok = true) => ({ ok, json: async () => data });
const flush = () => new Promise(setImmediate);

test("only valid bankroll reads after a paid session populate the private arena pill", async () => {
  let roles = null;
  let wallet = response({ bankroll: 642.5, balance: 12, settledBalance: 200 });
  const view = mountBalance((url) => url === "/api/session" ? response({ roles }, roles !== null) : url === "/api/ladder/personal" ? wallet : response({}, false));
  await flush();
  assert.deepEqual(view.calls, ["/api/session"], "signed out and unpaid sessions cannot fetch the balance");
  assert.equal(view.pill.hidden, true);
  roles = ["community"];
  await view.refresh();
  assert.equal(view.pill.hidden, true);
  assert.ok(!view.calls.includes("/api/ladder/personal"), "forums-only accounts cannot request the balance");
  roles = ["member"];
  await view.refresh();
  assert.equal(view.pill.hidden, false);
  assert.equal(view.amount.textContent, "643", "account bankroll, not a ladder balance, to the nearest whole number");
  assert.equal(view.pill.title, "642.5 play Coins, no cash value", "the exact balance stays available");
  for (const [exact, shown] of [[490, "490"], [489.49, "489"], [489.5, "490"], [12345.67, "12,346"]]) {
    wallet = response({ bankroll: exact });
    await view.refresh();
    assert.equal(view.amount.textContent, shown);
  }
  wallet = response({ bankroll: 0 });
  await view.refresh();
  assert.equal(view.pill.hidden, false);
  assert.equal(view.amount.textContent, "0", "zero is a valid balance");
  wallet = response({ bankroll: null });
  await view.refresh();
  assert.equal(view.pill.hidden, true);
  assert.equal(view.amount.textContent, "—", "do not present an unavailable read as zero");
  wallet = response({ bankroll: 10000 }, false);
  await view.refresh();
  assert.equal(view.pill.hidden, true, "failed account read never uncovers the balance");
});

test("a delayed authorized balance cannot reappear after a denied session refresh", async () => {
  let paid = true;
  let oldBalance;
  const view = mountBalance((url) => url === "/api/session" ? response({ roles: ["member"] }, paid)
    : url === "/api/ladder/personal" ? new Promise((resolve) => { oldBalance = resolve; })
    : response({}, false));
  await flush();
  assert.equal(typeof oldBalance, "function");
  paid = false;
  await view.refresh();
  oldBalance(response({ bankroll: 987 }));
  await flush();
  assert.equal(view.pill.hidden, true);
  assert.equal(view.amount.textContent, "—");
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
    assert.match(page, /AI LADDER CHALLENGE PROPS/);
  } finally {
    await s.stop();
  }
});
