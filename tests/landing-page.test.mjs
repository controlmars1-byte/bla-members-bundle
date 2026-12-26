// Public Court Kingz landing page routes, copy, and auth links.
// Run: node --test tests/landing-page.test.mjs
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

let ckTestCookieSeq = 0;
async function ckTestCookie(origin) {
  const email = "viewer" + Date.now() + "x" + (ckTestCookieSeq++) + "@example.com";
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName: "Viewer " + ckTestCookieSeq, password: "correct-horse" }),
  });
  return created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}


const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-landing-"));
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

function assertLanding(html,held=false) {
  assert.match(html, /EVERY COURT HAS A/);
  assert.match(html, /KING\./);
  assert.match(html, /\/brand\/ck-logo\.png/);
  assert.match(html, /href="\/sign-in"/);
  assert.doesNotMatch(html, /href="\/login"/);
  assert.match(html, />Home</);
  assert.match(html, /href="\/dashboard#\/\?member=court-kings"/);
  assert.match(html, />Props</);
  assert.match(html, /href="\/challenge-center"/);
  assert.match(html, />Challenge Center</);
  assert.match(html, /href="\/hub"/);
  assert.match(html, />The Hub</);
  assert.doesNotMatch(html, /data-settings-link/);
  assert.match(html, /Sign In/);
  assert.match(html, /Sign Out/);
  assert.doesNotMatch(html, /data-notify|bell-btn|>BELL</);
  assert.match(html, /Interactive 3D Arena/);
  assert.match(html, /hero-canvas/);
  assert.match(html, /Research <strong class="text-white">NBA player props<\/strong> the smarter way\. Our <strong class="text-emerald-300">Crown Rating<\/strong> turns form and matchups into one clear score\./);
  assert.doesNotMatch(html, /compare recent form and matchups, then check your picks against final results/);
  assert.doesNotMatch(html, /Take on the <strong class="text-emerald-300">10-level ladder<\/strong> with virtual coins/);
  assert.doesNotMatch(html, /CLIMB THE LADDER/);
  assert.doesNotMatch(html, /Free Prop Stats, Ladder Challenge leaderboards, and AI Watching levels/);
  assert.doesNotMatch(html, /Tiffany AI 2-leg parlays unlock at \$9\.99\/mo after you sign in/);
  assert.match(html, /10-Level Ladder Challenge/);
  assert.match(html, /Live NBA Leaderboard/);
  assert.match(html, /Trophy Room &amp; Legendary Vault/);
  assert.match(html, /Top Prop Results/);
  assert.doesNotMatch(html, /Climb from Rookie to Hall of Fame \/ Legend with interactive streak multipliers, physics-driven 3D bounces, and escalating light-beam celebrations at every tier\./);
  assert.doesNotMatch(html, /x1\.1 → x5\.0 Streak Multipliers/);
  assert.doesNotMatch(html, /Compare ladder ranks, points and streaks as you move through the levels\./);
  assert.doesNotMatch(html, /Rankings &amp; Streaks/);
  assert.doesNotMatch(html, /Showcase your 3D three-pointer hoop-and-floor bounce achievements, gleaming golden championship trophies, and custom emerald-and-gold vault rings\./);
  assert.doesNotMatch(html, /3D Showcase &amp; Championship Rings/);
  assert.doesNotMatch(html, /See how pregame picks finished\. Compare hits and misses by market, with pending results shown separately\./);
  assert.doesNotMatch(html, /View Top Prop Results/);
  assert.doesNotMatch(html, /Challenge Center • Level 10/);
  assert.doesNotMatch(html, /Challenge Center · Level 10/);
  assert.match(html, /Choose a ladder, track your progress and compare your results with other members\./);
  assert.match(html, /id="membership"/);
  assert.match(html, /2-Leg Alt <span class="ck-acc-picks-word"><small class="ck-acc-hit-rate">90% hit rate<\/small>Picks<\/span> by Tiffany AI/);
  assert.match(html, /90% hit rate/);
  assert.doesNotMatch(html, /Unlock NBA player NFT cards/);
  assert.match(html, /Let AI Prep Your Bets While You Sleep/);
  if(held){
    assert.doesNotMatch(html,/Lifetime Free Stats Account/);assert.match(html,/30 Day Free Ladder Trial/);
    assert.match(html,/US\$9\.99 \/ month/);assert.match(html,/US\$99\.99 once/);assert.match(html,/Pay on Whop/);
    assert.doesNotMatch(html,/id="ai-bet-prep"|id="ai-bet-prompt"|US\$149|US\$19\.95/);
  }else{
  assert.match(html, /href="\/membership\/checkout\/trial-24h"/);
  assert.match(html, /href="\/membership\/checkout\/monthly"/);
  assert.match(html, /href="\/membership\/checkout\/season"/);
  assert.match(html, /24-Hour Free Trial \(No Card Required\)/);
  assert.match(html, /US\$9\.99 \/ month/);
  assert.match(html, /US\$149\/year/);
  assert.match(html, /1 day of AI's prop alert/);
  assert.match(html, /Renews monthly until cancelled/);
  assert.match(html, /Limited-time offer — first 100 clients only/);
  assert.match(html, /Yearly Season Pass/);
  assert.match(html, /7 days worth of AI Watching bets/);
  assert.doesNotMatch(html, /plan_HZ4SCbTGa16Ci/);
  assert.match(html, /id="ai-bet-prep"/);
  }
  assert.doesNotMatch(html, /A\$79/);
  assert.doesNotMatch(html, /\$549/);
}

test("the moved home page with plans is served at /signup, and /sign-in is the short street page", async () => {
  const s = await startServer();
  try {
    for (const path of ["/signup"]) {
      const res = await fetch(s.origin + path);
      const html = await res.text();
      assert.equal(res.status, 200, path);
      assert.match(html, /data-testid="home-join-cta"/, path);
      assert.match(html, /KNOW THE GAME/);
      assert.match(html, /id="membership"/);
      assert.match(html, /30 Day Free Ladder Trial/);
      assert.match(html, /Start free, no card/);
      assert.match(html, /href="\/join"/);
      assert.match(html, /href="\/sign-in"/);
    }

    const legacy = await fetch(s.origin + "/login", { redirect: "manual" });
    assert.equal(legacy.status, 302);
    assert.equal(legacy.headers.get("location"), "/sign-in");

    const login = await fetch(s.origin + "/sign-in", { redirect: "manual" });
    const loginHtml = await login.text();
    assert.equal(login.status, 200);
    assert.match(loginHtml, /Every Court Has A King/);
    assert.match(loginHtml, /href="\/signup"/);
    for (const art of ["/sign-in.css", "/art/sign-in/street-court.webp", "/art/sign-in/street-court-mobile.webp"]) assert.equal((await fetch(s.origin + art)).status, 200, art);

    const signup = await fetch(s.origin + "/signup", { redirect: "manual" });
    const signupHtml = await signup.text();
    assert.equal(signup.status, 200);
    assert.match(signupHtml, /data-testid="home-join-cta"/);
    assert.match(signupHtml, /id="membership"/);
    assert.match(signupHtml, /Pay on Whop/);

    const dash = await fetch(s.origin + "/dashboard", { redirect: "manual" });
    assert.equal(dash.status, 302);
    assert.equal(dash.headers.get("location"), "/sign-in");

    const props = await fetch(s.origin + "/props", { redirect: "manual" });
    assert.equal(props.status, 200, "Props is open to guests, read-only");
    assert.match(await props.text(), /public-shell\.js/);

    const challenge = await fetch(s.origin + "/challenge-center", { headers: { cookie: await ckTestCookie(s.origin) } });
    assert.equal(challenge.status, 200);
    assert.match(await challenge.text(), /ladder-canvas/);

    const board = await fetch(s.origin + "/leaderboard", { headers: { cookie: await ckTestCookie(s.origin) } });
    assert.equal(board.status, 200);
    const boardHtml = await board.text();
    assert.match(boardHtml, /Ladder Challenge/);
    assert.match(boardHtml, /Professional Bettors/);
    assert.match(boardHtml, /Demo \/ Preview Leaderboard Entries/);
  } finally {
    await s.stop();
  }
});

test("guests start at read-only Props; the red and black landing and its legacy aliases keep search tags, plans and sign-in", async () => {
  const s = await startServer();
  try {
    for (const path of ["/", "/?utm_source=demo"]) {
      const root = await fetch(s.origin + path, { redirect: "manual" });
      assert.equal(root.status, 302);
      assert.equal(root.headers.get("location"), "/props" + new URL(path, s.origin).search);
      assert.equal(root.headers.get("cache-control"), "no-store");
      const props = await fetch(s.origin + root.headers.get("location"), { redirect: "manual" });
      assert.equal(props.status, 200);
      const shell = await props.text();
      assert.match(shell, /public-shell\.js/);
      assert.match(shell, /<meta name="robots" content="noindex"/);
      assert.doesNotMatch(shell, /data-testid="landing-main-cta"/);
    }
    const head = await fetch(s.origin + "/", { method: "HEAD", redirect: "manual" });
    assert.equal(head.status, 302);
    assert.equal(head.headers.get("location"), "/props");
    assert.equal(await head.text(), "");
    for (const path of ["/home", "/landing", "/landing.html", "/home?utm_source=demo"]) {
      const legacy = await fetch(s.origin + path, { redirect: "manual" });
      assert.equal(legacy.status, 302);
      assert.equal(legacy.headers.get("location"), "/landing-page" + new URL(path, s.origin).search);
      assert.equal(legacy.headers.get("cache-control"), "no-store");
    }
    for (const path of ["/landing-page", "/landing-page/", "/home", "/landing"]) {
      const res = await fetch(s.origin + path);
      const html = await res.text();
      assert.equal(res.status, 200, path);
      assert.match(html, /data-testid="landing-main-cta"/, path);
      assert.match(html, /href="\/signup"[^>]*data-testid="landing-main-cta"/);
      assert.match(html, /href="\/join"[^>]*data-testid="landing-free-cta"/);
      assert.match(html, /href="\/sign-in"/);
      assert.match(html, /<title>NBA Player Prop Stats/);
      assert.match(html, /<link rel="canonical" href="https:\/\/court-kingz\.com\/landing-page"/);
      assert.match(html, /<meta property="og:url" content="https:\/\/court-kingz\.com\/landing-page"/);
      assert.match(html, /google-site-verification/);
      assert.equal((html.match(/id=GTM-TBKPG534/g) || []).length, 1);
      assert.doesNotMatch(html, /noindex|landing-preview|coins into dollars|guaranteed|sure win|proven/i);
      assert.match(html, /Play Coins only/);
      assert.match(html, /ck-signup-hero-redblack-16x9\.webp/);
      for (const [, url] of html.matchAll(/(?:src|href)="(\/assets\/landing-redblack\/[^"]+|\/redblack-landing\.(?:css|js)|\/nba-props-guides-faq\.html)"/g)) assert.equal((await fetch(s.origin + url)).status, 200, url);
    }
    const moved = await (await fetch(s.origin + "/signup")).text();
    assert.match(moved, /data-testid="home-join-cta"/);
    assert.match(moved, /See All Plans/);
    assert.match(moved, /Start free, no card/);
    assert.match(moved, /href="\/join"/);
    assert.doesNotMatch(moved, /href="\/stats\/free"/);
  } finally {
    await s.stop();
  }
});

test("authenticated members bypass the guest page while invalid sessions do not", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "landing@example.com", displayName: "Landing", password: "correct-horse", avatar: { kind: "preset", id: "crown" } }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);

    for (const path of ["/", "/home", "/landing", "/landing.html", "/landing-page", "/?utm_source=demo"]) {
      const home = await fetch(s.origin + path, { headers: { cookie }, redirect: "manual" });
      assert.equal(home.status, 302);
      assert.equal(home.headers.get("location"), "/dashboard" + new URL(path, s.origin).search);
      assert.equal(home.headers.get("cache-control"), "no-store");
    }
    const invalid = await fetch(s.origin + "/", { headers: { cookie: "bl_session=expired.invalid" } });
    assert.match(await invalid.text(), /public-shell\.js/);
    assert.equal(new URL(invalid.url).pathname, "/props");

    const dash = await fetch(s.origin + "/dashboard", { headers: { cookie } });
    const dashHtml = await dash.text();
    assert.equal(dash.status, 200);
    assert.match(dashHtml, /foundations\/accounts\.js/);

    const profile = await fetch(s.origin + "/profile", { headers: { cookie } });
    assert.equal(profile.status, 200);
    assert.match(await profile.text(), /Profile Hub/);

    const settings = await fetch(s.origin + "/settings", { headers: { cookie } });
    assert.equal(settings.status, 200);
    const settingsHtml = await settings.text();
    assert.match(settingsHtml, /<h1>Settings<\/h1>/);
    assert.match(settingsHtml, /My Coins/);
    assert.doesNotMatch(settingsHtml, /Dashboard Style/);
    assert.doesNotMatch(settingsHtml, /Max Stake % of Port/);

    const login = await fetch(s.origin + "/sign-in", { headers: { cookie }, redirect: "manual" });
    assert.equal(login.status, 302);
    assert.equal(login.headers.get("location"), "/dashboard");
  } finally {
    await s.stop();
  }
});

