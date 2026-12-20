// Native Court Kingz accounts: signup, login, sessions, logout and per-user state.
// Local only: throwaway accounts on a copy of server.mjs. Uses PostgreSQL when
// BLA_TEST_DATABASE_URL is set; otherwise the in-memory fallback.
// Run: node --test tests/user-accounts.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-accounts-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_TEST_PAID_EMAILS: "*@example.com",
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
  const api = async (cookie, path, method = "GET", body) => {
    const r = await fetch(origin + path, {
      method,
      headers: { cookie, origin, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, json: await r.json().catch(() => null), cookie: cookieOf(r), headers: r.headers };
  };
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, api, stop };
}

test("native signup, login, session, logout and user-scoped state", async () => {
  const s = await startServer();
  try {
    const home = await fetch(s.origin + "/sign-in");
    const html = await home.text();
    assert.equal(home.status, 200);
    assert.match(html, /foundations\/accounts\.js/);
    assert.match(html, /id="account"/);
    assert.match(html, /Choose Your Control Mode/);
    assert.doesNotMatch(html, /Log in with Whop|Sign in with Whop|whop-login|\/api\/auth\/whop/i);
    const dashHtml = await (await fetch(s.origin + "/dashboard")).text();
    const jsName = (dashHtml.match(/\/assets\/index-[A-Za-z0-9_-]+\.js/) || [])[0];
    assert.ok(jsName, "compiled app is linked");
    const js = await (await fetch(s.origin + jsName)).text();
    assert.doesNotMatch(js, /whop/i);
    assert.doesNotMatch(js, /Log in with Whop|Sign in with Whop|whop-login/i);
    const accountsJs = await (await fetch(s.origin + "/foundations/accounts.js")).text();
    assert.match(accountsJs, /\/api\/auth\/signup/);
    assert.match(accountsJs, /\/api\/auth\/login/);
    assert.match(accountsJs, /data-paid-membership/);
    assert.match(accountsJs, /AI's picks/);
    assert.match(accountsJs, /Access to the ladder challenge/);
    assert.match(accountsJs, />Coins</);
    assert.match(accountsJs, /\/membership\/checkout\/trial-24h/);
    assert.match(accountsJs, /\/membership\/checkout\/monthly/);
    assert.match(accountsJs, /\/membership\/checkout\/season/);
    assert.match(accountsJs, /24-Hour Free Trial \(No Card Required\)/);
    assert.match(accountsJs, /A\$9\.99 \/ month/);
    assert.match(accountsJs, /A\$99\/year/);
    assert.match(accountsJs, /1 day of AI's prop alert/);
    assert.match(accountsJs, /3 days worth of AI Watching bets/);
    assert.match(accountsJs, /Limited-time offer — first 100 clients only/);
    assert.match(accountsJs, /Yearly Season Pass/);
    assert.match(accountsJs, /7 days worth of AI Watching bets/);
    assert.doesNotMatch(accountsJs, /plan_HZ4SCbTGa16Ci/);
    assert.doesNotMatch(accountsJs, /A\$79/);
    assert.doesNotMatch(accountsJs, /\$549/);
    assert.doesNotMatch(accountsJs, /Log in with Whop|Sign in with Whop|whop-login|\/api\/auth\/whop/i);

    const gone = await s.api("", "/api/auth/whop", "POST", { code: "abcdefgh", code_verifier: "a".repeat(43) });
    assert.ok(gone.status === 401 || gone.status === 404);

    const short = await s.api("", "/api/auth/signup", "POST", { email: "pat@example.com", displayName: "Pat", password: "short" });
    assert.equal(short.status, 400);
    assert.match(short.json.error, /at least 8 characters/);

    const created = await s.api("", "/api/auth/signup", "POST", { email: "pat@example.com", username: "Pat_1", displayName: "Pat King", password: "correct-horse" });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    assert.equal(created.json.user.email, "pat@example.com");
    assert.equal(created.json.user.name, "Pat King");
    assert.ok(created.json.user.id.startsWith("ck:user_"));
    assert.deepEqual(created.json.roles, ["member"]);
    const setCookie = created.headers.getSetCookie().join(";");
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    const cookie = created.cookie;
    assert.ok(cookie.includes("bl_session="));

    const dupEmail = await s.api("", "/api/auth/signup", "POST", { email: "pat@example.com", displayName: "Other", password: "correct-horse" });
    assert.equal(dupEmail.status, 409);
    assert.match(dupEmail.json.error, /email is already registered/);
    const dupUser = await s.api("", "/api/auth/signup", "POST", { username: "Pat_1", displayName: "Other", password: "correct-horse" });
    assert.equal(dupUser.status, 409);
    assert.match(dupUser.json.error, /username is already taken/);

    const bad = await s.api("", "/api/auth/login", "POST", { login: "pat@example.com", password: "wrong-password" });
    assert.equal(bad.status, 401);
    assert.match(bad.json.error, /incorrect/);

    const session = await s.api(cookie, "/api/session");
    assert.equal(session.status, 200);
    assert.equal(session.json.email, "pat@example.com");
    assert.equal(session.json.name, "Pat King");

    const saved = await s.api(cookie, "/api/account/state", "PUT", {
      state: {
        "bla.bankroll.v1.ck:demo": JSON.stringify({ v: 1, bets: [{ stake: 10, price: 1.9 }] }),
        "ck.universal.props.v1": JSON.stringify([{ id: "EXAMPLE-prop" }]),
        "npb.mb.style": "d",
        "npb.mb.palette": "violet",
        "ck.experience.mode.v1": "pro",
      },
    });
    assert.equal(saved.status, 200);
    const loaded = await s.api(cookie, "/api/account/state");
    assert.equal(loaded.status, 200);
    assert.equal(JSON.parse(loaded.json.state["ck.universal.props.v1"])[0].id, "EXAMPLE-prop");
    assert.equal(loaded.json.state["npb.mb.palette"], "violet");

    const other = await s.api("", "/api/auth/signup", "POST", { email: "riley@example.com", username: "Riley_2", displayName: "Riley", password: "correct-horse" });
    assert.equal(other.status, 201);
    const otherState = await s.api(other.cookie, "/api/account/state");
    assert.deepEqual(otherState.json.state, {});

    const merged = await s.api(cookie, "/api/account/sync", "POST", {
      local: { "npb.mb.palette": "gold", "bla.odds": "us" },
      mergeMissing: true,
    });
    assert.equal(merged.json.state["npb.mb.palette"], "violet", "server palette is kept");
    assert.equal(merged.json.state["bla.odds"], "us", "missing local key is added");

    const bet = await s.api(cookie, "/api/bets", "POST", { label: "EXAMPLE tracked bet", stake: 5, odds: 1.9 });
    assert.equal(bet.status, 201);
    const again = await s.api("", "/api/auth/login", "POST", { login: "Pat_1", password: "correct-horse" });
    assert.equal(again.status, 200);
    const homeAfter = await s.api(again.cookie, "/api/home");
    assert.equal(homeAfter.status, 200);
    assert.ok((homeAfter.json.entries || []).some((e) => (e.label || "").includes("EXAMPLE")));

    const loggedOut = await s.api(again.cookie, "/api/auth/logout", "POST", {});
    assert.equal(loggedOut.status, 200);
    assert.equal((await s.api(again.cookie, "/api/session")).status, 401);
    assert.equal((await s.api(again.cookie, "/api/account/state")).status, 401);
    assert.equal((await s.api(cookie, "/api/auth/logout", "POST", {})).status, 200);
    assert.equal((await s.api(cookie, "/api/session")).status, 401);
  } finally {
    await s.stop();
  }
});

test("sessions and user state survive a restart when PostgreSQL is configured", { skip: process.env.BLA_TEST_DATABASE_URL ? false : "set BLA_TEST_DATABASE_URL to a throwaway database" }, async () => {
  const db = process.env.BLA_TEST_DATABASE_URL;
  let s = await startServer({ DATABASE_URL: db });
  const email = `persist-${randomBytes(4).toString("hex")}@example.com`;
  let cookie = "";
  try {
    const created = await s.api("", "/api/auth/signup", "POST", { email, displayName: "Persist", password: "correct-horse" });
    assert.equal(created.status, 201);
    cookie = created.cookie;
    assert.equal((await s.api(cookie, "/api/account/state", "PUT", { state: { "ck.stats.watchlist.v1": JSON.stringify(["EXAMPLE"]) } })).status, 200);
    await new Promise((r) => setTimeout(r, 400));
  } finally {
    await s.stop();
  }
  s = await startServer({ DATABASE_URL: db });
  try {
    const session = await s.api(cookie, "/api/session");
    assert.equal(session.status, 200);
    assert.equal(session.json.email, email);
    const state = await s.api(cookie, "/api/account/state");
    assert.equal(JSON.parse(state.json.state["ck.stats.watchlist.v1"])[0], "EXAMPLE");
    const login = await s.api("", "/api/auth/login", "POST", { login: email, password: "correct-horse" });
    assert.equal(login.status, 200);
  } finally {
    await s.stop();
  }
});

test("served site files no longer mention Whop login", () => {
  const files = [
    "site/index.html",
    "site/foundations/accounts.js",
    "site/foundations/accounts.css",
    "site/assets/index-e710ec1d32.js",
    "server.mjs",
  ];
  for (const f of files) {
    const text = readFileSync(join(ROOT, f), "utf8");
    assert.doesNotMatch(text, /Log in with Whop|Sign in with Whop|whop-login|\/api\/auth\/whop/i, f);
  }
  for (const name of readdirSync(join(ROOT, "site/assets"))) {
    if (!/^index-.*\.js$/.test(name)) continue;
    assert.doesNotMatch(readFileSync(join(ROOT, "site/assets", name), "utf8"), /whop/i, name);
  }
});
