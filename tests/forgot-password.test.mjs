// Forgot-password / Create Password email reset flow.
// Run: node --test tests/forgot-password.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import http from "node:http";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-forgot-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const WEBHOOK_SECRET = "ws_test_court_kingz_forgot_password_secret";
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_TEST_PAID_EMAILS: "*@example.com",
  WHOP_WEBHOOK_SECRET: WEBHOOK_SECRET,
  PASSWORD_RESET_TEST_CAPTURE: "1",
  CLOUDFLARE_ACCOUNT_ID: "",
  CLOUDFLARE_EMAIL_API_TOKEN: "",
  CLOUDFLARE_EMAIL_WEBHOOK_URL: "",
  CLOUDFLARE_EMAIL_WEBHOOK_SECRET: "",
  RESEND_API_KEY: "",
};
const CONFIRM = "If an account matches that email, we've sent a password reset link. Check your inbox and spam folder.";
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
  const api = async (path, method = "GET", body) => {
    const r = await fetch(origin + path, {
      method,
      headers: { origin, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, json: await r.json().catch(() => null), cookie: cookieOf(r), headers: r.headers, text: undefined };
  };
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, api, stop, output: () => output, cookieOf };
}

async function startMock(handler) {
  const port = await freePort();
  const calls = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("utf8");
    let json = null;
    try { json = raw ? JSON.parse(raw) : null; } catch { json = null; }
    calls.push({ url: req.url, method: req.method, headers: req.headers, json, raw });
    const out = handler ? handler({ req, json }) : { status: 200, body: { ok: true } };
    res.writeHead(out.status || 200, { "content-type": "application/json" });
    res.end(JSON.stringify(out.body || { ok: true }));
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${port}`,
    calls,
    close: () => new Promise((r) => server.close(r)),
  };
}

function sha256(raw) {
  return createHash("sha256").update(String(raw), "utf8").digest("hex");
}

function signWebhook(raw) {
  const id = "msg_test_" + randomBytes(6).toString("hex");
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac("sha256", WEBHOOK_SECRET).update(id + "." + ts + "." + raw).digest("base64");
  return { id, ts, sig };
}

test("sign-in, join, forgot-password and reset-password pages expose the email reset flow", async () => {
  const s = await startServer();
  try {
    const html = await (await fetch(s.origin + "/sign-in")).text();
    assert.match(html, /Sign in with Whop/);
    assert.match(html, /Forgot password\?/);
    assert.match(html, /href="\/forgot-password"/);
    const join = await (await fetch(s.origin + "/join")).text();
    assert.match(join, /Forgot password\?/);
    assert.match(join, /href="\/forgot-password"/);
    assert.match(join, /already registered/);
    assert.match(join, /href="\/sign-in"/);
    const forgot = await fetch(s.origin + "/forgot-password", { redirect: "manual" });
    assert.equal(forgot.status, 200);
    const forgotHtml = await forgot.text();
    assert.match(forgotHtml, /Send reset link/);
    assert.match(forgotHtml, /\/api\/auth\/forgot-password/);
    const resetPage = await fetch(s.origin + "/reset-password?token=abc", { redirect: "manual" });
    assert.equal(resetPage.status, 200);
    const resetHtml = await resetPage.text();
    assert.match(resetHtml, /Save new password/);
    assert.match(resetHtml, /\/api\/auth\/reset-password/);
    const accounts = await (await fetch(s.origin + "/foundations/accounts.js")).text();
    assert.match(accounts, /Sign in with Whop/);
  } finally {
    await s.stop();
  }
});

test("forgot-password is privacy-safe for known and unknown emails, hashes tokens, and expires in 30 minutes", async () => {
  const s = await startServer();
  try {
    const created = await s.api("/api/auth/signup", "POST", {
      email: "pat@example.com",
      username: "Pat_1",
      displayName: "Pat King",
      password: "correct-horse",
    });
    assert.equal(created.status, 201, JSON.stringify(created.json));

    const unknown = await s.api("/api/auth/forgot-password", "POST", { email: "nobody@unknown.test" });
    assert.equal(unknown.status, 200);
    assert.equal(unknown.json.message, CONFIRM);
    assert.equal(unknown.json.ok, true);

    const known = await s.api("/api/auth/forgot-password", "POST", { email: "PAT@example.com" });
    assert.equal(known.status, 200);
    assert.equal(known.json.message, CONFIRM);
    assert.deepEqual(Object.keys(known.json).sort(), Object.keys(unknown.json).sort());

    const inbox = await s.api("/api/auth/forgot-password/test-inbox");
    assert.equal(inbox.status, 200);
    assert.equal(inbox.json.emails.length, 1);
    const mail = inbox.json.emails[0];
    assert.equal(mail.to, "pat@example.com");
    assert.match(mail.html, /#06090e|#0d131c/);
    assert.match(mail.html, /#f5c542/);
    assert.match(mail.html, /#10b981/);
    assert.match(mail.html, /Create Password/);
    assert.match(mail.html, /Whop username stays the same/);
    assert.match(mail.resetUrl, /\/reset-password\?token=/);
    assert.doesNotMatch(mail.resetUrl, /reset_token=/);
    assert.equal(mail.rawToken.length, 64);
    assert.match(mail.rawToken, /^[0-9a-f]{64}$/);

    const stored = inbox.json.tokens.find((row) => row.tokenHash === sha256(mail.rawToken));
    assert.ok(stored, "stores only the SHA-256 hash of the raw token");
    assert.equal(inbox.json.tokens.some((row) => row.tokenHash === mail.rawToken), false);
    const ttl = stored.expiresAt - Math.floor(Date.now() / 1000);
    assert.ok(ttl > 29 * 60 && ttl <= 30 * 60 + 5, "30-minute expiry, got " + ttl);

    const inspect = await s.api("/api/auth/reset-password?token=" + mail.rawToken);
    assert.equal(inspect.status, 200);
    assert.equal(inspect.json.valid, true);
    assert.equal(inspect.json.username, "Pat_1");
    assert.equal(inspect.json.email, "pat@example.com");

    const badInspect = await s.api("/api/auth/reset-password?token=" + "ab".repeat(32));
    assert.equal(badInspect.status, 200);
    assert.equal(badInspect.json.valid, false);
    assert.equal(badInspect.json.username, undefined);
    assert.equal(badInspect.json.email, undefined);
  } finally {
    await s.stop();
  }
});

test("reset updates the password hash, is single-use, ignores username changes, and allows login", async () => {
  const s = await startServer();
  try {
    const created = await s.api("/api/auth/signup", "POST", {
      email: "riley@example.com",
      username: "Riley_2",
      displayName: "Riley",
      password: "correct-horse",
    });
    assert.equal(created.status, 201);

    await s.api("/api/auth/forgot-password", "POST", { email: "riley@example.com" });
    const inbox = await s.api("/api/auth/forgot-password/test-inbox");
    const token = inbox.json.emails[0].rawToken;

    const mismatch = await s.api("/api/auth/reset-password", "POST", {
      token,
      password: "new-password-1",
      confirmPassword: "new-password-2",
    });
    assert.equal(mismatch.status, 400);

    const reset = await s.api("/api/auth/reset-password", "POST", {
      token,
      password: "brand-new-pass",
      confirmPassword: "brand-new-pass",
      username: "Hacker_9",
      email: "other@example.com",
    });
    assert.equal(reset.status, 200, JSON.stringify(reset.json));
    assert.equal(reset.json.user.username, "Riley_2");
    assert.equal(reset.json.user.email, "riley@example.com");
    assert.match(reset.headers.getSetCookie().join(";"), /bl_session=/);

    const reused = await s.api("/api/auth/reset-password", "POST", {
      token,
      password: "another-pass",
      confirmPassword: "another-pass",
    });
    assert.equal(reused.status, 400);
    assert.match(reused.json.error, /invalid or has expired/);

    const oldLogin = await s.api("/api/auth/login", "POST", { login: "Riley_2", password: "correct-horse" });
    assert.equal(oldLogin.status, 401);
    const newLogin = await s.api("/api/auth/login", "POST", { login: "riley@example.com", password: "brand-new-pass" });
    assert.equal(newLogin.status, 200, JSON.stringify(newLogin.json));
    const renamed = await s.api("/api/auth/login", "POST", { login: "Hacker_9", password: "brand-new-pass" });
    assert.equal(renamed.status, 401);
  } finally {
    await s.stop();
  }
});

test("expired and invalid reset tokens are rejected", async () => {
  const s = await startServer({ PASSWORD_RESET_TTL_SEC: "1" });
  try {
    const created = await s.api("/api/auth/signup", "POST", {
      email: "expire@example.com",
      username: "Expire_1",
      displayName: "Expire",
      password: "correct-horse",
    });
    assert.equal(created.status, 201);
    await s.api("/api/auth/forgot-password", "POST", { email: "expire@example.com" });
    const inbox = await s.api("/api/auth/forgot-password/test-inbox");
    const token = inbox.json.emails[0].rawToken;
    await new Promise((r) => setTimeout(r, 1200));
    const expired = await s.api("/api/auth/reset-password", "POST", {
      token,
      password: "brand-new-pass",
      confirmPassword: "brand-new-pass",
    });
    assert.equal(expired.status, 400);
    const inspect = await s.api("/api/auth/reset-password?token=" + token);
    assert.equal(inspect.json.valid, false);

    const bogus = await s.api("/api/auth/reset-password", "POST", {
      token: "00".repeat(32),
      password: "brand-new-pass",
      confirmPassword: "brand-new-pass",
    });
    assert.equal(bogus.status, 400);
  } finally {
    await s.stop();
  }
});

test("paid Whop email without a local password can create one from the reset link", async () => {
  const s = await startServer({ WHOP_TEST_PAID_EMAILS: "" });
  try {
    const raw = JSON.stringify({
      type: "membership.activated",
      data: { status: "trialing", product_id: "prod_ixtITiNH8FzLG", user: { email: "whop-only@example.com" } },
    });
    const signed = signWebhook(raw);
    const paid = await fetch(s.origin + "/api/whop/webhook", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "webhook-id": signed.id,
        "webhook-timestamp": signed.ts,
        "webhook-signature": "v1," + signed.sig,
      },
      body: raw,
    });
    assert.equal(paid.status, 200);

    const forgot = await s.api("/api/auth/forgot-password", "POST", { email: "whop-only@example.com" });
    assert.equal(forgot.status, 200);
    assert.equal(forgot.json.message, CONFIRM);
    const inbox = await s.api("/api/auth/forgot-password/test-inbox");
    assert.equal(inbox.json.emails.length, 1);
    const token = inbox.json.emails[0].rawToken;
    const inspect = await s.api("/api/auth/reset-password?token=" + token);
    assert.equal(inspect.json.valid, true);
    assert.equal(inspect.json.email, "whop-only@example.com");
    assert.ok(inspect.json.username);

    const reset = await s.api("/api/auth/reset-password", "POST", {
      token,
      password: "whop-created-pass",
      confirmPassword: "whop-created-pass",
    });
    assert.equal(reset.status, 200, JSON.stringify(reset.json));
    const login = await s.api("/api/auth/login", "POST", { login: "whop-only@example.com", password: "whop-created-pass" });
    assert.equal(login.status, 200, JSON.stringify(login.json));
  } finally {
    await s.stop();
  }
});

test("Cloudflare Email Sending is primary, webhook is next, Resend is fallback, and missing transport does not 500", async () => {
  const cf = await startMock();
  const hook = await startMock();
  const resend = await startMock();
  try {
    const primary = await startServer({
      PASSWORD_RESET_TEST_CAPTURE: "",
      CLOUDFLARE_ACCOUNT_ID: "acct_test_ck",
      CLOUDFLARE_EMAIL_API_TOKEN: "cf_token_test",
      CLOUDFLARE_EMAIL_API_URL: cf.url + "/send",
      CLOUDFLARE_EMAIL_WEBHOOK_URL: hook.url + "/hook",
      RESEND_API_KEY: "re_test",
      RESEND_API_URL: resend.url + "/emails",
    });
    try {
      await primary.api("/api/auth/signup", "POST", { email: "cf@example.com", username: "Cf_User", displayName: "CF", password: "correct-horse" });
      const forgot = await primary.api("/api/auth/forgot-password", "POST", { email: "cf@example.com" });
      assert.equal(forgot.status, 200);
      assert.equal(cf.calls.length, 1);
      assert.equal(hook.calls.length, 0);
      assert.equal(resend.calls.length, 0);
      assert.equal(cf.calls[0].headers.authorization, "Bearer cf_token_test");
      assert.deepEqual(cf.calls[0].json.from, { address: "noreply@court-kingz.com", name: "COURT KINGZ" });
      assert.deepEqual(cf.calls[0].json.to, ["cf@example.com"]);
      assert.match(cf.calls[0].json.html, /Create Password/);
      assert.match(cf.calls[0].json.text, /Create Password/);
    } finally {
      await primary.stop();
    }

    const webhookOnly = await startServer({
      PASSWORD_RESET_TEST_CAPTURE: "",
      CLOUDFLARE_EMAIL_WEBHOOK_URL: hook.url + "/hook",
      CLOUDFLARE_EMAIL_WEBHOOK_SECRET: "hook_secret",
      RESEND_API_KEY: "re_test",
      RESEND_API_URL: resend.url + "/emails",
    });
    try {
      await webhookOnly.api("/api/auth/signup", "POST", { email: "hook@example.com", username: "Hook_User", displayName: "Hook", password: "correct-horse" });
      const forgot = await webhookOnly.api("/api/auth/forgot-password", "POST", { email: "hook@example.com" });
      assert.equal(forgot.status, 200);
      assert.equal(hook.calls.length, 1);
      assert.equal(resend.calls.length, 0);
      assert.equal(hook.calls[0].headers.authorization, "Bearer hook_secret");
      assert.equal(hook.calls[0].json.to, "hook@example.com");
      assert.equal(hook.calls[0].json.from, "COURT KINGZ <noreply@court-kingz.com>");
    } finally {
      await webhookOnly.stop();
    }

    const resendOnly = await startServer({
      PASSWORD_RESET_TEST_CAPTURE: "",
      RESEND_API_KEY: "re_test",
      RESEND_API_URL: resend.url + "/emails",
      PASSWORD_RESET_FROM_EMAIL: "COURT KINGZ <noreply@court-kingz.com>",
    });
    try {
      await resendOnly.api("/api/auth/signup", "POST", { email: "re@example.com", username: "Re_User", displayName: "Re", password: "correct-horse" });
      const forgot = await resendOnly.api("/api/auth/forgot-password", "POST", { email: "re@example.com" });
      assert.equal(forgot.status, 200);
      assert.equal(resend.calls.length, 1);
      assert.equal(resend.calls[0].headers.authorization, "Bearer re_test");
      assert.equal(resend.calls[0].json.from, "COURT KINGZ <noreply@court-kingz.com>");
    } finally {
      await resendOnly.stop();
    }

    const skipped = await startServer({ PASSWORD_RESET_TEST_CAPTURE: "", RESEND_API_KEY: "" });
    try {
      await skipped.api("/api/auth/signup", "POST", { email: "skip@example.com", username: "Skip_User", displayName: "Skip", password: "correct-horse" });
      const forgot = await skipped.api("/api/auth/forgot-password", "POST", { email: "skip@example.com" });
      assert.equal(forgot.status, 200);
      assert.equal(forgot.json.message, CONFIRM);
      await new Promise((r) => setTimeout(r, 50));
      assert.match(skipped.output(), /\[auth\] Password reset email skipped: RESEND_API_KEY not configured/);
    } finally {
      await skipped.stop();
    }
  } finally {
    await cf.close();
    await hook.close();
    await resend.close();
  }
});
