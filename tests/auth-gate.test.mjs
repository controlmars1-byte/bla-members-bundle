// Strict server-side auth gate for the Court Kingz prop page.
// Run: node --test tests/auth-gate.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-auth-gate-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const WEBHOOK_SECRET = "ws_test_court_kingz_auth_gate_secret";
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_WEBHOOK_SECRET: WEBHOOK_SECRET,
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
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, cookieOf, stop };
}

function signWebhook(raw) {
  const id = "msg_test_" + randomBytes(6).toString("hex");
  const ts = String(Math.floor(Date.now() / 1000));
  const sig = createHmac("sha256", WEBHOOK_SECRET).update(id + "." + ts + "." + raw).digest("base64");
  return { id, ts, sig };
}

async function postWebhook(origin, payload) {
  const raw = JSON.stringify(payload);
  const signed = signWebhook(raw);
  return fetch(origin + "/api/whop/webhook", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "webhook-id": signed.id,
      "webhook-timestamp": signed.ts,
      "webhook-signature": "v1," + signed.sig,
    },
    body: raw,
  });
}

function assertSignInForm(html, path) {
  assert.match(html, /id="account"/, path);
  assert.match(html, /data-testid="account-gate"/, path);
  assert.match(html, /Sign in with Whop/, path);
  assert.match(html, /href="\/auth\/whop"/, path);
  assert.match(html, /data-testid="paid-membership"/, path);
  assert.match(html, /Join COURT KINGZ membership/, path);
  assert.match(html, /foundations\/accounts\.js/, path);
  assert.match(html, /html\.ck-auth-focus \.membership-plan-card\[data-membership-plan=trial-24h\]/, path);
  assert.doesNotMatch(html, /data-testid="account-login"/, path);
  assert.doesNotMatch(html, /data-testid="account-password"/, path);
  assert.doesNotMatch(html, /Forgot password\?/, path);
  assert.doesNotMatch(html, /Passwords are stored as a salted hash/, path);
  assert.doesNotMatch(html, /id="root"/, path);
}

test("GET /dashboard with no session cookie returns 302 to /sign-in", async () => {
  const s = await startServer();
  try {
    for (const path of ["/dashboard", "/dashboard/", "/index.html", "/app"]) {
      const res = await fetch(s.origin + path, { redirect: "manual" });
      assert.equal(res.status, 302, path);
      assert.equal(res.headers.get("location"), "/sign-in", path);
      assert.doesNotMatch(await res.text(), /public-shell\.js|id="root"/);
    }
  } finally {
    await s.stop();
  }
});

test("GET /sign-in with no session cookie returns 200 and renders the Whop-only Sign In card", async () => {
  const s = await startServer();
  try {
    for (const path of ["/sign-in", "/sign-in?receipt_id=rcpt_test_123"]) {
      const res = await fetch(s.origin + path, { redirect: "manual" }), html = await res.text();
      assert.equal(res.status, 200, path);
      assert.match(html, /href="\/auth\/whop"/, path);
      assert.match(html, /href="\/signup"/, path);
      // Whop button plus the one email/username sign-in box; no other inputs.
      assert.match(html, /<input[^>]*name="login"/, path);
      assert.equal((html.match(/<input/g) || []).length, 3, path);
    }
    for (const path of ["/signup"]) {
      const res = await fetch(s.origin + path, { redirect: "manual" });
      const html = await res.text();
      assert.equal(res.status, 200, path);
      assert.equal(res.headers.get("location"), null, path);
      assert.match(html, /data-testid="home-join-cta"/, path);
      assert.match(html, /30 Day Free Ladder Trial/, path);
      assert.match(html, /US\$9\.99 \/ month/, path);
      assert.match(html, /US\$99\.99 once/, path);
      assert.match(html, /Start free, no card/, path);
      assert.match(html, /href="\/join"/, path);
    }
    const landing = await (await fetch(s.origin + "/signup")).text();
    assert.match(landing, /href="\/sign-in"/);
    assert.match(landing, /Sign In/);
    assert.match(landing, /KNOW THE GAME/);
  } finally {
    await s.stop();
  }
});

test("authenticated member with active or trialing Whop membership can open GET /dashboard", async () => {
  const s = await startServer();
  try {
    const paid = await postWebhook(s.origin, {
      type: "membership.activated",
      data: {
        status: "trialing",
        product_id: "prod_ixtITiNH8FzLG",
        user: { email: "trial-member@example.com" },
      },
    });
    assert.equal(paid.status, 200);

    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "trial-member@example.com", displayName: "Trial Member", password: "correct-horse" }),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const cookie = s.cookieOf(created);

    const dash = await fetch(s.origin + "/dashboard", { headers: { cookie }, redirect: "manual" });
    assert.equal(dash.status, 200);
    const html = await dash.text();
    assert.match(html, /public-shell\.js/);
    assert.match(html, /id="root"/);

    const signIn = await fetch(s.origin + "/sign-in", { headers: { cookie }, redirect: "manual" });
    assert.equal(signIn.status, 302);
    assert.equal(signIn.headers.get("location"), "/dashboard");

    const cancelled = await postWebhook(s.origin, {
      type: "membership.cancelled",
      data: {
        status: "cancelled",
        product_id: "prod_ixtITiNH8FzLG",
        user: { email: "trial-member@example.com" },
      },
    });
    assert.equal(cancelled.status, 200);
    const blocked = await fetch(s.origin + "/dashboard", { headers: { cookie }, redirect: "manual" });
    assert.equal(blocked.status, 302);
    assert.equal(blocked.headers.get("location"), "/sign-in?reason=membership");
    // An account whose membership ended is not a guest: it is asked to renew, as before.
    const props = await fetch(s.origin + "/props", { headers: { cookie }, redirect: "manual" });
    assert.equal(props.headers.get("location"), "/sign-in");
    assert.match(await (await fetch(s.origin + "/leaderboard", { headers: { cookie } })).text(), /data-testid="members-only"/);
  } finally {
    await s.stop();
  }
});

test("approved admin can open /dashboard without a Whop membership", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", displayName: "Owner", password: "correct-horse" }),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const cookie = s.cookieOf(created);
    const dash = await fetch(s.origin + "/dashboard", { headers: { cookie }, redirect: "manual" });
    assert.equal(dash.status, 200);
    const html = await dash.text();
    assert.match(html, /public-shell\.js/);
    assert.match(html, /name="robots" content="noindex"/);
    assert.doesNotMatch(html, /data-props-src|rel="canonical"/);
    const props = await fetch(s.origin + "/props", { headers: { cookie }, redirect: "manual" });
    assert.equal(props.status, 302);
    assert.equal(props.headers.get("location"), "/dashboard#/?member=court-kings");
    assert.equal(props.headers.get("cache-control"), "no-store");
  } finally {
    await s.stop();
  }
});
