// Whop-gated login plus public vs paid member visibility.
// Run: node --test tests/whop-membership-gate.test.mjs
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
const work = mkdtempSync(join(tmpdir(), "bla-whop-gate-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
// Mirror the optional server dependency in this isolated fixture.
symlinkSync(join(ROOT, "propline-nba-ingestion.mjs"), join(work, "propline-nba-ingestion.mjs"));
const WEBHOOK_SECRET = "ws_test_court_kingz_membership_gate_secret";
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

test("with the free month switched off, non-members cannot sign up or log in until Whop marks the email paid", async () => {
  const s = await startServer({ CK_FREE_TRIAL: "off" });
  try {
    const blockedSignup = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "visitor@example.com", displayName: "Visitor", password: "correct-horse" }),
    });
    assert.equal(blockedSignup.status, 403);
    const blockedJson = await blockedSignup.json();
    assert.equal(blockedJson.membershipRequired, true);
    assert.match(blockedJson.error, /Paid Court Kingz membership is required/);

    const paid = await postWebhook(s.origin, {
      type: "membership.activated",
      data: {
        status: "trialing",
        product_id: "prod_ixtITiNH8FzLG",
        user: { email: "member@example.com" },
      },
    });
    assert.equal(paid.status, 200);

    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "member@example.com", displayName: "Paid Member", password: "correct-horse" }),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const cookie = s.cookieOf(created);
    const session = await fetch(s.origin + "/api/session", { headers: { cookie } });
    assert.equal(session.status, 200);

    await fetch(s.origin + "/api/auth/logout", {
      method: "POST",
      headers: { origin: s.origin, cookie, "content-type": "application/json" },
      body: "{}",
    });

    const unpaidLogin = await fetch(s.origin + "/api/auth/login", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ login: "visitor@example.com", password: "correct-horse" }),
    });
    assert.equal(unpaidLogin.status, 401);

    const memberLogin = await fetch(s.origin + "/api/auth/login", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ login: "member@example.com", password: "correct-horse" }),
    });
    assert.equal(memberLogin.status, 200, await memberLogin.clone().text());
    const memberCookie = s.cookieOf(memberLogin);
    assert.equal((await fetch(s.origin + "/api/home", { headers: { cookie: memberCookie } })).status, 200);
    assert.equal((await fetch(s.origin + "/api/research", { headers: { cookie: memberCookie } })).status, 200);
    assert.equal((await fetch(s.origin + "/api/blt", { headers: { cookie: memberCookie } })).status, 200);
  } finally {
    await s.stop();
  }
});

test("approved admin accounts can still sign in without a Whop membership", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "owner@example.com", displayName: "Owner", password: "correct-horse" }),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const login = await fetch(s.origin + "/api/auth/login", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ login: "owner@example.com", password: "correct-horse" }),
    });
    assert.equal(login.status, 200);
  } finally {
    await s.stop();
  }
});