test("login accepts court-kingz.com and the other public site origins", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "origin@example.com", displayName: "Origin", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);

    for (const origin of [
      "https://court-kingz.com",
      "https://www.court-kingz.com",
      "https://bla-members-backup.onrender.com",
    ]) {
      const login = await fetch(s.origin + "/api/auth/login", {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ login: "origin@example.com", password: "correct-horse" }),
      });
      assert.equal(login.status, 200, origin + " " + (await login.clone().text()));
    }
  } finally {
    await s.stop();
  }
});

test("landing source files keep the approved public copy", () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  assertLanding(html);
  assert.match(html, /\/brand\/ck-logo\.png/);
  const accounts = readFileSync(join(ROOT, "site/foundations/accounts.js"), "utf8");
  assert.match(accounts, /location\.replace\("\/dashboard"\)/);
  assert.match(accounts, /Sign in with Whop/);
  assert.match(accounts, /data-paid-membership/);
  assert.match(accounts, /2-Leg Alt <span class="ck-acc-picks-word"><small class="ck-acc-hit-rate">90% hit rate<\/small>Picks<\/span> by Tiffany AI/);
  assert.match(accounts, /90% hit rate/);
  assert.doesNotMatch(accounts, /Unlock NBA player NFT cards/);
  assert.match(accounts, /Let AI Prep Your Bets While You Sleep/);
});

