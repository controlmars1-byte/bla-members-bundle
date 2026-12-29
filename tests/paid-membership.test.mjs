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
const MONTHLY_CHECKOUT = "https://whop.com/checkout/plan_jKZMb0qknNC6N";
const SEASON_CHECKOUT = "https://whop.com/checkout/plan_xMdXNopVjP0Wc";
const BENEFITS = ["AI's picks", "Access to the ladder challenge", "Coins"];
const PAGE_BENEFITS = ["by Tiffany AI", "Let AI Prep Your Bets While You Sleep"];
const TRIAL_COPY = "Free, 24 hours, no card required — limited to 1 day of AI's prop alert.";
const MONTHLY_COPY = "US$9.99/mo, card required, charged today (Limited-time offer — first 100 clients only). Promotion price: monthly goes back to US$19.95/mo when the offer ends. Renews monthly until cancelled.";
const SEASON_COPY = "US$149/yr, card required, US$0.00 due today — 7 days worth of AI Watching bets. After 7 days, trial expires and card is charged US$149/yr unless cancelled.";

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
  assert.match(text, /Monthly \(Founder Price\)/, label);
  assert.match(text, /Yearly Season Pass \(7-Day Free Trial\)/, label);
  assert.match(text, /Free, 24 hours, no card required — limited to 1 day of AI's prop alert/, label);
  assert.match(text, /Renews monthly until cancelled/, label);
  assert.match(text, /Limited-time offer — first 100 clients only/, label);
  assert.match(text, /7 days worth of AI Watching bets/, label);
  assert.match(text, /US\$0\.00 due today/, label);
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
  assert.equal((membership[0].match(/Join monthly/g) || []).length, 1);
  assert.equal((membership[0].match(/Join yearly season pass/g) || []).length, 1);
  assert.match(membership[0], /membership-plan-grid/);
  assert.match(landing, /align-items: stretch/);
  assert.match(landing, /\.membership-plan-card \{\s*display: flex;\s*flex-direction: column;/);
  assert.match(landing, /\.membership-plan-cta \{\s*margin-top: auto;/);
  assert.match(membership[0], /US\$9\.99 \/ month/);
  assert.match(membership[0], /US\$149\/year/);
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
  assert.match(server, /https:\/\/whop.com\/checkout\/plan_uuDafwEap311V\//);
  assert.match(server, /https:\/\/whop.com\/checkout\/plan_prd0NULF05CV0\//);
  assert.match(server, /https:\/\/whop.com\/checkout\/plan_mf4OfqPB3FNgB\//);
  assert.match(server, /plan_D5sWx7m44aqTI/);
  assert.match(server, /plan_HZ4SCbTGa16Ci/);
  assert.doesNotMatch(server, /plan_4V3Yv974Q1QZL/);
  assert.match(server, /prod_ixtITiNH8FzLG/);
  assertNoOldPrices(server, "server.mjs");
});

test("public offer lists the free month, Monthly and Lifetime, and checkout goes to the new Whop plans", async () => {
  const s = await startServer();
  try {
    const offer=await fetch(s.origin+"/api/membership"), json=await offer.json();
    assert.equal(offer.status,200);assert.equal(json.checkoutOpen,true);
    assert.match(json.plans[1].detail,/US\$2\.99.*US\$9\.99 per month until cancelled/);
    assert.deepEqual(json.plans.map(p=>p.id),["trial-30d","monthly","lifetime"]);
    assert.deepEqual(json.plans.map(p=>p.priceLabel),["Free","US$9.99 / month","US$99.99 once"]);
    assert.deepEqual(json.plans.map(p=>p.checkoutPath),["/join","/membership/checkout/monthly","/membership/checkout/lifetime"]);assert.ok(json.plans.every(p=>p.checkoutUrl===undefined&&p.available));
    for(const path of ["/membership/checkout","/membership/checkout/monthly","/membership/checkout/season","/membership/checkout/trial","/membership/checkout/trial-24h","/membership/checkout/trial-30d","/membership/checkout/free-stats","/membership/checkout/lifetime"]){
      const r=await fetch(s.origin+path,{redirect:"manual"});assert.equal(r.status,302);
      const want=path.endsWith("free-stats")?"/signup":/trial|free/.test(path)?"https://whop.com/checkout/plan_uuDafwEap311V/":/season|lifetime/.test(path)?"https://whop.com/checkout/plan_mf4OfqPB3FNgB/":"https://whop.com/checkout/plan_prd0NULF05CV0/?promoCode=KINGZMONTH2";
      assert.equal(r.headers.get("location"),want,path);
    }
    const home=await (await fetch(s.origin+"/")).text(),landing=await(await fetch(s.origin+"/signup")).text();
    assert.match(home,/href="#join-and-faq"[^>]*data-testid="landing-main-cta"/);assert.match(home,/SEE ALL PLANS/);assert.match(home,/href="\/join"/);assert.doesNotMatch(home,/href="\/stats\/free"/);assert.equal((await fetch(s.origin+"/stats/free",{redirect:"manual"})).headers.get("location"),"/signup");
    for(const path of ["/signup","/reset-password","/public-shell.js","/foundations/accounts.js"]){
      const html=await(await fetch(s.origin+path)).text();
      assert.doesNotMatch(html,/https:\/\/whop.com\/checkout|US\$19\.95|US\$149|Yearly Season Pass|24-Hour Free Trial|yearly season pass/i,path);
    }
    assert.doesNotMatch(landing,/Lifetime Free Stats Account/);assert.match(landing,/30 Day Free Ladder Trial/);assert.match(landing,/US\$99\.99 once/);assert.match(landing,/Pay on Whop/);assert.match(landing,/Start free, no card/);assert.match(landing,/same email/);assert.doesNotMatch(landing,/Checkout on hold|membership=hold/);assert.doesNotMatch(landing,/href="\/stats\/free"/);assert.match(landing,/one 30-day trial/);assert.doesNotMatch(landing,/id="ai-bet-prep"|id="ai-bet-prompt"/);
    const signIn=await(await fetch(s.origin+"/sign-in")).text();assert.match(signIn,/href="\/signup"/);assert.match(signIn,/href="\/auth\/whop"/);
  }finally{await s.stop()}
});
test("checkout env overrides still point the buy links at another plan",async()=>{
 const s=await startServer({WHOP_TRIAL_CHECKOUT_URL:"https://whop.com/checkout/plan_trialswap",WHOP_MONTHLY_CHECKOUT_URL:"https://whop.com/checkout/plan_monthlyswap",WHOP_SEASON_CHECKOUT_URL:"https://whop.com/checkout/plan_seasonswap"});
 try{for(const path of ["/membership/checkout/trial-24h","/membership/checkout/monthly","/membership/checkout/season"]){const r=await fetch(s.origin+path,{redirect:"manual"});assert.match(r.headers.get("location"),/^https:\/\/whop\.com\/checkout\/plan_(trial|monthly|season)swap$/);}assert.doesNotMatch(JSON.stringify(await(await fetch(s.origin+"/api/membership")).json()),/plan_trialswap|plan_monthlyswap|plan_seasonswap/);}finally{await s.stop()}
});