test("non-members cannot open the prop page, while the ladder board stays public and coins, bets, slip, and research stay locked", async () => {
  const s = await startServer();
  try {
    const props = await fetch(s.origin + "/dashboard", { redirect: "manual" });
    assert.equal(props.status, 302);
    assert.equal(props.headers.get("location"), "/sign-in");

    const slate = await fetch(s.origin + "/api/court-kings/slate");
    assert.equal(slate.status, 200);
    assert.equal((await slate.json()).public, true);

    const ladder = await fetch(s.origin + "/challenge-center");
    assert.equal(ladder.status, 200);
    const board = await fetch(s.origin + "/api/public/challenge");
    assert.equal(board.status, 200);

    for (const path of ["/api/research", "/api/blt", "/api/rocket", "/api/picks", "/api/bets"]) {
      const res = await fetch(s.origin + path);
      assert.equal(res.status, 401, path);
    }

    const shell = readFileSync(join(ROOT, "site/public-shell.js"), "utf8");
    assert.match(shell, /showMembershipLock/);
    assert.match(shell, /Add to Slip/);
    assert.match(shell, /\/membership\/checkout\/trial-24h/);
    assert.match(shell, /\/membership\/checkout\/monthly/);
    assert.match(shell, /\/membership\/checkout\/season/);
    assert.match(shell, /1 day of AI's prop alert/);
    assert.match(shell, /Renews monthly until cancelled/);
    assert.match(shell, /7 days worth of AI Watching bets/);
    const accounts = readFileSync(join(ROOT, "site/foundations/accounts.js"), "utf8");
    assert.match(accounts, /Paid Whop members sign in with Whop/);
    assert.match(accounts, /2-Leg Alt <span class="ck-acc-picks-word"><small class="ck-acc-hit-rate">90% hit rate<\/small>Picks<\/span> by Tiffany AI/);
    assert.match(accounts, /90% hit rate/);
    assert.doesNotMatch(accounts, /Unlock NBA player NFT cards/);
    assert.match(accounts, /Let AI Prep Your Bets While You Sleep/);
    assert.match(accounts, /membershipRequired/);
    assert.match(accounts, /data-acc-checkout/);
  } finally {
    await s.stop();
  }
});

test("landing sign-in and signup pages serve the Whop-gated form, block unpaid users, and let a paid member register", async () => {
  const s = await startServer({ CK_FREE_TRIAL: "off" });
  try {
    for (const path of ["/signup"]) {
      const html = await (await fetch(s.origin + path)).text();
      assert.match(html, /data-testid="home-join-cta"/, path);
      assert.match(html, /30 Day Free Ladder Trial/, path);
      assert.match(html, /US\$9\.99 \/ month/, path);
      assert.match(html, /US\$99\.99 once/, path);
      assert.match(html, /Pay on Whop/, path);
      assert.match(html, /Start free, no card/, path);
    }

    const blocked = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "unpaid-landing@example.com", displayName: "Unpaid", password: "correct-horse" }),
    });
    assert.equal(blocked.status, 403);
    const blockedJson = await blocked.json();
    assert.equal(blockedJson.membershipRequired, true);
    assert.match(blockedJson.error, /Paid Court Kingz membership is required/);
    assert.equal(blockedJson.plans.length,3);assert.ok(blockedJson.plans.every(p=>p.available&&!/membership=hold/.test(p.checkoutPath)));

    const paid = await postWebhook(s.origin, {
      type: "membership.activated",
      data: {
        status: "trialing",
        product_id: "prod_ixtITiNH8FzLG",
        user: { email: "landing-member@example.com" },
      },
    });
    assert.equal(paid.status, 200);

    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "landing-member@example.com", displayName: "Landing Member", password: "correct-horse" }),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const cookie = s.cookieOf(created);
    const dash = await fetch(s.origin + "/dashboard", { headers: { cookie } });
    assert.equal(dash.status, 200);
    assert.match(await dash.text(), /public-shell\.js/);

    await fetch(s.origin + "/api/auth/logout", {
      method: "POST",
      headers: { origin: s.origin, cookie, "content-type": "application/json" },
      body: "{}",
    });

    const login = await fetch(s.origin + "/api/auth/login", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ login: "landing-member@example.com", password: "correct-horse" }),
    });
    assert.equal(login.status, 200, await login.clone().text());
    const loginCookie = s.cookieOf(login);
    const signedIn = await fetch(s.origin + "/sign-in", { headers: { cookie: loginCookie }, redirect: "manual" });
    assert.equal(signedIn.status, 302);
    assert.equal(signedIn.headers.get("location"), "/dashboard");
  } finally {
    await s.stop();
  }
});

test("Whop verification accepts active memberships from all three live plans and the previous monthly plan", async () => {
  const s = await startServer({ CK_FREE_TRIAL: "off" });
  try {
    const plans = [
      ["trial-member@example.com", "plan_D5sWx7m44aqTI"],
      ["monthly-member@example.com", "plan_eqnD51i2LEK8T"],
      ["season-member@example.com", "plan_gb2hOfVGp2CgH"],
      ["us-monthly@example.com", "plan_jKZMb0qknNC6N"],
      ["us-season@example.com", "plan_xMdXNopVjP0Wc"],
      ["legacy-member@example.com", "plan_HZ4SCbTGa16Ci"],
    ];
    for (const [email, planId] of plans) {
      const paid = await postWebhook(s.origin, {
        type: "membership.activated",
        data: {
          status: "trialing",
          plan_id: planId,
          product_id: "prod_otherplanproduct",
          user: { email },
        },
      });
      assert.equal(paid.status, 200, planId);
      const created = await fetch(s.origin + "/api/auth/signup", {
        method: "POST",
        headers: { origin: s.origin, "content-type": "application/json" },
        body: JSON.stringify({ email, displayName: "Plan Member", password: "correct-horse" }),
      });
      assert.equal(created.status, 201, planId + " " + await created.clone().text());
    }

    const rejected = await postWebhook(s.origin, {
      type: "membership.activated",
      data: {
        status: "trialing",
        plan_id: "plan_unknownOther",
        product_id: "prod_otherplanproduct",
        user: { email: "unknown-plan@example.com" },
      },
    });
    assert.equal(rejected.status, 200);
    const blocked = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "unknown-plan@example.com", displayName: "Unknown", password: "correct-horse" }),
    });
    assert.equal(blocked.status, 403);
  } finally {
    await s.stop();
  }
});

