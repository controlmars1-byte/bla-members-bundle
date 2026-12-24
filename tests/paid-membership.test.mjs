// Paid membership CTAs on the landing page and sign-in flow, both via one Whop checkout config.
// Run: node --test tests/paid-membership.test.mjs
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
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-membership-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
};
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const TRIAL_CHECKOUT = "https://whop.com/checkout/plan_D5sWx7m44aqTI";
const MONTHLY_CHECKOUT = "https://whop.com/checkout/plan_eqnD51i2LEK8T";
const SEASON_CHECKOUT = "https://whop.com/checkout/plan_gb2hOfVGp2CgH";
const BENEFITS = ["AI's picks", "Access to the ladder challenge", "Coins"];
const PAGE_BENEFITS = ["by Tiffany AI", "Unlock NBA player NFT cards", "Let AI Prep Your Bets While You Sleep"];
const TRIAL_COPY = "Free, 24 hours, no card required — limited to 1 day of AI's prop alert.";
const MONTHLY_COPY = "A$9.99/mo, card required, A$0.00 due today — 3 days worth of AI Watching bets (Limited-time offer — first 100 clients only). After 3 days, trial expires and card is charged A$9.99/mo unless cancelled.";
const SEASON_COPY = "A$99/yr, card required, A$0.00 due today — 7 days worth of AI Watching bets. After 7 days, trial expires and card is charged A$99/yr unless cancelled.";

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
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, stop };
}