test("landing feature cards keep icon titles and omit descriptions and arrow rows", () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const features = html.match(/<section id="features"[\s\S]*?<\/section>/);
  assert.ok(features, "features section");
  const section = features[0];

  assert.match(section, /10-Level Ladder Challenge/);
  assert.match(section, /Live NBA Leaderboard/);
  assert.match(section, /Trophy Room &amp; Legendary Vault/);
  assert.match(section, /Top Prop Results/);
  assert.equal((section.match(/<article /g) || []).length, 4);
  assert.equal((section.match(/<h3 /g) || []).length, 4);
  assert.doesNotMatch(section, /<p[\s>]/);
  assert.doesNotMatch(section, /<span>→<\/span>/);

  assert.doesNotMatch(html, /Climb from Rookie to Hall of Fame \/ Legend with interactive streak multipliers, physics-driven 3D bounces, and escalating light-beam celebrations at every tier\./);
  assert.doesNotMatch(html, /x1\.1 → x5\.0 Streak Multipliers/);
  assert.doesNotMatch(html, /Compare ladder ranks, points and streaks as you move through the levels\./);
  assert.doesNotMatch(html, /Rankings &amp; Streaks/);
  assert.doesNotMatch(html, /Showcase your 3D three-pointer hoop-and-floor bounce achievements, gleaming golden championship trophies, and custom emerald-and-gold vault rings\./);
  assert.doesNotMatch(html, /3D Showcase &amp; Championship Rings/);
  assert.doesNotMatch(html, /See how pregame picks finished\. Compare hits and misses by market, with pending results shown separately\./);
  assert.doesNotMatch(html, /View Top Prop Results/);
});

