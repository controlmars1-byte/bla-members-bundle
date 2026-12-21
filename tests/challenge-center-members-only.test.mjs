// Challenge Center is members-only: same entitlement gate as /dashboard.
// Run: node --test tests/challenge-center-members-only.test.mjs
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
const work = mkdtempSync(join(tmpdir(), "bla-challenge-members-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const WEBHOOK_SECRET = "ws_test_court_kingz_challenge_center_gate_secret";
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

async function activatePaid(origin, email) {
  const paid = await postWebhook(origin, {
    type: "membership.activated",
    data: {
      status: "trialing",
      product_id: "prod_ixtITiNH8FzLG",
      user: { email },
    },
  });
  assert.equal(paid.status, 200);
}

async function signup(origin, email, displayName) {
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName, password: "correct-horse" }),
  });
  assert.equal(created.status, 201, await created.clone().text());
  return created;
}

function assertChallengeDenied(res, location, path) {
  assert.equal(res.status, 302, path);
  assert.equal(res.headers.get("location"), location, path);
}

test("signed-out GET /challenge-center redirects to /sign-in and does not serve Challenge Center HTML", async () => {
  const s = await startServer();
  try {
    for (const path of ["/challenge-center", "/challenge-center/", "/challenge-center.html"]) {
      const res = await fetch(s.origin + path, { redirect: "manual" });
      const body = await res.text();
      assertChallengeDenied(res, "/sign-in", path);
      assert.doesNotMatch(body, /ladder-canvas|Start Your Own Ladder Challenge|challenge-center\.js/);
    }
    const landing = await fetch(s.origin + "/");
    assert.equal(landing.status, 200);
    const leaders = await fetch(s.origin + "/leaderboard");
    assert.equal(leaders.status, 200);
    const publicBoards = await fetch(s.origin + "/api/public/leaderboards");
    assert.equal(publicBoards.status, 200);
    const publicChallenge = await fetch(s.origin + "/api/public/challenge");
    assert.equal(publicChallenge.status, 200);
  } finally {
    await s.stop();
  }
});

test("unentitled authenticated user GET /challenge-center is redirected with the dashboard membership gate", async () => {
  const s = await startServer();
  try {
    await activatePaid(s.origin, "lapsed-challenge@example.com");
    const created = await signup(s.origin, "lapsed-challenge@example.com", "Lapsed");
    const cookie = s.cookieOf(created);

    const allowed = await fetch(s.origin + "/challenge-center", { headers: { cookie }, redirect: "manual" });
    assert.equal(allowed.status, 200);

    const cancelled = await postWebhook(s.origin, {
      type: "membership.cancelled",
      data: {
        status: "cancelled",
        product_id: "prod_ixtITiNH8FzLG",
        user: { email: "lapsed-challenge@example.com" },
      },
    });
    assert.equal(cancelled.status, 200);

    for (const path of ["/challenge-center", "/challenge-center/", "/challenge-center.html"]) {
      const res = await fetch(s.origin + path, { headers: { cookie }, redirect: "manual" });
      const body = await res.text();
      assertChallengeDenied(res, "/sign-in?reason=membership", path);
      assert.doesNotMatch(body, /ladder-canvas|Start Your Own Ladder Challenge/);
    }

    const dash = await fetch(s.origin + "/dashboard", { headers: { cookie }, redirect: "manual" });
    assert.equal(dash.status, 302);
    assert.equal(dash.headers.get("location"), "/sign-in?reason=membership");
  } finally {
    await s.stop();
  }
});

test("authenticated member with valid entitlement GET /challenge-center returns 200 and private cache headers", async () => {
  const s = await startServer();
  try {
    await activatePaid(s.origin, "entitled-challenge@example.com");
    const created = await signup(s.origin, "entitled-challenge@example.com", "Entitled");
    const cookie = s.cookieOf(created);

    for (const path of ["/challenge-center", "/challenge-center/", "/challenge-center.html"]) {
      const res = await fetch(s.origin + path, { headers: { cookie, "accept-encoding": "gzip" }, redirect: "manual" });
      assert.equal(res.status, 200, path);
      assert.equal(res.headers.get("cache-control"), "private, no-cache", path);
      assert.match(String(res.headers.get("vary") || ""), /Cookie/i, path);
      const html = await res.text();
      assert.match(html, /ladder-canvas/, path);
      assert.match(html, /Start Your Own Ladder Challenge/, path);
    }
  } finally {
    await s.stop();
  }
});

test("Challenge Center private ladder APIs stay closed to guests and unentitled sessions while public leaderboards stay open", async () => {
  const s = await startServer();
  try {
    for (const path of ["/api/ladder/personal", "/api/ladder/follow", "/api/ladder/auto-slip"]) {
      const guest = await fetch(s.origin + path);
      assert.equal(guest.status, 401, path);
    }
    const official = await fetch(s.origin + "/api/ladder/official");
    assert.equal(official.status, 200);
    const officialJson = await official.json();
    assert.equal(officialJson.source, "Ai_Tiffany");
    assert.equal("email" in officialJson, false);

    await activatePaid(s.origin, "api-challenge@example.com");
    const created = await signup(s.origin, "api-challenge@example.com", "Api Member");
    const cookie = s.cookieOf(created);
    const personal = await fetch(s.origin + "/api/ladder/personal", { headers: { cookie } });
    assert.equal(personal.status, 200);
    const started = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { origin: s.origin, cookie, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", startCoins: 50 }),
    });
    assert.equal(started.status, 200, await started.clone().text());

    const cancelled = await postWebhook(s.origin, {
      type: "membership.cancelled",
      data: {
        status: "cancelled",
        product_id: "prod_ixtITiNH8FzLG",
        user: { email: "api-challenge@example.com" },
      },
    });
    assert.equal(cancelled.status, 200);

    for (const path of ["/api/ladder/personal", "/api/ladder/follow", "/api/ladder/auto-slip"]) {
      const denied = await fetch(s.origin + path, { headers: { cookie } });
      assert.equal(denied.status, 401, path);
      const payload = await denied.json();
      assert.equal(payload.balance, undefined, path);
      assert.equal(payload.startCoins, undefined, path);
    }

    const leaders = await fetch(s.origin + "/api/public/leaderboards");
    assert.equal(leaders.status, 200);
    const home = await fetch(s.origin + "/");
    assert.equal(home.status, 200);
    const board = await fetch(s.origin + "/leaderboard");
    assert.equal(board.status, 200);
  } finally {
    await s.stop();
  }
});