function assertBenefits(text, benefits = BENEFITS) {
  for (const benefit of benefits) assert.match(text, new RegExp(benefit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
}

function assertNoOldPrices(text, label) {
  assert.doesNotMatch(text, /A\$79/, label);
  assert.doesNotMatch(text, /\$549/, label);
  assert.doesNotMatch(text, /plan_uwomUxoOZ8UjB/, label);
}

function assertThreePlans(text, label) {
  assert.match(text, /24-Hour Free Trial \(No Card Required\)/, label);
  assert.match(text, /Monthly \(3-Day Free Trial\)/, label);
  assert.match(text, /Yearly Season Pass \(7-Day Free Trial\)/, label);
  assert.match(text, /Free, 24 hours, no card required — limited to 1 day of AI's prop alert/, label);
  assert.match(text, /3 days worth of AI Watching bets/, label);
  assert.match(text, /Limited-time offer — first 100 clients only/, label);
  assert.match(text, /7 days worth of AI Watching bets/, label);
  assert.match(text, /A\$0\.00 due today/, label);
  assert.match(text, /href="\/membership\/checkout\/trial-24h"/, label);
  assert.match(text, /href="\/membership\/checkout\/monthly"/, label);
  assert.match(text, /href="\/membership\/checkout\/season"/, label);
  assert.doesNotMatch(text, /plan_HZ4SCbTGa16Ci/, label);
}

test("landing and sign-in source keep paid membership benefits and all three Whop plans", () => {
  const landing = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const membership = landing.match(/<section id="membership"[\s\S]*?<\/section>/);
  assert.ok(membership, "landing membership section");
  assert.match(membership[0], /Paid membership/);
  assertBenefits(membership[0], PAGE_BENEFITS);
  assert.match(membership[0], /90% hit rate/);
  assertThreePlans(membership[0], "landing membership");
  assert.equal((membership[0].match(/data-membership-plan="/g) || []).length, 3);
  assert.equal((membership[0].match(/Start monthly trial/g) || []).length, 1);
  assert.equal((membership[0].match(/Join yearly season pass/g) || []).length, 1);
  assert.match(membership[0], /membership-plan-grid/);
  assert.match(landing, /align-items: stretch/);
  assert.match(landing, /\.membership-plan-card \{\s*display: flex;\s*flex-direction: column;/);
  assert.match(landing, /\.membership-plan-cta \{\s*margin-top: auto;/);
  assert.match(membership[0], /A\$9\.99 \/ month/);
  assert.match(membership[0], /A\$99\/year/);
  assert.doesNotMatch(membership[0], /plan_4V3Yv974Q1QZL/);
  assert.match(membership[0], /id="account"/);
  assert.match(membership[0], /Choose Your Control Mode/);
  assert.match(membership[0], /AI Control/);
  assert.match(membership[0], /Professional Mode \(Your Own Control\)/);
  assert.match(membership[0], /filter out trap players/);
  assert.match(membership[0], /build your own singles/);
  assertNoOldPrices(membership[0], "landing membership");
  assert.match(landing, /id="ladder-preview"/);
  assert.match(landing, /id="features"/);
  assert.match(landing, /id="leaderboard"/);
  assert.match(landing, /id="cta-banner"/);
  assert.match(landing, /\/membership\.js/);
  assert.doesNotMatch(landing, /plan_HZ4SCbTGa16Ci/);

  const accounts = readFileSync(join(ROOT, "site/foundations/accounts.js"), "utf8");
  assert.match(accounts, /data-paid-membership/);
  assertBenefits(accounts, PAGE_BENEFITS);
  assert.match(accounts, /90% hit rate/);
  assert.match(accounts, /After you join, sign in with Whop/);
  assert.doesNotMatch(accounts, /ck-acc-plans/);
  assert.doesNotMatch(accounts, /data-membership-plan=/);
  assert.match(accounts, /href="\/membership\/checkout\/monthly"/);
  assert.match(accounts, /href="\/membership\/checkout\/season"/);
  assert.match(accounts, /Sign in with Whop/);
  assert.doesNotMatch(accounts, /account-login-tab/);
  assert.doesNotMatch(accounts, /account-signup-tab/);
  assert.doesNotMatch(accounts, /plan_HZ4SCbTGa16Ci/);
  assertNoOldPrices(accounts, "accounts.js");

  const server = readFileSync(join(ROOT, "server.mjs"), "utf8");
  assert.match(server, /WHOP_TRIAL_CHECKOUT_URL/);
  assert.match(server, /WHOP_MONTHLY_CHECKOUT_URL/);
  assert.match(server, /WHOP_SEASON_CHECKOUT_URL/);
  assert.match(server, /https:\/\/whop.com\/checkout\/plan_D5sWx7m44aqTI/);
  assert.match(server, /https:\/\/whop.com\/checkout\/plan_eqnD51i2LEK8T/);
  assert.match(server, /https:\/\/whop.com\/checkout\/plan_gb2hOfVGp2CgH/);
  assert.match(server, /plan_HZ4SCbTGa16Ci/);
  assert.doesNotMatch(server, /plan_4V3Yv974Q1QZL/);
  assert.match(server, /prod_ixtITiNH8FzLG/);
  assertNoOldPrices(server, "server.mjs");
});

test("public membership API and checkout redirects use the three live Whop plans", async () => {
  const s = await startServer();
  try {
    const offer = await fetch(s.origin + "/api/membership");
    assert.equal(offer.status, 200);
    const json = await offer.json();
    assert.equal(json.productId, "prod_ixtITiNH8FzLG");
    assert.deepEqual(json.benefits, BENEFITS);
    assert.equal(json.plans.length, 3);
    assert.equal(json.plans[0].id, "trial-24h");
    assert.equal(json.plans[0].checkoutUrl, TRIAL_CHECKOUT);
    assert.equal(json.plans[0].planId, "plan_D5sWx7m44aqTI");
    assert.equal(json.plans[0].priceLabel, "Free");
    assert.equal(json.plans[0].checkoutPath, "/membership/checkout/trial-24h");
    assert.equal(json.plans[0].detail, TRIAL_COPY);
    assert.equal(json.plans[1].id, "monthly");
    assert.equal(json.plans[1].checkoutUrl, MONTHLY_CHECKOUT);
    assert.equal(json.plans[1].planId, "plan_eqnD51i2LEK8T");
    assert.equal(json.plans[1].priceLabel, "A$9.99 / month");
    assert.equal(json.plans[1].detail, MONTHLY_COPY);
    assert.equal(json.plans[2].id, "season");
    assert.equal(json.plans[2].checkoutUrl, SEASON_CHECKOUT);
    assert.equal(json.plans[2].planId, "plan_gb2hOfVGp2CgH");
    assert.equal(json.plans[2].priceLabel, "A$99/year");
    assert.equal(json.plans[2].name, "Yearly Season Pass (7-Day Free Trial)");
    assert.equal(json.plans[2].detail, SEASON_COPY);

    const trial = await fetch(s.origin + "/membership/checkout/trial-24h", { redirect: "manual" });
    assert.equal(trial.status, 302);
    assert.equal(trial.headers.get("location"), TRIAL_CHECKOUT);
    const monthly = await fetch(s.origin + "/membership/checkout/monthly", { redirect: "manual" });
    assert.equal(monthly.status, 302);
    assert.equal(monthly.headers.get("location"), MONTHLY_CHECKOUT);
    const fallback = await fetch(s.origin + "/membership/checkout", { redirect: "manual" });
    assert.equal(fallback.status, 302);
    assert.equal(fallback.headers.get("location"), MONTHLY_CHECKOUT);
    const season = await fetch(s.origin + "/membership/checkout/season", { redirect: "manual" });
    assert.equal(season.status, 302);
    assert.equal(season.headers.get("location"), SEASON_CHECKOUT);

    const landing = await (await fetch(s.origin + "/signup")).text();
    assert.match(landing, /id="membership"/);
    assertBenefits(landing, PAGE_BENEFITS);
    assert.match(landing, /90% hit rate/);
    assert.match(landing, /href="\/membership\/checkout\/trial-24h"/);
    assert.match(landing, /href="\/membership\/checkout\/monthly"/);
    assert.match(landing, /href="\/membership\/checkout\/season"/);
    assertNoOldPrices(landing, "served landing");

    const signIn = await (await fetch(s.origin + "/sign-in")).text();
    assert.match(signIn, /foundations\/accounts\.js/);
    assert.match(signIn, /\/membership\.js/);
    assert.match(signIn, /id="account"/);
    assert.match(signIn, /Choose Your Control Mode/);
    const signup = await (await fetch(s.origin + "/signup")).text();
    assert.match(signup, /id="account"/);
    assert.match(signup, /foundations\/accounts\.js/);
  } finally {
    await s.stop();
  }
});

test("all three Whop checkout URLs and prices can be swapped from one server config", async () => {
  const trialUrl = "https://whop.com/checkout/plan_trialswap";
  const monthlyUrl = "https://whop.com/checkout/plan_monthlyswap";
  const seasonUrl = "https://whop.com/checkout/plan_seasonswap";
  const s = await startServer({
    WHOP_TRIAL_CHECKOUT_URL: trialUrl,
    WHOP_MONTHLY_CHECKOUT_URL: monthlyUrl,
    WHOP_SEASON_CHECKOUT_URL: seasonUrl,
    WHOP_PRODUCT_ID: "prod_ixtITiNH8FzLG",
    WHOP_TRIAL_PLAN_ID: "plan_trialswap",
    WHOP_MONTHLY_PLAN_ID: "plan_monthlyswap",
    WHOP_SEASON_PLAN_ID: "plan_seasonswap",
    WHOP_TRIAL_PRICE: "Free",
    WHOP_MONTHLY_PRICE: "A$9.99 / month",
    WHOP_SEASON_PRICE: "A$99/year",
  });
  try {
    const json = await (await fetch(s.origin + "/api/membership")).json();
    assert.equal(json.plans[0].checkoutUrl, trialUrl);
    assert.equal(json.plans[1].checkoutUrl, monthlyUrl);
    assert.equal(json.plans[2].checkoutUrl, seasonUrl);
    const trial = await fetch(s.origin + "/membership/checkout/trial-24h", { redirect: "manual" });
    assert.equal(trial.headers.get("location"), trialUrl);
    const monthly = await fetch(s.origin + "/membership/checkout/monthly", { redirect: "manual" });
    assert.equal(monthly.headers.get("location"), monthlyUrl);
    const season = await fetch(s.origin + "/membership/checkout/season", { redirect: "manual" });
    assert.equal(season.headers.get("location"), seasonUrl);
  } finally {
    await s.stop();
  }
});
