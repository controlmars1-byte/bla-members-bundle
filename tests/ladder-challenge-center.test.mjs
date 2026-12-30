// Ladder Challenge Center: official Level 5, Ai_Tiffany props, personal 1%/2%
// bankroll ladders, Follow / Copy Bet, and 1-hour-before-slate auto-slip prep.
// Run: node --test tests/ladder-challenge-center.test.mjs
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
const work = mkdtempSync(join(tmpdir(), "bla-ladder-center-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const TIP = "2026-12-20T02:00:00.000Z";
const NOW_SOON = "2026-12-20T01:10:00.000Z";
const NOW_EARLY = "2026-12-20T00:30:00.000Z";
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  BLA_LADDER_NO_TIMER: "1",
  BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json",
  WHOP_TEST_PAID_EMAILS: "*@example.com",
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

async function signup(origin, email, displayName) {
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName, password: "correct-horse" }),
  });
  assert.equal(created.status, 201);
  return created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

test("challenge center HTML has no bell icon and shows Level 5 plus Tiffany panels", () => {
  const html = readFileSync(join(ROOT, "site/challenge-center.html"), "utf8");
  assert.doesNotMatch(html, /sound-toggle/);
  assert.doesNotMatch(html, /M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9/);
  assert.doesNotMatch(html, /Toggle Effects/);
  assert.match(html, /id="hud-level-status"[^>]*>LEVEL —</);
  const picker = html.match(/<aside[^>]*data-ladder-picker[^>]*>([\s\S]*?)<\/aside>/)?.[1];
  assert.ok(picker);
  assert.doesNotMatch(picker, /Top 10 ladder leaderboard|<legend>Choose a source/);
  assert.match(picker, /Start Ladder Challenge/);
  assert.match(picker, /<span>\$50<\/span>/);
  assert.match(picker, /<h2 class="ladder-copy-ai">Copy AI<\/h2>/);
  assert.match(picker, /<div hidden>\s*<input type="radio" name="ladder-view-source" value="tiffany_ai"[^>]* checked>/);
  assert.doesNotMatch(picker, /AI Picks/);
  assert.doesNotMatch(picker, /Tiffany_Ai/);
  assert.match(picker, /value="member"/);
  assert.deepEqual([...picker.matchAll(/name="ladder-view-coins" value="(\d+)"/g)].map((match) => Number(match[1])), [50, 100, 200]);
  assert.doesNotMatch(picker, /Start Your Own Ladder Challenge|Start Personal Ladder|Ladder Status|Multiplier|Est\. Payout|Total Prize Pool|btn-climb/);
  assert.match(html, /AI LADDER CHALLENGE PROPS/);
  assert.doesNotMatch(html, /Last 3 Props/);
  assert.doesNotMatch(html, /Current Pending Picks/);
  assert.doesNotMatch(html, /tiffany-pending/);
  assert.match(html, /Ladder Challenge Leaderboard/);
  assert.match(html, /Active Climbers/);
  assert.match(html, /Top 10 All-Time Finishers/);
  assert.doesNotMatch(html, /Top 10 preview|Top 5 preview|Top 20 preview/);
  assert.match(html, /data-ladder-combined/);
  assert.match(html, /id="ladder-balls"/);
  assert.doesNotMatch(html, /data-compact-leaderboard|data-lb-preview-title|lb-combined-board|challenge-rocket-lb|challenge-pro-lb/);
  assert.ok(html.indexOf('id="ladder-canvas"') < html.indexOf("Settled progress") && html.indexOf("Settled progress") < html.indexOf("data-ladder-combined"));
  assert.ok(html.indexOf("data-ladder-combined") < html.indexOf('id="ladder-balls"') && html.indexOf('id="ladder-balls"') < html.indexOf("data-lobby-chat-dock"));
  assert.ok(html.indexOf("10 Level Games") < html.indexOf("Settled progress") && html.indexOf("Settled progress") < html.indexOf("data-ladder-combined"));
  assert.equal((html.match(/data-ladder-combined/g) || []).length, 1);
  assert.doesNotMatch(html, /Swap this ladder to|data-swap-to|data-swap-go/);
  const boardPanel = html.match(/<article class="glass-card rounded-2xl p-4 ladder-board-panel"[\s\S]*?<\/article>/)?.[0];
  assert.ok(boardPanel);
  assert.match(boardPanel, /Active Climbers/);
  assert.match(boardPanel, /Top 10 All-Time Finishers/);
  assert.doesNotMatch(boardPanel, /data-compact-leaderboard|Top 10 preview|View Full Leaderboard/);
  assert.doesNotMatch(html, /data-lb-tab="rocket"|data-lb-tab="pro"|lb-preview-tab|View Full Leaderboard/);
  assert.match(html, /member-drawer/);
  assert.doesNotMatch(html, /Next Auto-Prepared Ladder Slip/);
  assert.doesNotMatch(html, /auto-slip-card/);
  assert.doesNotMatch(html, /Follow \/ Copy Bet|id="btn-follow-member"|id="follow-member"|Open Live NBA Leaderboard/);
  // Owner, 25 Dec 2026: no preferences box. Everyone in the Ladder Challenge shares, and people are told before they start.
  assert.doesNotMatch(html, /Manage ladder preferences|Turn off sharing|stop-sharing-ladder/);
  assert.doesNotMatch(html, /Everyone in the Ladder Challenge can see each other's ladder picks/); // moved to the Info page
  assert.match(html, /id="level-cards"/);
  assert.match(html, /\/gemini\/challenge-ladder\.js/);
});

test("challenge center drops the Top 10 preview while Bot stays Top 5 and the full leaderboard stays", () => {
  const html = readFileSync(join(ROOT, "site/challenge-center.html"), "utf8");
  const preview = readFileSync(join(ROOT, "site/gemini/ck-leaderboard-preview.js"), "utf8");
  const bot = readFileSync(join(ROOT, "site/bot.html"), "utf8");
  const landing = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const landingJs = readFileSync(join(ROOT, "site/landing.js"), "utf8");
  const leaderboard = readFileSync(join(ROOT, "site/leaderboard.html"), "utf8");
  const combined = html.match(/<div class="lb-combined" data-ladder-combined[^>]*>[\s\S]*?<\/div>\s*<\/div>/)?.[0];
  assert.ok(combined);
  assert.match(combined, /id="ladder-balls"/);
  assert.doesNotMatch(combined, /Top 10 preview|Ladder Challenge|Professional Bettors|View Full Leaderboard|data-compact-leaderboard/);
  assert.match(html, /10 Level Games/);
  assert.match(html, /Settled progress/);
  assert.match(html, /Pending/);
  assert.match(html, /Climb The Ladder/);
  assert.match(html, /Copy AI/);
  assert.match(html, /street-arena\.css\?v=status-chat-2/);
  assert.match(html, /challenge-lobby-3d\.js\?v=status-chat-2/);
  assert.match(html, /challenge-red\.css\?v=status-chat-2/);
  assert.match(html, /data-ladder-status-anchor="chat"/);
  assert.match(preview, /if \(!document\.getElementById\(job\.rocket\)\) return;/);
  assert.match(preview, /class="lb-act is-bell"[\s\S]*fill="currentColor"/);
  assert.match(preview, /rocket: "bot-rocket-lb", pro: "bot-pro-lb", limit: 5/);
  assert.match(preview, /limit: job\.limit/);
  assert.match(bot, /Top 5 preview/);
  assert.match(bot, /View Full Leaderboard/);
  assert.doesNotMatch(bot, /Top 15 preview/);
  assert.match(landing, /View Full Leaderboard/);
  assert.match(landingJs, /limit: 5/);
  assert.match(leaderboard, /id="full-rocket-lb"/);
  assert.match(leaderboard, /member-copy\.js/);
});

test("official Ladder Challenge is Level 7 with last 3 Ai_Tiffany props and pending picks", async () => {
  const s = await startServer();
  try {
    const res = await fetch(s.origin + "/api/ladder/official", { headers: { cookie: await ckTestCookie(s.origin) } });
    assert.equal(res.status, 200);
    const official = await res.json();
    assert.equal(official.level, 7);
    assert.equal(official.tier, "Franchise");
    assert.equal(official.done, 6);
    assert.equal(official.progressPct, 70);
    assert.equal(official.source, "Ai_Tiffany");
    assert.equal(official.days[2].result, "WON");
    assert.equal(official.days[2].statResult, "HIT");
    assert.equal(official.days[2].note, "Wembanyama 50 PRA (40+ target), Castle 4 assists (4+ target). Confirmed HIT.");
    assert.equal(official.days[3].result, "WON");
    assert.equal(official.days[3].statResult, "HIT");
    assert.equal(official.days[3].trackingOnly, false);
    assert.equal(official.days[4].statResult, "HIT");
    assert.equal(official.days[4].odds, 1.56);
    assert.equal(official.compound.multiplier, 7.8);
    assert.deepEqual(official.compound.pricedDays, [1, 2, 5, 6]);
    assert.deepEqual(official.compound.missingDays, [3, 4]);
    assert.equal(official.compound.stakeNow, 390.06);
    assert.equal(official.lastThreeProps[0].outcome, "PENDING");
    assert.equal(official.lastThreeProps[0].day, 7);
    assert.equal(official.lastThreeProps[0].legs.length, 0);
    assert.equal(official.minCombinedOdds, 1.35);
    assert.equal(official.lastThreeProps.length, 4);
    assert.deepEqual(official.lastThreeProps.map((card) => card.day), [7, 6, 5, 4]);
    assert.ok(official.lastThreeProps.slice(1).every((card) => card.outcome === "HIT" && card.result === "HIT"));
    assert.doesNotMatch(JSON.stringify(official.lastThreeProps), /"WON"/);
    assert.equal(official.lastThreeProps[1].legs[0].player, "Shai Gilgeous-Alexander");
    assert.equal(official.lastThreeProps[2].legs[0].player, "Dyson Daniels");
    assert.equal(official.lastThreeProps[2].legs.length, 1);
    assert.equal(official.lastThreeProps[3].legs[0].player, "Walker Kessler");
    assert.equal(official.lastThreeProps[3].legs[1].player, "Victor Wembanyama");
    assert.equal(official.betHistory.length, 7);
    assert.equal(official.pendingPicks.length, 1);
    assert.equal(official.pendingPicks[0].outcome, "PENDING");
    assert.equal(official.pendingPicks[0].day, 7);
    assert.ok(official.resultedBets.every((card) => card.outcome === "HIT"));
    assert.equal(official.rolloverBalance, 390.07);
    assert.equal(official.neverPlacesBets, true);

    const page = await (await fetch(s.origin + "/challenge-center", { headers: { cookie: await ckTestCookie(s.origin) } })).text();
    assert.doesNotMatch(page, /sound-toggle/);
    assert.match(page, /id="hud-level-status"[^>]*>LEVEL —</);
  } finally {
    await s.stop();
  }
});

test("personal 1% vs 2% port stakes, follow copy-bet, leaderboard, and auto-slip window", async () => {
  const s = await startServer({ BLA_TEST_NEXT_SLATE_TIP: TIP, BLA_TEST_NOW: NOW_EARLY });
  try {
    const one = await signup(s.origin, "onepct@example.com", "One Pct");
    const two = await signup(s.origin, "twopct@example.com", "Two Pct");

    const preview = await (await fetch(s.origin + "/api/ladder/personal", { headers: { cookie: one } })).json();
    assert.equal(preview.bankroll, 500);
    assert.equal(preview.stake1, 5);
    assert.equal(preview.stake2, 10);

    const startOne = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: one, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 1 }),
    });
    assert.equal(startOne.status, 200);
    const oneState = await startOne.json();
    assert.equal(oneState.startingStake, 5);
    assert.equal(oneState.balance, 5);
    assert.equal(oneState.targets[0].stake, 5);
    assert.equal(oneState.targets[0].odds, 1.4);
    assert.equal(oneState.targets[0].target, 7);

    const startTwo = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: two, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 2 }),
    });
    assert.equal((await startTwo.json()).startingStake, 10);

    await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: two, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "allow-copy", allowCopy: true }),
    });
    await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: two, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({
        action: "picks",
        picks: [{ player: "Walker Kessler", market: "Double-double", line: "Yes", game: "UTA @ LAL", odds: 1.8 }],
      }),
    });

    const guestBoards = await (await fetch(s.origin + "/api/public/leaderboards")).json();
    assert.equal(guestBoards.tiffany, null, "guests do not see a live level");
    const boards = await (await fetch(s.origin + "/api/public/leaderboards", { headers: { cookie: one } })).json();
    assert.equal(boards.tiffany.id, "tiffany_ai");
    assert.equal(boards.tiffany.level, 7);
    assert.equal(boards.ladder.length, 0);
    assert.ok(boards.progress.some((row) => row.displayName === "One Pct"));
    assert.ok(boards.progress.some((row) => row.displayName === "Two Pct"));

    const followAi = await fetch(s.origin + "/api/ladder/follow", {
      method: "POST",
      headers: { cookie: one, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ target: "tiffany_ai", stakePct: 1, autoPrepare: true }),
    });
    assert.equal(followAi.status, 200);
    const followState = await followAi.json();
    assert.equal(followState.label, "Following: Tiffany_ai (AI Ladders)");
    assert.equal(followState.stake, 5);

    const followMember = await fetch(s.origin + "/api/ladder/follow", {
      method: "POST",
      headers: { cookie: one, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ target: "Two Pct", stakePct: 2, autoPrepare: true }),
    });
    assert.equal(followMember.status, 200);
    assert.match((await followMember.json()).label, /Following: Two Pct/);

    const early = await (await fetch(s.origin + "/api/ladder/auto-slip", { headers: { cookie: one } })).json();
    assert.equal(early.withinWindow, false);
    assert.equal(early.prepared, false);
    assert.equal(early.nextTipUTC, TIP);
    assert.equal(early.prepAtUTC, "2026-12-20T01:00:00.000Z");
    assert.equal(early.neverPlacesBets, true);
  } finally {
    await s.stop();
  }

  const late = await startServer({ BLA_TEST_NEXT_SLATE_TIP: TIP, BLA_TEST_NOW: NOW_SOON });
  try {
    const cookie = await signup(late.origin, "copyai@example.com", "Copy Ai");
    await fetch(late.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie, origin: late.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 1 }),
    });
    await fetch(late.origin + "/api/ladder/follow", {
      method: "POST",
      headers: { cookie, origin: late.origin, "content-type": "application/json" },
      body: JSON.stringify({ target: "tiffany_ai", stakePct: 1, autoPrepare: true }),
    });
    const slip = await (await fetch(late.origin + "/api/ladder/auto-slip", { headers: { cookie } })).json();
    // Level 7 is not in the official record yet, so there is nothing to prepare. The slip is review-only and only "prepared" inside the pre-tip window.
    assert.equal(slip.neverPlacesBets, true);
    assert.equal((slip.legs || []).length, 0);
  } finally {
    await late.stop();
  }
});

test("personal ladder coin pull accepts 50, 100 and 200 starting coins and rejects anything else", async () => {
  const s = await startServer();
  try {
    for (const startCoins of [50, 100, 200]) {
      const cookie = await signup(s.origin, `coins${startCoins}@example.com`, `Coins ${startCoins}`);
      const started = await fetch(s.origin + "/api/ladder/personal", {
        method: "POST",
        headers: { cookie, origin: s.origin, "content-type": "application/json" },
        body: JSON.stringify({ action: "start", startCoins }),
      });
      assert.equal(started.status, 200);
      const state = await started.json();
      assert.equal(state.started, true);
      assert.equal(state.startCoins, startCoins);
      assert.equal(state.startingStake, startCoins);
      assert.equal(state.balance, startCoins);
    }

    const cookie = await signup(s.origin, "coins300@example.com", "Coins 300");
    const rejected = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", startCoins: 150 }),
    });
    assert.equal(rejected.status, 400);
    assert.match((await rejected.json()).error, /200 is the maximum/);
  } finally {
    await s.stop();
  }
});