test("landing ladder callout drops the Level 10 badge and does not advertise paused NFT cards", () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const banner = html.match(/<section id="cta-banner"[\s\S]*?<\/section>/);
  assert.ok(banner, "cta banner");
  assert.doesNotMatch(banner[0], /Challenge Center • Level 10/);
  assert.doesNotMatch(banner[0], /Challenge Center · Level 10/);
  assert.match(banner[0], /Start Your <span class="text-gold-gradient">NBA Ladder Challenge<\/span>/);
  assert.doesNotMatch(banner[0], /NFT/i);
  assert.match(banner[0], /Choose a ladder, track your progress and compare your results with other members\./);
});

test("landing hero subtitle uses the Crown Rating copy", () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const subtitle = html.match(/<h1[\s\S]*?<\/h1>\s*<p class="mt-4[^"]*">([\s\S]*?)<\/p>/);
  assert.ok(subtitle, "hero subtitle paragraph");
  const text = subtitle[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  assert.equal(text, "Research NBA player props the smarter way. Our Crown Rating turns form and matchups into one clear score.");
  assert.match(subtitle[1], /<strong class="text-white">NBA player props<\/strong>/);
  assert.match(subtitle[1], /<strong class="text-emerald-300">Crown Rating<\/strong>/);
});

