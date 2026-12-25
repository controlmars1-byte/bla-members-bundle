// Returning-member Sign In: session redirect, password-manager form, and Whop OAuth reconnect.
// Run: node --test tests/whop-signin.test.mjs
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
import http from "node:http";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const NINETY_DAYS = 90 * 24 * 3600;
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-whop-signin-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_TEST_PAID_EMAILS: "*@example.com",
  WHOP_CLIENT_ID: "app_test_court_kingz",
};
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

async function startMockWhop() {
  const port = await freePort();
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    if (req.url === "/oauth/token" && req.method === "POST") {
      const body = JSON.parse(raw || "{}");
      if (body.code !== "whop-code-ok" || !body.code_verifier) {
        res.writeHead(400, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "invalid_grant" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ access_token: "whop_access_token_ok", token_type: "bearer", expires_in: 3600 }));
      return;
    }
    if (req.url === "/oauth/userinfo") {
      const auth = String(req.headers.authorization || "");
      if (auth !== "Bearer whop_access_token_ok") {
        res.writeHead(401, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "invalid_token" }));
        return;
      }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({
        sub: "user_WhopMember1",
        email: "whop-return@example.com",
        email_verified: true,
        name: "Whop Return",
        preferred_username: "WhopReturn",
      }));
      return;
    }
    res.writeHead(404);
    res.end("not found");
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return {
    origin: `http://127.0.0.1:${port}`,
    stop: () => new Promise((r) => server.close(r)),
  };
}

async function startServer(extra = {}) {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: work,
    env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, WHOP_REDIRECT_URI: origin + "/auth/callback", ...extra },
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
  return { origin, cookieOf, stop, output: () => output };
}

function cookieNamed(res, name) {
  return res.headers.getSetCookie().find((c) => c.startsWith(name + "=")) || "";
}

test("signed-in members visiting /sign-in are redirected to /dashboard", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "stay@example.com", displayName: "Stay", password: "correct-horse" }),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const cookie = s.cookieOf(created);
    for (const path of ["/sign-in", "/signup"]) {
      const res = await fetch(s.origin + path, { headers: { cookie }, redirect: "manual" });
      assert.equal(res.status, 302, path);
      assert.equal(res.headers.get("location"), "/dashboard", path);
    }
    const login = await fetch(s.origin + "/login", { headers: { cookie }, redirect: "manual" });
    assert.equal(login.status, 302);
    assert.equal(login.headers.get("location"), "/dashboard");
  } finally {
    await s.stop();
  }
});

test("email/username form sign-in: Stay signed in keeps 90 days, unticked is short, wrong password is refused", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "formuser@example.com", displayName: "Form User", password: "correct-horse" }),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const post = (fields) => fetch(s.origin + "/api/auth/login", {
      method: "POST", redirect: "manual",
      headers: { origin: s.origin, "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(fields).toString(),
    });
    const maxAge = (res) => Number((res.headers.getSetCookie().join(";").match(/Max-Age=(\d+)/i) || [])[1]);
    const stay = await post({ login: "formuser@example.com", password: "correct-horse", stay: "1" });
    assert.equal(stay.status, 302);
    assert.equal(stay.headers.get("location"), "/dashboard");
    assert.equal(maxAge(stay), NINETY_DAYS);
    const brief = await post({ login: "formuser@example.com", password: "correct-horse" });
    assert.equal(brief.headers.get("location"), "/dashboard");
    assert.equal(maxAge(brief), 12 * 3600);
    const bad = await post({ login: "formuser@example.com", password: "wrong-password", stay: "1" });
    assert.equal(bad.status, 302);
    assert.equal(bad.headers.get("location"), "/sign-in?reason=login");
    assert.equal(bad.headers.getSetCookie().length, 0);
  } finally {
    await s.stop();
  }
});