test("free month: sign up with an email, one 30-day trial per email (aliases included), then a paused account", async () => {
  const s = await startServer({ CK_SIGNUP_CHALLENGE: "off" });
  const post = (path, body, cookie) => fetch(s.origin + path, {
    method: "POST",
    headers: { origin: s.origin, "content-type": "application/json", ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
  });
  try {
    const first = await post("/api/auth/signup", { email: "Fresh.Face+one@gmail.com", username: "freshface", displayName: "Fresh", password: "correct-horse" });
    assert.equal(first.status, 201, await first.clone().text());
    const cookie = s.cookieOf(first);
    assert.equal((await fetch(s.origin + "/api/home", { headers: { cookie } })).status, 200);
    assert.equal((await fetch(s.origin + "/api/blt", { headers: { cookie } })).status, 200);

    // Same person, different spelling of the email: no second free month.
    const again = await post("/api/auth/signup", { email: "freshface@gmail.com", username: "freshface2", displayName: "Again", password: "correct-horse" });
    assert.equal(again.status, 409);
    assert.match((await again.json()).error, /already used its free month/);

    // The saved account can sign back in during the month.
    const login = await post("/api/auth/login", { login: "freshface", password: "correct-horse" });
    assert.equal(login.status, 200, await login.clone().text());
  } finally {
    await s.stop();
  }
});

test("free month ends, and a stranger can't turn someone else's paid email into their account", async () => {
  const s = await startServer({ CK_TRIAL_DAYS: "0.00003", CK_SIGNUP_CHALLENGE: "off" });
  const post = (path, body) => fetch(s.origin + path, { method: "POST", headers: { origin: s.origin, "content-type": "application/json" }, body: JSON.stringify(body) });
  try {
    const made = await post("/api/auth/signup", { email: "victim@example.com", username: "squatter", displayName: "Squatter", password: "squatter-pass-1" });
    assert.equal(made.status, 201, await made.clone().text());
    await new Promise((r) => setTimeout(r, 3500));
    const ended = await post("/api/auth/login", { login: "squatter", password: "squatter-pass-1" });
    assert.ok([401, 403].includes(ended.status), "after the month the account is paused: " + ended.status);
    // The real owner pays on Whop with that email. The unchecked website account must NOT become paid.
    const paid = await postWebhook(s.origin, { type: "membership.activated", data: { status: "active", product_id: "prod_ixtITiNH8FzLG", user: { email: "victim@example.com" } } });
    assert.equal(paid.status, 200);
    const still = await post("/api/auth/login", { login: "squatter", password: "squatter-pass-1" });
    assert.ok([401, 403].includes(still.status), "an email nobody checked can't inherit a paid membership: " + still.status);
  } finally {
    await s.stop();
  }
});

test("free month needs the bot check: no answer or a wrong answer is refused, the right answer works once, a filled trap field is refused", async () => {
  const s = await startServer();
  const post = (body) => fetch(s.origin + "/api/auth/signup", { method: "POST", headers: { origin: s.origin, "content-type": "application/json" }, body: JSON.stringify(body) });
  const ask = async () => { const j = await (await fetch(s.origin + "/api/auth/challenge")).json(); const m = /(\d+) \+ (\d+)/.exec(j.question); return { ticket: j.ticket, sum: Number(m[1]) + Number(m[2]) }; };
  try {
    const base = { email: "bot.check@example.com", displayName: "Bot", password: "correct-horse" };
    assert.equal((await post(base)).status, 400, "no check at all");
    const c1 = await ask();
    assert.equal((await post({ ...base, challengeTicket: c1.ticket, challengeAnswer: String(c1.sum + 1) })).status, 400, "wrong answer");
    const c2 = await ask();
    assert.equal((await post({ ...base, challengeTicket: c2.ticket, challengeAnswer: String(c2.sum), website: "http://spam.example" })).status, 400, "trap field filled");
    const c3 = await ask();
    const ok = await post({ ...base, challengeTicket: c3.ticket, challengeAnswer: String(c3.sum), stay: false });
    assert.equal(ok.status, 201, await ok.clone().text());
    assert.match(ok.headers.getSetCookie().join(";"), /Max-Age=43200/, "unticked stay-signed-in = 12 hours");
    const again = await post({ ...base, email: "bot.check2@example.com", challengeTicket: c3.ticket, challengeAnswer: String(c3.sum) });
    assert.equal(again.status, 400, "a ticket can't be used twice");
    const tickets = [];
    for (let i = 0; i < 24; i++) tickets.push((await ask()).ticket);
    assert.equal(new Set(tickets).size, tickets.length, "each bot-check ticket is unique, even in the same second");
    const fresh = await ask();
    const second = await post({ email: "bot.check3@example.com", displayName: "Bot Three", password: "correct-horse", challengeTicket: fresh.ticket, challengeAnswer: String(fresh.sum) });
    assert.equal(second.status, 201, await second.clone().text());
  } finally {
    await s.stop();
  }
});
