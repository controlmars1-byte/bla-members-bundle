// Email-only /join: inbox code or magic link, one free month, bot check, stay signed in.
// Run: node --test tests/email-join.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import http from "node:http";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-email-join-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  JOIN_EMAIL_TEST_CAPTURE: "1",
  CK_SIGNUP_CONVERSION_ENABLED: "1",
  CLOUDFLARE_ACCOUNT_ID: "",
  CLOUDFLARE_EMAIL_API_TOKEN: "",
  CLOUDFLARE_EMAIL_WEBHOOK_URL: "",
  CLOUDFLARE_EMAIL_WEBHOOK_SECRET: "",
  RESEND_API_KEY: "",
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
  const api = async (path, method = "GET", body) => {
    const r = await fetch(origin + path, {
      method,
      headers: { origin, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, json: await r.json().catch(() => null), cookie: cookieOf(r), headers: r.headers };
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
  return { url: `http://127.0.0.1:${port}`, calls, close: () => new Promise((r) => server.close(r)) };
}

async function ask(origin) {
  const j = await (await fetch(origin + "/api/auth/challenge")).json();
  const m = /(\d+) \+ (\d+)/.exec(j.question);
  return { ticket: j.ticket, sum: Number(m[1]) + Number(m[2]) };
}

test("/join is email-only and keeps Play Coins copy, no quick-check box, honeypot, and Stay signed in", async () => {
  const s = await startServer();
  try {
    const html = await (await fetch(s.origin + "/join")).text();
    assert.match(html, /Just an email/);
    assert.match(html, /No password/);
    assert.doesNotMatch(html, /type="password"/);
    assert.doesNotMatch(html, /id="js-pass"/);
    assert.match(html, /Stay signed in/);
    assert.match(html, /name="website"/);
    assert.doesNotMatch(html, /Quick check|js-check/);
    assert.match(html, /Play Coins only, no cash value/);
    assert.doesNotMatch(html, /guaranteed|sure win|proven/i);
    const signIn = await (await fetch(s.origin + "/sign-in")).text();
    assert.match(signIn, /Sign in with Whop/);
    assert.match(signIn, /name="password"/);
  } finally {
    await s.stop();
  }
});

test("email-only join needs no quick check, sends a hashed inbox code, and creates the account only after verification", async () => {
  const s = await startServer();
  try {
    // No quick check on /join: the emailed code is the proof.
    const c1 = await ask(s.origin);
    const trap = await s.api("/api/auth/join/start", "POST", { email: "join.one@example.com", challengeTicket: c1.ticket, challengeAnswer: String(c1.sum), website: "http://spam.example" });
    assert.equal(trap.status, 400);
    const c2 = await ask(s.origin);
    const started = await s.api("/api/auth/join/start", "POST", { email: "Join.One@example.com", displayName: "Join One", stay: false });
    assert.equal(started.status, 200, JSON.stringify(started.json));
    assert.equal(started.json.pending, true);
    assert.equal((await fetch(s.origin + "/api/session")).status, 401);
    const inbox = await s.api("/api/auth/join/test-inbox");
    assert.equal(inbox.status, 200);
    assert.equal(inbox.json.emails.length, 1);
    const mail = inbox.json.emails[0];
    assert.equal(mail.to, "join.one@example.com");
    assert.match(mail.code, /^\d{6}$/);
    assert.match(mail.magicUrl, /\/join\/verify\?token=/);
    assert.match(mail.html, /Play Coins only, no cash value/);
    assert.doesNotMatch(mail.html, /guaranteed|sure win|proven/i);
    const stored = inbox.json.pending.find((row) => row.email === "join.one@example.com");
    assert.ok(stored);
    assert.equal(stored.codeHash, createHash("sha256").update(mail.code, "utf8").digest("hex"));
    assert.equal(inbox.json.pending.some((row) => row.codeHash === mail.code), false);

    const bad = await s.api("/api/auth/join/verify", "POST", { email: "join.one@example.com", code: "000000" });
    assert.equal(bad.status, 400);
    const verified = await s.api("/api/auth/join/verify", "POST", { email: "join.one@example.com", code: mail.code, stay: false });
    assert.equal(verified.status, 201, JSON.stringify(verified.json));
    assert.match(verified.headers.getSetCookie().join(";"), /Max-Age=43200/);
    assert.equal((await fetch(s.origin + "/api/home", { headers: { cookie: verified.cookie } })).status, 200);

    const reused = await s.api("/api/auth/join/verify", "POST", { email: "join.one@example.com", code: mail.code });
    assert.equal(reused.status, 400);

    const againChallenge = await ask(s.origin);
    const again = await s.api("/api/auth/join/start", "POST", { email: "join.one+alias@example.com", challengeTicket: againChallenge.ticket, challengeAnswer: String(againChallenge.sum) });
    assert.equal(again.status, 409);
    assert.match(again.json.error, /already used its free month/);
  } finally {
    await s.stop();
  }
});

test("magic link signs the member in once, and a returning email-only member can request a new code", async () => {
  const s = await startServer();
  try {
    const c1 = await ask(s.origin);
    const started = await s.api("/api/auth/join/start", "POST", { email: "magic.join@example.com", challengeTicket: c1.ticket, challengeAnswer: String(c1.sum), stay: true });
    assert.equal(started.status, 200, JSON.stringify(started.json));
    const mail = (await s.api("/api/auth/join/test-inbox")).json.emails[0];
    const magic = await fetch(mail.magicUrl, { redirect: "manual" });
    assert.equal(magic.status, 302);
    assert.equal(magic.headers.get("location"), "/dashboard");
    const cookie = s.cookieOf(magic);
    assert.equal((await fetch(s.origin + "/api/session", { headers: { cookie } })).status, 200);
    const reused = await fetch(mail.magicUrl, { redirect: "manual" });
    assert.equal(reused.status, 302);
    assert.equal(reused.headers.get("location"), "/join?reason=verify");

    const c2 = await ask(s.origin);
    const again = await s.api("/api/auth/join/start", "POST", { email: "magic.join@example.com", challengeTicket: c2.ticket, challengeAnswer: String(c2.sum) });
    assert.equal(again.status, 200, JSON.stringify(again.json));
    const second = (await s.api("/api/auth/join/test-inbox")).json.emails.at(-1);
    const signed = await s.api("/api/auth/join/verify", "POST", { email: "magic.join@example.com", code: second.code, stay: true });
    assert.equal(signed.status, 201, JSON.stringify(signed.json));
  } finally {
    await s.stop();
  }
});

test("password accounts still sign in, and /join refuses to take over a password email", async () => {
  const s = await startServer({ CK_SIGNUP_CHALLENGE: "off" });
  try {
    const created = await s.api("/api/auth/signup", "POST", { email: "pass.user@example.com", displayName: "Pass User", password: "correct-horse" });
    assert.equal(created.status, 201, JSON.stringify(created.json));
    const login = await s.api("/api/auth/login", "POST", { login: "pass.user@example.com", password: "correct-horse" });
    assert.equal(login.status, 200, JSON.stringify(login.json));
    const c1 = await ask(s.origin);
    const hijack = await s.api("/api/auth/join/start", "POST", { email: "pass.user@example.com", challengeTicket: c1.ticket, challengeAnswer: String(c1.sum) });
    assert.equal(hijack.status, 409);
    assert.match(hijack.json.error, /already registered/);
  } finally {
    await s.stop();
  }
});

test("join email uses Cloudflare first, then webhook, then Resend, and missing transport does not create an account", async () => {
  const cf = await startMock();
  const hook = await startMock();
  const resend = await startMock();
  try {
    const primary = await startServer({
      JOIN_EMAIL_TEST_CAPTURE: "",
      CLOUDFLARE_ACCOUNT_ID: "acct_test_ck",
      CLOUDFLARE_EMAIL_API_TOKEN: "cf_token_test",
      CLOUDFLARE_EMAIL_API_URL: cf.url + "/send",
      CLOUDFLARE_EMAIL_WEBHOOK_URL: hook.url + "/hook",
      RESEND_API_KEY: "re_test",
      RESEND_API_URL: resend.url + "/emails",
    });
    try {
      const c1 = await ask(primary.origin);
      const started = await primary.api("/api/auth/join/start", "POST", { email: "cf.join@example.com", challengeTicket: c1.ticket, challengeAnswer: String(c1.sum) });
      assert.equal(started.status, 200, JSON.stringify(started.json));
      assert.equal(cf.calls.length, 1);
      assert.equal(hook.calls.length, 0);
      assert.equal(resend.calls.length, 0);
      assert.equal(cf.calls[0].headers.authorization, "Bearer cf_token_test");
      assert.match(cf.calls[0].json.subject, /COURT KINGZ/);
    } finally {
      await primary.stop();
    }

    const resendOnly = await startServer({
      JOIN_EMAIL_TEST_CAPTURE: "",
      RESEND_API_KEY: "re_test",
      RESEND_API_URL: resend.url + "/emails",
    });
    try {
      const c1 = await ask(resendOnly.origin);
      const started = await resendOnly.api("/api/auth/join/start", "POST", { email: "re.join@example.com", challengeTicket: c1.ticket, challengeAnswer: String(c1.sum) });
      assert.equal(started.status, 200, JSON.stringify(started.json));
      assert.equal(resend.calls.length, 1);
      assert.equal(resend.calls[0].headers.authorization, "Bearer re_test");
    } finally {
      await resendOnly.stop();
    }

    const skipped = await startServer({ JOIN_EMAIL_TEST_CAPTURE: "", RESEND_API_KEY: "" });
    try {
      const c1 = await ask(skipped.origin);
      const started = await skipped.api("/api/auth/join/start", "POST", { email: "skip.join@example.com", challengeTicket: c1.ticket, challengeAnswer: String(c1.sum) });
      assert.equal(started.status, 503);
      assert.match(skipped.output(), /Join verification email skipped: RESEND_API_KEY not configured/);
      const inbox = await skipped.api("/api/auth/join/test-inbox");
      assert.equal(inbox.status, 404);
    } finally {
      await skipped.stop();
    }
  } finally {
    await cf.close();
    await hook.close();
    await resend.close();
  }
});

async function redeemConversion(s, cookie, analyticsConsent = "granted", origin = s.origin) {
  const r = await fetch(s.origin + "/api/auth/join/conversion", {
    method: "POST", headers: { origin, cookie, "content-type": "application/json" },
    body: JSON.stringify({ analyticsConsent }),
  });
  return { status:r.status, json:await r.json() };
}
test("verified new free email code earns one receipt, not form start, sign-in or denied consent", async () => {
  const s=await startServer();
  try {
    const email="conversion.code@example.com";
    assert.equal((await s.api("/api/auth/join/start","POST",{email})).status,200);
    assert.equal((await redeemConversion(s,"")).status,401);
    const mail=(await s.api("/api/auth/join/test-inbox")).json.emails.at(-1);
    const verified=await s.api("/api/auth/join/verify","POST",{email,code:mail.code});
    assert.equal(verified.status,201);
    assert.equal((await s.api("/api/auth/join/verify","POST",{email,code:mail.code})).status,400);
    assert.deepEqual((await redeemConversion(s,verified.cookie,"denied")).json,{eligible:false});
    assert.equal((await redeemConversion(s,verified.cookie,"granted","https://unrelated.example")).status,403);
    const results=await Promise.all([redeemConversion(s,verified.cookie),redeemConversion(s,verified.cookie)]);
    assert.equal(results.filter(x=>x.json.eligible).length,1);
    for(const r of results) assert.deepEqual(Object.keys(r.json),["eligible"]);
    assert.deepEqual((await redeemConversion(s,verified.cookie)).json,{eligible:false});
    assert.equal((await s.api("/api/auth/join/start","POST",{email})).status,200);
    const again=(await s.api("/api/auth/join/test-inbox")).json.emails.at(-1);
    const signed=await s.api("/api/auth/join/verify","POST",{email,code:again.code});
    assert.equal(signed.status,201);
    assert.deepEqual((await redeemConversion(s,signed.cookie)).json,{eligible:false});
  } finally { await s.stop(); }
});
test("magic link uses the same one-shot receipt without changing its redirect", async () => {
  const s=await startServer();
  try {
    assert.equal((await s.api("/api/auth/join/start","POST",{email:"conversion.magic@example.com"})).status,200);
    const mail=(await s.api("/api/auth/join/test-inbox")).json.emails.at(-1);
    const r=await fetch(mail.magicUrl,{redirect:"manual"});
    assert.equal(r.status,302); assert.equal(r.headers.get("location"),"/dashboard");
    const cookie=s.cookieOf(r);
    assert.deepEqual((await redeemConversion(s,cookie)).json,{eligible:true});
    assert.deepEqual((await redeemConversion(s,cookie)).json,{eligible:false});
    const repeated=await fetch(mail.magicUrl,{redirect:"manual"});
    assert.equal(repeated.headers.get("location"),"/join?reason=verify");
  } finally { await s.stop(); }
});
test("production-default disabled feature issues no redemption eligibility", async () => {
  const s=await startServer({CK_SIGNUP_CONVERSION_ENABLED:""});
  try {
    const email="conversion.off@example.com";
    assert.equal((await s.api("/api/auth/join/start","POST",{email})).status,200);
    const mail=(await s.api("/api/auth/join/test-inbox")).json.emails.at(-1);
    const verified=await s.api("/api/auth/join/verify","POST",{email,code:mail.code});
    assert.equal(verified.status,201);
    assert.deepEqual((await redeemConversion(s,verified.cookie)).json,{eligible:false});
  } finally { await s.stop(); }
});