test("sign-in page keeps the Whop button and adds an email/username box; /signup has none", async () => {
  const s = await startServer();
  try {
    for (const path of ["/sign-in", "/signup", "/login"]) {
      const res = await fetch(s.origin + path, { redirect: "manual" });
      const html = path === "/login" ? await (await fetch(s.origin + "/sign-in")).text() : await res.text();
      if (path === "/login") {
        assert.equal(res.status, 302);
        assert.equal(res.headers.get("location"), "/sign-in");
      } else {
        assert.equal(res.status, 200, path);
      }
      assert.match(html, /Sign in with Whop/, path);
      assert.match(html, /href="\/auth\/whop"/, path);
      assert.match(html, /Sign in with Google/, path);
      assert.match(html, /Sign in with Apple/, path);
      assert.match(html, /Sign in with Email/, path);
      if (path === "/signup") {
        assert.match(html, /data-testid="whop-methods" hidden/, path);
        assert.match(html, /class="ck-acc-whop-note" hidden/, path);
        assert.match(html, /Pay:/, path);
        assert.match(html, />Apple Pay</, path);
        assert.match(html, />Google Pay</, path);
        assert.match(html, />Card</, path);
        assert.match(html, /Join COURT KINGZ membership/, path);
      } else {
        // The street sign-in page: every button goes through the one real Whop route.
        const links = html.match(/<a [^>]*Sign in with (?:Google|Apple|Email)"/g);
        assert.equal(links.length, 3);
        for (const a of links) assert.match(a, /href="\/auth\/whop"/);
        assert.match(html, /All sign-in options open Whop/);
      }
      if (path === "/signup") {
        assert.doesNotMatch(html, /<input[^>]*name="username"/, path);
        assert.doesNotMatch(html, /<input[^>]*name="password"/, path);
      } else {
        // The street sign-in page keeps its Whop button and adds one email/username sign-in box.
        assert.match(html, /<form[^>]*action="\/api\/auth\/login"[^>]*method="post"|<form[^>]*method="post"[^>]*action="\/api\/auth\/login"/, path);
        assert.match(html, /<input[^>]*name="login"/, path);
        assert.match(html, /<input[^>]*name="password"[^>]*type="password"|<input[^>]*type="password"[^>]*name="password"/, path);
        assert.match(html, /Stay signed in/, path);
      }
      assert.doesNotMatch(html, /Forgot password\?/, path);
      assert.doesNotMatch(html, /Create Account/, path);
    }
    const accounts = readFileSync(join(ROOT, "site/foundations/accounts.js"), "utf8");
    const css = readFileSync(join(ROOT, "site/foundations/accounts.css"), "utf8");
    assert.match(accounts, /SHOW_EXTRA_WHOP_SIGNIN_BUTTONS = false/);
    assert.match(accounts, /data-testid="whop-methods" hidden/);
    assert.match(accounts, /class="ck-acc-whop-note" hidden/);
    assert.match(css, /html:not\(\.ck-show-extra-whop-signin\) \.ck-acc-whop-alts/);
    assert.match(css, /\.ck-acc-hit-rate \{[\s\S]*left: 100%;[\s\S]*transform: translateX\(-50%\);/);
  } finally {
    await s.stop();
  }
});

test("Continue with Whop reconnects a paid member and sets the 90-day session cookie", async () => {
  const mock = await startMockWhop();
  const s = await startServer({
    WHOP_OAUTH_AUTHORIZE_URL: mock.origin + "/oauth/authorize",
    WHOP_OAUTH_TOKEN_URL: mock.origin + "/oauth/token",
    WHOP_OAUTH_USERINFO_URL: mock.origin + "/oauth/userinfo",
  });
  try {
    const start = await fetch(s.origin + "/auth/whop", { redirect: "manual" });
    assert.equal(start.status, 302);
    const loc = new URL(start.headers.get("location"));
    assert.equal(loc.origin, mock.origin);
    assert.equal(loc.searchParams.get("client_id"), "app_test_court_kingz");
    assert.equal(loc.searchParams.get("redirect_uri"), s.origin + "/auth/callback");
    assert.equal(loc.searchParams.get("code_challenge_method"), "S256");
    const state = loc.searchParams.get("state");
    assert.ok(state);
    const oauthCookie = cookieNamed(start, "ck_whop_oauth");
    assert.match(oauthCookie, /HttpOnly/i);
    assert.match(oauthCookie, /SameSite=Lax/i);

    const callback = await fetch(s.origin + "/auth/callback?code=whop-code-ok&state=" + encodeURIComponent(state), {
      headers: { cookie: oauthCookie.split(";")[0] },
      redirect: "manual",
    });
    assert.equal(callback.status, 302, await callback.clone().text());
    assert.equal(callback.headers.get("location"), "/dashboard");
    const sessionCookie = cookieNamed(callback, "bl_session");
    assert.match(sessionCookie, /HttpOnly/i);
    assert.match(sessionCookie, /SameSite=Lax/i);
    assert.match(sessionCookie, /Path=\//i);
    assert.match(sessionCookie, new RegExp("Max-Age=" + NINETY_DAYS));
    const session = await fetch(s.origin + "/api/session", { headers: { cookie: sessionCookie.split(";")[0] } });
    assert.equal(session.status, 200);
    const body = await session.json();
    assert.equal(body.email, "whop-return@example.com");

    const again = await fetch(s.origin + "/sign-in", { headers: { cookie: sessionCookie.split(";")[0] }, redirect: "manual" });
    assert.equal(again.status, 302);
    assert.equal(again.headers.get("location"), "/dashboard");
  } finally {
    await s.stop();
    await mock.stop();
  }
});

async function waitForOutput(s, needle) {
  for (let i = 0; i < 40; i++) {
    if (s.output().includes(needle)) return s.output();
    await new Promise((r) => setTimeout(r, 50));
  }
  return s.output();
}

function assertNoOauthSecrets(logs, secrets) {
  for (const secret of secrets) {
    if (secret) assert.equal(logs.includes(secret), false, "log leaked a secret or PII value");
  }
}

test("Whop OAuth callback failures log a safe step and never leak secrets", async () => {
  const mock = await startMockWhop();
  const s = await startServer({
    WHOP_OAUTH_AUTHORIZE_URL: mock.origin + "/oauth/authorize",
    WHOP_OAUTH_TOKEN_URL: mock.origin + "/oauth/token",
    WHOP_OAUTH_USERINFO_URL: mock.origin + "/oauth/userinfo",
    WHOP_CLIENT_SECRET: "whop_client_secret_must_not_log",
  });
  try {
    const start = await fetch(s.origin + "/auth/whop", { redirect: "manual" });
    const loc = new URL(start.headers.get("location"));
    const state = loc.searchParams.get("state");
    const oauthCookie = cookieNamed(start, "ck_whop_oauth").split(";")[0];
    const cookieValue = oauthCookie.slice("ck_whop_oauth=".length);

    const missingCookie = await fetch(s.origin + "/auth/callback?code=whop-code-ok&state=" + encodeURIComponent(state), { redirect: "manual" });
    assert.equal(missingCookie.status, 302);
    assert.equal(missingCookie.headers.get("location"), "/sign-in?reason=whop");
    let logs = await waitForOutput(s, "missing_or_invalid_cookie");
    assert.match(logs, /\[whop-oauth\] callback_fail/);
    assert.match(logs, /missing_or_invalid_cookie/);
    assertNoOauthSecrets(logs, [state, "whop-code-ok", cookieValue, "whop_client_secret_must_not_log", "whop-return@example.com"]);

    const badCode = "whop-code-bad-secret-value";
    const tokenFail = await fetch(s.origin + "/auth/callback?code=" + badCode + "&state=" + encodeURIComponent(state), {
      headers: { cookie: oauthCookie },
      redirect: "manual",
    });
    assert.equal(tokenFail.status, 302);
    assert.equal(tokenFail.headers.get("location"), "/sign-in?reason=whop");
    logs = await waitForOutput(s, "token_exchange_failed");
    assert.match(logs, /token_exchange_failed/);
    assert.match(logs, /invalid_grant/);
    assert.match(logs, /\b400\b/);
    assertNoOauthSecrets(logs, [state, badCode, cookieValue, "whop_client_secret_must_not_log", "whop_access_token_ok"]);
  } finally {
    await s.stop();
    await mock.stop();
  }
});
