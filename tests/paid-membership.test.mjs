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
const MONTHLY_CHECKOUT = "https://whop.com/checkout/plan_HZ4SCbTGa16Ci";
const SEASON_CHECKOUT = "https://whop.com/checkout/plan_gb2hOfVGp2CgH";
const BENEFITS = ["AI's picks", "Access to the ladder challenge", "Coins"];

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

function assertBenefits(text) {
  for (const benefit of BENEFITS) assert.match(text, new RegExp(benefit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
}

function assertNoOldPrices(text, label) {
  assert.doesNotMatch(text, /A\$79/, label);
  assert.doesNotMatch(text, /\$549/, label);
  assert.doesNotMatch(text, /plan_uwomUxoOZ8UjB/, label);
}

test("landing and sign-in source keep paid membership benefits and both Whop plans", () => {
  const landing = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const membership = landing.match(/<section id="membership"[\s\S]*?<\/section>/);
  assert.ok(membership, "landing membership section");
  assert.match(membership[0], /Paid membership/);
  assertBenefits(membership[0]);
  assert.match(membership[0], /Monthly/);
  assert.match(membership[0], /A\$9\.99 \/ month/);
  assert.match(membership[0], /3-day free trial/);
  assert.match(membership[0], /Limited-time offer — first 100 clients only/);
  assert.match(membership[0], /Yearly Season Pass/);
  assert.match(membership[0], /A\$99\/year/);
  assert.match(membership[0], /7-day free trial, card required upfront/);
  assert.doesNotMatch(membership[0], /plan_4V3Yv974Q1QZL/);
  assert.match(membership[0], /href="\/membership\/checkout\/monthly"/);
  assert.match(membership[0], /href="\/membership\/checkout\/season"/);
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

  const accounts = readFileSync(join(ROOT, "site/foundations/accounts.js"), "utf8");
  assert.match(accounts, /data-paid-membership/);
  assertBenefits(accounts);
  assert.match(accounts, /A\$9\.99 \/ month/);
  assert.match(accounts, /A\$99\/year/);
  assert.match(accounts, /3-day free trial/);
  assert.match(accounts, /Limited-time offer — first 100 clients only/);
  assert.match(accounts, /Yearly Season Pass/);
  assert.match(accounts, /href="\/membership\/checkout\/monthly"/);
  assert.match(accounts, /href="\/membership\/checkout\/season"/);
  assert.match(accounts, /account-login-tab/);
  assert.match(accounts, /account-signup-tab/);
  assertNoOldPrices(accounts, "accounts.js");

  const server = readFileSync(join(ROOT, "server.mjs"), "utf8");
  assert.match(server, /WHOP_MONTHLY_CHECKOUT_URL/);
  assert.match(server, /WHOP_SEASON_CHECKOUT_URL/);
  assert.match(server, /https:\/\/whop.com\/checkout\/plan_HZ4SCbTGa16Ci/);
  assert.match(server, /https:\/\/whop.com\/checkout\/plan_gb2hOfVGp2CgH/);
  assert.doesNotMatch(server, /plan_4V3Yv974Q1QZL/);
  assert.match(server, /prod_ixtITiNH8FzLG/);
  assertNoOldPrices(server, "server.mjs");
});

test("public membership API and checkout redirects use the two live Whop plans", async () => {
  const s = await startServer();
  try {
    const offer = await fetch(s.origin + "/api/membership");
    assert.equal(offer.status, 200);
    const json = await offer.json();
    assert.equal(json.productId, "prod_ixtITiNH8FzLG");
    assert.deepEqual(json.benefits, BENEFITS);
    assert.equal(json.plans.length, 2);
    assert.equal(json.plans[0].id, "monthly");
    assert.equal(json.plans[0].checkoutUrl, MONTHLY_CHECKOUT);
    assert.equal(json.plans[0].planId, "plan_HZ4SCbTGa16Ci");
    assert.equal(json.plans[0].priceLabel, "A$9.99 / month");
    assert.match(json.plans[0].detail, /Limited-time offer — first 100 clients only/);
    assert.match(json.plans[0].detail, /3-day free trial/);
    assert.equal(json.plans[1].id, "season");
    assert.equal(json.plans[1].checkoutUrl, SEASON_CHECKOUT);
    assert.equal(json.plans[1].planId, "plan_gb2hOfVGp2CgH");
    assert.equal(json.plans[1].priceLabel, "A$99/year");
    assert.equal(json.plans[1].name, "Yearly Season Pass");

    const monthly = await fetch(s.origin + "/membership/checkout/monthly", { redirect: "manual" });
    assert.equal(monthly.status, 302);
    assert.equal(monthly.headers.get("location"), MONTHLY_CHECKOUT);
    const fallback = await fetch(s.origin + "/membership/checkout", { redirect: "manual" });
    assert.equal(fallback.status, 302);
    assert.equal(fallback.headers.get("location"), MONTHLY_CHECKOUT);
    const season = await fetch(s.origin + "/membership/checkout/season", { redirect: "manual" });
    assert.equal(season.status, 302);
    assert.equal(season.headers.get("location"), SEASON_CHECKOUT);

    const landing = await (await fetch(s.origin + "/")).text();
    assert.match(landing, /id="membership"/);
    assertBenefits(landing);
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

test("both Whop checkout URLs and prices can be swapped from one server config", async () => {
  const monthlyUrl = "https://whop.com/checkout/plan_monthlyswap";
  const seasonUrl = "https://whop.com/checkout/plan_seasonswap";
  const s = await startServer({
    WHOP_MONTHLY_CHECKOUT_URL: monthlyUrl,
    WHOP_SEASON_CHECKOUT_URL: seasonUrl,
    WHOP_PRODUCT_ID: "prod_ixtITiNH8FzLG",
    WHOP_MONTHLY_PLAN_ID: "plan_monthlyswap",
    WHOP_SEASON_PLAN_ID: "plan_seasonswap",
    WHOP_MONTHLY_PRICE: "A$9.99 / month",
    WHOP_SEASON_PRICE: "A$99/year",
  });
  try {
    const json = await (await fetch(s.origin + "/api/membership")).json();
    assert.equal(json.plans[0].checkoutUrl, monthlyUrl);
    assert.equal(json.plans[1].checkoutUrl, seasonUrl);
    const monthly = await fetch(s.origin + "/membership/checkout/monthly", { redirect: "manual" });
    assert.equal(monthly.headers.get("location"), monthlyUrl);
    const season = await fetch(s.origin + "/membership/checkout/season", { redirect: "manual" });
    assert.equal(season.headers.get("location"), seasonUrl);
  } finally {
    await s.stop();
  }
});
