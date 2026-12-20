// Persistent stay-logged-in member session cookie: 90-day Max-Age, refresh, logout clear.
// Run: node --test tests/persistent-session.test.mjs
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
const NINETY_DAYS = 90 * 24 * 3600;
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-persist-session-"));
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
  const cookieOf = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, cookieOf, stop };
}

function sessionCookie(res) {
  return res.headers.getSetCookie().find((c) => c.startsWith("bl_session=")) || "";
}

test("login sets a 90-day persistent HttpOnly SameSite=Lax session cookie", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "persist@example.com", displayName: "Persist", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);
    const cookie = sessionCookie(created);
    assert.match(cookie, /^bl_session=/);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Lax/i);
    assert.match(cookie, new RegExp("Max-Age=" + NINETY_DAYS));
    assert.doesNotMatch(cookie, /(?:^|; )Secure(?:;|$)/i);

    const login = await fetch(s.origin + "/api/auth/login", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ login: "persist@example.com", password: "correct-horse" }),
    });
    assert.equal(login.status, 200);
    const loginCookie = sessionCookie(login);
    assert.match(loginCookie, /HttpOnly/i);
    assert.match(loginCookie, /SameSite=Lax/i);
    assert.match(loginCookie, new RegExp("Max-Age=" + NINETY_DAYS));
  } finally {
    await s.stop();
  }
});

test("production HTTPS and court-kingz.com hosts mark the session cookie Secure", async () => {
  const s = await startServer();
  try {
    const httpsLogin = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: {
        origin: s.origin,
        "content-type": "application/json",
        "x-forwarded-proto": "https",
      },
      body: JSON.stringify({ email: "secure@example.com", displayName: "Secure", password: "correct-horse" }),
    });
    assert.equal(httpsLogin.status, 201);
    assert.match(sessionCookie(httpsLogin), /(?:^|; )Secure(?:;|$)/i);

    const hostLogin = await fetch(s.origin + "/api/auth/login", {
      method: "POST",
      headers: {
        origin: "https://court-kingz.com",
        "content-type": "application/json",
        "x-forwarded-host": "court-kingz.com",
      },
      body: JSON.stringify({ login: "secure@example.com", password: "correct-horse" }),
    });
    assert.equal(hostLogin.status, 200, await hostLogin.clone().text());
    assert.match(sessionCookie(hostLogin), /(?:^|; )Secure(?:;|$)/i);
    assert.match(sessionCookie(hostLogin), /HttpOnly/i);
    assert.match(sessionCookie(hostLogin), /SameSite=Lax/i);
    assert.match(sessionCookie(hostLogin), new RegExp("Max-Age=" + NINETY_DAYS));
  } finally {
    await s.stop();
  }
});

test("active /api/session visits refresh the persistent cookie, and Log Out clears it", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "refresh@example.com", displayName: "Refresh", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);
    const first = await (await fetch(s.origin + "/api/session", { headers: { cookie } })).json();
    assert.ok(first.exp > Math.floor(Date.now() / 1000) + NINETY_DAYS - 30);

    await new Promise((r) => setTimeout(r, 1100));
    const refreshedRes = await fetch(s.origin + "/api/session", { headers: { cookie } });
    assert.equal(refreshedRes.status, 200);
    const refreshedCookie = sessionCookie(refreshedRes);
    assert.match(refreshedCookie, /HttpOnly/i);
    assert.match(refreshedCookie, /SameSite=Lax/i);
    assert.match(refreshedCookie, new RegExp("Max-Age=" + NINETY_DAYS));
    const refreshed = await refreshedRes.json();
    assert.ok(refreshed.exp > first.exp, "session expiry slides forward on an active visit");

    const stillIn = await fetch(s.origin + "/api/session", { headers: { cookie: s.cookieOf(refreshedRes) } });
    assert.equal(stillIn.status, 200);

    const loggedOut = await fetch(s.origin + "/api/auth/logout", {
      method: "POST",
      headers: { origin: s.origin, cookie: s.cookieOf(refreshedRes), "content-type": "application/json" },
      body: "{}",
    });
    assert.equal(loggedOut.status, 200);
    const cleared = sessionCookie(loggedOut);
    assert.match(cleared, /Max-Age=0/);
    assert.match(cleared, /HttpOnly/i);
    assert.match(cleared, /SameSite=Lax/i);
    assert.equal((await fetch(s.origin + "/api/session", { headers: { cookie: s.cookieOf(refreshedRes) } })).status, 401);
  } finally {
    await s.stop();
  }
});