test("landing 10-level Ladder Challenge preview uses a 100-coin start, $1.35 min odds, 10,000+ Level 10 target, with the NFT presentation paused", () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const preview = html.match(/<section id="ladder-preview"[\s\S]*?<\/section>/);
  assert.ok(preview, "ladder preview section");
  const section = preview[0];

  assert.match(section, /10-Level Ladder Challenge Preview/);
  assert.match(section, /100 Coins/);
  assert.match(section, /Compound past 10,000\+ Coins by Level 10/);
  assert.match(section, /Minimum \$1\.35 odds every level/);
  assert.match(section, /1-leg single or 2-leg combined altered-lines parlay max/);
  assert.doesNotMatch(section, /NFT Card unlocked at every level|id="preview-reward"/);
  assert.match(section, /Join Climb/);
  assert.match(section, /id="tier-strip"/);
  assert.match(section, /grid grid-cols-1 sm:grid-cols-2 gap-2.5/);
  assert.match(section, /Court Kingz recommends following each step\./);
  assert.match(section, /Set up your AI once and skip daily research\. Your AI screens the slate, prepares your picks, and sends instant alerts — just review and tap accept\. Full research tools stay available on-site anytime you want to dig deeper\./);
  assert.doesNotMatch(section, /King Cods/);
  assert.doesNotMatch(section, /Court Kingz recommends that you follow each step/);
  assert.doesNotMatch(section, /skip the daily grind of checking lines and researching props/);
  assert.doesNotMatch(section, /50 Coins/);
  assert.doesNotMatch(html, /50 \/ 100 coins/);
  assert.doesNotMatch(html, /x1\.1/);
  assert.doesNotMatch(html, /x5\.0/);
  assert.doesNotMatch(html, /Bonus Pts/);
  assert.doesNotMatch(html, /Example coins/);
  assert.doesNotMatch(html, /Golden basketball aura, vertical light beam/);

  assert.match(html, /const START_COINS = 100;/);
  assert.match(html, /const MIN_ODDS = 1\.35;/);
  assert.match(html, /\{ level: 1, odds: 1\.50/);
  assert.match(html, /\{ level: 10, odds: 1\.75/);
  assert.match(html, /reward: 'NFT Card'/);
  assert.match(html, /Min \/ Target Odds/);
  assert.match(html, /Rollover Pot/);
  assert.doesNotMatch(html, /Reward Unlocked/);

  const odds = [...html.matchAll(/\{ level: (\d+), odds: ([0-9.]+)/g)].map((m) => ({
    level: Number(m[1]),
    odds: Number(m[2]),
  }));
  assert.equal(odds.length, 10);
  assert.deepEqual(odds.map((row) => row.level), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  for (const row of odds) {
    assert.ok(row.odds >= 1.35, `Level ${row.level} odds ${row.odds} must be at least $1.35`);
  }
  assert.ok(odds.some((row) => row.odds === 1.5), "early levels target $1.50");
  assert.ok(odds.some((row) => row.odds > 1.5), "key climb levels use higher target odds");

  const r2 = (n) => Math.round(n * 100) / 100;
  const level10Pot = odds.reduce((coins, row) => r2(coins * row.odds), 100);
  assert.ok(level10Pot >= 10000, `Level 10 rollover ${level10Pot} must reach 10,000+ coins from a 100-coin start`);
});

test("landing refresh keeps published Tiffany legs and adds pitch, staking, membership, reviews, and compact Top 5 boards", () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const js = readFileSync(join(ROOT, "site/landing.js"), "utf8");
  const preview = readFileSync(join(ROOT, "site/gemini/ck-leaderboard-preview.js"), "utf8");

  assert.match(html, /Let AI take care of it\./);
  assert.match(html, /Don't let Vegas win\./);
  assert.match(html, /AI Control Mode/);
  assert.match(html, /Let AI Take Care of It/);
  assert.match(html, /Professional Mode/);
  assert.match(html, /Your Own Control/);
  assert.match(html, /filter out trap\/low-minute players/);
  assert.match(html, /build your own singles/);
  const accounts = readFileSync(join(ROOT, "site/foundations/accounts.js"), "utf8");
  assert.match(accounts, /AI Control/);
  assert.match(accounts, /Professional Mode \(Your Own Control\)/);
  assert.match(accounts, /data-paid-membership/);
  assert.match(accounts, /\/membership\/checkout\/monthly/);
  assert.match(accounts, /\/membership\/checkout\/season/);
  assert.match(accounts, /Sign in with Whop/);
  assert.doesNotMatch(accounts, /ck-acc-plans/);
  assert.equal((html.match(/data-membership-plan="/g) || []).length, 3);
  assert.match(html, /Step away from pop-up sportsbook ads and promos/);
  assert.match(html, /Light \(Conservative\)/);
  assert.match(html, /2%–4% bankroll formula/);
  assert.match(html, /Medium \(Balanced\)/);
  assert.match(html, /Aggressive \(High Risk\)/);
  assert.match(html, /High Risk Warning/);
  assert.match(html, /href="\/signup"/);
  assert.match(html, /US\$9\.99 \/ month/);
  assert.match(html, /Renews monthly until cancelled/);
  assert.match(html, /Limited-time offer — first 100 clients only/);
  assert.match(html, /href="\/membership\/checkout\/trial-24h"/);
  assert.match(html, /href="\/membership\/checkout\/monthly"/);
  assert.match(html, /US\$149\/year/);
  assert.match(html, /7 days worth of AI Watching bets/);
  assert.match(html, /href="\/membership\/checkout\/season"/);
  assert.match(html, /1 day of AI's prop alert/);
  assert.match(html, /2-Leg Alt <span class="ck-acc-picks-word"><small class="ck-acc-hit-rate">90% hit rate<\/small>Picks<\/span> by Tiffany AI/);
  assert.match(html, /90% hit rate/);
  assert.doesNotMatch(html, /Unlock NBA player NFT cards/);
  assert.match(html, /Let AI Prep Your Bets While You Sleep/);
  assert.match(html, /id="account"/);
  assert.match(html, /Choose Your Control Mode/);
  assert.doesNotMatch(html, /Member notes/);
  assert.doesNotMatch(html, /Short reviews/);
  assert.doesNotMatch(html, /Preview Layout — Example Member Feedback Templates/);
  assert.doesNotMatch(html, /Member Feedback Template/);
  assert.doesNotMatch(html, /Illustrative member feedback/);
  assert.match(html, /@courtvision_au/);
  assert.match(html, /@hoopsedge_melb/);
  assert.match(html, /@ladderking_23/);
  assert.match(html, /review-stars/);
  assert.match(html, /aria-label="5 out of 5 stars"/);
  assert.match(html, /aria-label="4 out of 5 stars"/);
  assert.match(html, /aria-label="3 out of 5 stars"/);
  assert.match(html, /aria-label="2 out of 5 stars"/);
  assert.doesNotMatch(html, /aria-label="1 out of 5 stars"/);
  assert.match(html, /under a minute/);
  assert.match(html, /connected AI flow keeps me disciplined/);
  assert.equal((html.match(/class="review-card"/g) || []).length, 19);
  assert.match(html, /scroll-snap-type: x mandatory/);
  assert.match(html, /touch-action: pan-x/);
  assert.match(html, /-webkit-overflow-scrolling: touch/);
  assert.match(html, /Members are ranked by strike rate/);
  assert.match(html, /18\+ Gamble Responsibly/);
  assert.match(html, /View Full Leaderboard →/);
  assert.match(html, /Top 5 Leaderboards/);
  assert.match(html, /Professional Bettors/);
  assert.match(html, /Demo \/ Preview Leaderboard Entries/);
  assert.match(html, /id="tiffany-completed-legs"/);
  assert.match(html, /Neemias Queta · 3\+ · 2PM/);
  assert.match(html, /Jayson Tatum · 4\+ · 2PM/);
  assert.match(html, /Nikola Jokić · 18\+ · Points/);
  assert.match(html, /Domantas Sabonis · 16\+ · AR/);
  assert.match(html, /Victor Wembanyama · 40\+ · PRA/);
  assert.match(html, /Stephon Castle · 4\+ · Assists/);
  assert.match(html, /Walker Kessler · Yes · Double-double/);
  assert.match(html, /Victor Wembanyama · 8\+ · Made two-pointers/);
  assert.doesNotMatch(html, /AI Watching levels/);
  assert.match(html, /AI Watching bets/);
  assert.match(js, /limit: 5/);
  assert.match(preview, /LegendLane_10/);
  assert.match(preview, /completions: 5/);
  assert.match(preview, /lb-complete-mult/);
  assert.match(preview, /rocketCombinedScore/);
  assert.match(preview, /RookieRio/);
  assert.match(preview, /VegaClosing/);
  assert.match(preview, /StarterSlip/);
  assert.equal((preview.match(/demo: true/g) || []).length, 64);
});

test("full leaderboard page shows ranks 1 to 50 from real members only, never demo rows", async () => {
  const html = readFileSync(join(ROOT, "site/leaderboard.html"), "utf8");
  const preview = readFileSync(join(ROOT, "site/gemini/ck-leaderboard-preview.js"), "utf8");
  assert.match(html, /data-full-leaderboard/);
  assert.match(html, /Ladder Challenge/);
  assert.doesNotMatch(html, /Rocket Ladder/);
  assert.match(readFileSync(join(ROOT, "site/gemini/leaderboard.js"), "utf8"), /limit: 50,\s*liveOnly: true/);
  assert.match(preview, /opts\.liveOnly \? \[\] : ROCKET_DEMO/);
  assert.match(preview, /opts\.liveOnly \? \[\] : PRO_DEMO/);
  assert.match(preview, /Array\.from\(\{ length: 50 \}/);
  assert.match(html, /Professional Bettors/);
  assert.match(html, /id="full-rocket-lb"/);
  assert.match(html, /id="full-pro-lb"/);
  assert.match(html, /Ranked by strike rate: 10-level ladders completed/);
  assert.match(html, /lb-complete-mult/);
  assert.equal((preview.match(/name: "/g) || []).length >= 64, true);
  assert.match(preview, /Level \$\{row.level\} — \$\{tier\}\$\{completionBadge\(row\)\}/);

  const s = await startServer();
  try {
    const res = await fetch(s.origin + "/leaderboard", { headers: { cookie: await ckTestCookie(s.origin) } });
    assert.equal(res.status, 200);
    const body = await res.text();
    assert.match(body, /ck-leaderboard-preview\.js/);
    assert.match(body, /Demo \/ Preview Leaderboard Entries/);
    assert.match(body, /header\.ck-page-nav \{[\s\S]*position: sticky !important;/);
  } finally {
    await s.stop();
  }
});

test("landing AI bet-prep section explains Grok, ChatGPT, Dot, and Claude, with a 1-step setup and copy prompt", () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const js = readFileSync(join(ROOT, "site/landing.js"), "utf8");
  const section = html.match(/<section id="ai-bet-prep"[\s\S]*?<\/section>/);
  assert.ok(section, "ai bet-prep section");
  const block = section[0];
  const promptBox = (html.match(/data-testid="account-ai-prompt"[\s\S]*?<\/textarea>/) || [])[0] || "";

  const homeIdx = html.indexOf('<section id="home"');
  const prepIdx = html.indexOf('<section id="ai-bet-prep"');
  const ladderIdx = html.indexOf('<section id="ladder-preview"');
  assert.ok(homeIdx >= 0 && prepIdx > homeIdx && ladderIdx > prepIdx, "ai bet-prep sits between hero and ladder");
  assert.match(block, /Let <span class="text-emerald-gradient">Grok, ChatGPT, Dot, or Claude<\/span> get your bets ready/);
  assert.match(block, /Grok, ChatGPT, Dot, and Claude can get your bets ready for you/);
  assert.match(block, /They copy COURT KINGZ AI bets if you toggle auto-copy on, or you can supply your own bets/);
  assert.match(block, /You stay in control and confirm every bet yourself/);
  assert.match(block, /We recommend using ChatGPT Dot — a free AI agent run by ChatGPT that can log into your browser, pull live odds, and build your bet slips ready for you to place manually \(it never places bets itself\)\. All you pay is your US\$9\.99\/month COURT KINGZ membership — Dot is completely free\./);
  assert.match(promptBox, /Paste into Grok, ChatGPT, Dot, or Claude/);
  assert.match(block, /data-ai-prep-one-step/);
  assert.doesNotMatch(block, /data-ai-prep-steps/);
  assert.doesNotMatch(block, /<li class="ai-prep-step/);
  assert.match(block, /1-Step Setup/);
  assert.match(block, /Copy &amp; paste the prompt below into <strong>ChatGPT Dot<\/strong> \(free — all you pay is your US\$9\.99\/mo COURT KINGZ membership\) and turn notifications on\./);
  assert.match(block, /Dot asks which sportsbook you use, sends your login link and keeps you signed in \(alerting you with the browser login link in chat if you ever log out\), and whenever COURT KINGZ AI posts its bets, Dot loads them into your bet slip and pings you so you just open your sportsbook and tap Accept \(Dot never places bets itself\)\./);
  assert.doesNotMatch(block, /Step 2/);
  assert.doesNotMatch(block, /Step 3/);
  assert.doesNotMatch(block, /Log in to your Sportsbet account\./);
  assert.match(block, /href="\/membership\/checkout\/monthly"/);
  assert.match(block, /href="\/signup"/);
  assert.doesNotMatch(block, /plan_HZ4SCbTGa16Ci/);
  // The prompt box now sits under Sign in with Whop (owner request, 21 Dec 2026).
  assert.ok(html.indexOf('data-testid="account-ai-prompt"') > html.indexOf('data-testid="account-whop"'), "prompt sits under Sign in with Whop");
  assert.doesNotMatch(block, /id="ai-bet-prompt"/);
  assert.match(promptBox, /data-copy-prompt/);
  assert.match(promptBox, /Copy Prompt/);
  assert.match(promptBox, /id="ai-bet-prompt"/);
  const prompt = (promptBox.match(/<textarea id="ai-bet-prompt"[\s\S]*?>([\s\S]*?)<\/textarea>/) || [])[1] || "";
  assert.ok(prompt, "copyable AI bot prompt");
  assert.doesNotMatch(prompt, /Sportsbet/);
  assert.match(prompt, /any sportsbook worldwide/);
  assert.match(prompt, /We recommend using Dot — a free AI agent run by ChatGPT that can log into your browser, check live odds, and get your bet slips ready for you to confirm and place manually \(it can't place bets itself, and it's free to use\)\./);
  assert.match(prompt, /Ask me to turn notifications on\./);
  assert.match(prompt, /What sportsbook \/ betting company do you use\?/);
  assert.match(prompt, /give me the login link for that sportsbook and ask me to log in/);
  assert.match(prompt, /https:\/\/court-kingz\.com\/sign-in/);
  assert.match(prompt, /My chosen sportsbook login/);
  assert.match(prompt, /keep me permanently logged in/);
  assert.match(prompt, /Never close my sportsbook tab or browser session/);
  assert.match(prompt, /Never log me out unless I explicitly click Log Out/);
  assert.match(prompt, /immediately notify me that I have been logged out and need to log back in/);
  assert.match(prompt, /Send me the browser \/ login link right in this chat/);
  assert.match(prompt, /If COURT KINGZ auto-copy is on, check my COURT KINGZ AI picks/);
  assert.match(prompt, /If auto-copy is off, use only the picks I give you/);
  assert.match(prompt, /Watch for when the COURT KINGZ AI agent posts its bets/);
  assert.match(prompt, /build those bets into my bet slip with stakes calculated and ready\. Never click Place Bet/);
  assert.match(prompt, /Send me an alert notification right away so I only have to review and accept\/place the bet/);
  assert.match(prompt, /Light \(Conservative\) 2%–4% bankroll formula/);
  assert.match(prompt, /1-leg single or 2-leg combined altered-lines parlay max, minimum combined odds of \$1\.35/);
  assert.match(prompt, /Stop before placing the bet\. Show me the full slip so I can review and confirm it myself/);
  assert.match(prompt, /Never place, submit, or confirm a bet for me/);
  assert.match(js, /data-copy-prompt/);
  assert.match(js, /Copied!/);
  assert.match(js, /navigator\.clipboard/);

  assert.match(html, /RULE THE COURT/);
  assert.match(html, /10-Level Ladder Challenge Preview/);
  assert.match(html, /The Complete <span class="text-emerald-gradient">Court Kingz<\/span> Ecosystem/);
  assert.match(html, /Top 5 Leaderboards/);
  assert.match(html, /Start Your <span class="text-gold-gradient">NBA Ladder Challenge<\/span>/);
  assert.match(html, /Start with/);
  assert.match(html, /100 coins/);
  assert.match(html, /Level 10 Target/);
  assert.match(html, /10,000 Coins/);
  assert.match(html, /Use Bot/);
  assert.match(html, /Climb to 10,000 Coins/);
  assert.doesNotMatch(html, />Progression</);
  assert.doesNotMatch(html, /Turn 10,000 coins into real money/);
});

test("guest footer exposes its unchanged legal notes via compact fragment links, not three accordion boxes", () => {
  const html = readFileSync(join(ROOT, "site/home.html"), "utf8");
  const css = readFileSync(join(ROOT, "site/home.css"), "utf8");
  for (const id of ["terms", "privacy", "support"]) {
    assert.ok(html.includes('href="#'+id+'"'));
    assert.ok(html.includes('<section id="'+id+'" class="ck-legal-item"'));
  }
  assert.match(html, /COURT KINGZ provides NBA statistical research/);
  assert.match(html, /Membership checkout and sign-in are processed securely through Whop/);
  assert.match(html, /Manage billing or cancellation anytime/);
  assert.equal((html.match(/class="ck-legal-close"/g) || []).length, 3);
  assert.doesNotMatch(html, /<details id="(?:terms|privacy|support)"/);
  assert.match(css, /\.ck-legal-item \{\s*display: none/);
  assert.match(css, /\.ck-legal-item:target \{\s*display: block/);
});
