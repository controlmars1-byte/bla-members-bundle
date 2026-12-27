// Bot tab: tabbed /bot page, Resulted Bets + AI level, follow cards,
// 1-leg / 2-leg parlay rules, 1/2/4/5% stake caps, mid-ladder Follow Bet.
// Run: node --test tests/bot-tab.test.mjs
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
const work = mkdtempSync(join(tmpdir(), "bla-bot-tab-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  BLA_LADDER_NO_TIMER: "1",
  BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json",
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
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, stop };
}

async function signup(origin, email, displayName, maxStakePct = 2) {
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName, password: "correct-horse", maxStakePct }),
  });
  assert.equal(created.status, 201, JSON.stringify(await created.clone().json().catch(() => ({}))));
  return { cookie: created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "), json: await created.json() };
}

test("bot page, nav, and tabbed layout are published", async () => {
  const html = readFileSync(join(ROOT, "site/bot.html"), "utf8");
  const js = readFileSync(join(ROOT, "site/gemini/bot.js"), "utf8");
  const nav = readFileSync(join(ROOT, "site/gemini/ck-nav.js"), "utf8");
  const shell = readFileSync(join(ROOT, "site/public-shell.js"), "utf8");
  assert.match(html, /id="panel-tiffany"/);
  assert.match(html, /id="panel-member"/);
  assert.doesNotMatch(html, /data-bot-tab="your-bot"/);
  assert.doesNotMatch(html, /data-bot-tab="leaderboard"/);
  assert.match(html, /data-box="ai-tiffany"/);
  assert.doesNotMatch(html, /data-box="your-bot"/);
  assert.doesNotMatch(html, /data-bot-panel="your-bot"/);
  assert.doesNotMatch(html, /data-bot-panel="leaderboard"/);
  assert.match(html, /AI Tiffany/);
  assert.match(html, /\/gemini\/bot-panels\.js/);
  assert.doesNotMatch(html, /Your Bot/);
  assert.match(html, /href="\/leaderboard"/);
  assert.match(html, /Follow Bet/);
  assert.doesNotMatch(html, /Opt in to Follow AI Tiffany/);
  assert.doesNotMatch(html, /Copy a Top Leaderboard Member/);
  assert.doesNotMatch(html, /Run Your Own Personal Ladder/);
  assert.doesNotMatch(html, /Build a Two-Leg Altered-Lines Parlay/);
  assert.match(html, /It never places a pick or uses your Coins/);
  assert.match(html, /Full Resulted Bets History/);
  assert.doesNotMatch(html, /your-bot-ladder-board/);
  assert.match(html, /Ladder Challenge Leaderboard/);
  assert.match(html, /Active Climbers/);
  assert.match(html, /Top 10 All-Time Finishers/);
  assert.match(html, /data-rocket-ladder-board/);
  assert.doesNotMatch(html, /Current pending/);
  assert.match(html, /member-name-btn|data-member-id/);
  assert.match(js, /data-follow-coins/);
  assert.match(js, /coins: 100/);
  assert.match(js, /refreshRocketBoard/);
  assert.match(js, /CKLiveRefresh/);
  assert.doesNotMatch(html, /id="step-pills"/);
  assert.doesNotMatch(html, /sound-toggle/);
  assert.match(js, /\/api\/public\/follow-card/);
  assert.match(js, /\/api\/ladder\/follow/);
  assert.match(js, /joined at Level|prizeNotice|prizeEligible/i);
  assert.match(nav, /href: "\/bot", label: "Bot"/);
  assert.match(shell, /href="\/bot"/);
  assert.match(readFileSync(join(ROOT, "site/challenge-center.html"), "utf8"), /href="\/bot"/);
  assert.match(readFileSync(join(ROOT, "site/challenge-center.html"), "utf8"), /Follow Bet/);
  assert.match(readFileSync(join(ROOT, "site/challenge-center.html"), "utf8"), /follow-pot-panel/);

  const s = await startServer();
  try {
    const page = await fetch(s.origin + "/bot", { headers: { cookie: await ckTestCookie(s.origin) } });
    assert.equal(page.status, 200);
    const body = await page.text();
    assert.match(body, /id="panel-tiffany"/);
    assert.match(body, /id="panel-member"/);
    assert.doesNotMatch(body, /data-bot-tab="your-bot"/);
    assert.doesNotMatch(body, /data-bot-tab="leaderboard"/);
    assert.match(body, /data-box="ai-tiffany"/);
    assert.doesNotMatch(body, /data-box="your-bot"/);
    assert.match(body, /href="\/leaderboard"/);
    assert.doesNotMatch(body, /Current AI Level|id="tiffany-level"/);
    assert.doesNotMatch(body, /Last 3 Ladder Props/);
    assert.doesNotMatch(body, /Two-Leg Parlay Unit Bet/);
    assert.match(body, /Ladder Challenge Leaderboard/);
    assert.match(body, /Active Climbers/);
    assert.match(body, /Top 10 All-Time Finishers/);
    assert.doesNotMatch(body, /Pending Picks/);
    assert.doesNotMatch(body, /tiffany-pending/);
    assert.doesNotMatch(body, /Current pending picks/);
    assert.doesNotMatch(readFileSync(join(ROOT, "site/gemini/bot.js"), "utf8"), /tiffany-pending|pendingPicks/);
    const api = await (await fetch(s.origin + "/api/bot-hub", { headers: { cookie: await ckTestCookie(s.origin) } })).json();
    assert.equal(api.tiffany.level, 7);
    assert.equal(api.tiffany.tier, "Franchise");
    assert.equal(api.tiffany.lastThreeProps[0].outcome, "PENDING");
    assert.equal(api.tiffany.lastThreeProps[0].pendingSlot, true);
    assert.equal(api.tiffany.lastThreeProps[0].day, 7);
    assert.equal(api.tiffany.lastThreeProps.length, 4);
    assert.deepEqual(api.tiffany.lastThreeProps.map((row) => row.day), [7, 6, 5, 4]);
    assert.ok(api.tiffany.lastThreeProps.slice(1).every((row) => row.outcome === "HIT" && row.result === "HIT"));
    assert.doesNotMatch(JSON.stringify(api.tiffany.lastThreeProps), /"WON"/);
    assert.equal(api.tiffany.lastThreeProps[1].legs[0].player, "Shai Gilgeous-Alexander");
    assert.equal(api.tiffany.lastThreeProps[2].legs[0].player, "Dyson Daniels");
    assert.equal(api.tiffany.lastThreeProps[3].legs[0].player, "Walker Kessler");
    assert.equal(api.tiffany.pendingPicks.length, 1);
    assert.equal(api.tiffany.pendingPicks[0].outcome, "PENDING");
    assert.equal(api.tiffany.twoLegParlay, null);
    assert.equal(api.tiffany.minCombinedOdds, 1.35);
    assert.doesNotMatch(readFileSync(join(ROOT, "site/bot.html"), "utf8"), /Slips are prepared for review|follow-banner|data-min-odds-rule/);
    assert.match(readFileSync(join(ROOT, "site/bot.html"), "utf8"), /It never places a pick or uses your Coins/);
    assert.match(readFileSync(join(ROOT, "site/info.html"), "utf8"), /single at odds of \$1\.35 or more, or a 2-leg parlay at combined odds of \$1\.27 or more/);
    assert.doesNotMatch(readFileSync(join(ROOT, "site/challenge-center.html"), "utf8"), /Hard rule: a single needs the regular line|data-min-odds-rule|2-leg parlay needs minimum combined odds of \$1\.27/);
    assert.match(readFileSync(join(ROOT, "site/court-kings/slip-drawer.js"), "utf8"), /Hard rule: a single needs the regular line at minimum odds of \$1\.35, and a 2-leg parlay needs minimum combined odds of \$1\.27\./);
    assert.ok(api.tiffany.resultedBets.length >= 4);
    assert.equal(api.tiffany.resultedBets[0].outcome, "HIT");
    assert.equal(api.tiffany.resultedBets[2].outcome, "HIT");
    assert.equal(api.tiffany.lastThreeProps[1].outcome, "HIT");
    assert.ok(api.tiffany.resultedBets.every((row) => row.outcome !== "WON"));
    assert.equal(api.neverPlacesBets, true);
    const card = await (await fetch(s.origin + "/api/public/follow-card?id=tiffany_ai", { headers: { cookie: await ckTestCookie(s.origin) } })).json();
    assert.equal(card.level, 7);
    assert.ok(card.betHistory.length >= 4);
    assert.equal(card.betHistory[0].outcome, "PENDING");
    assert.ok(card.betHistory.slice(1).every((row) => row.outcome === "HIT" && row.result === "HIT"));
    assert.doesNotMatch(JSON.stringify(card.betHistory.map((row) => [row.outcome, row.result])), /WON/);
    assert.equal(card.lastThreeProps.length, 4);
    assert.deepEqual(card.lastThreeProps.map((row) => row.day), [7, 6, 5, 4]);
  } finally {
    await s.stop();
  }
});

test("signup and settings enforce 1-5% caps (3% allowed since the Dec 22 owner decision; 6% rejected) on units, parlays, and ladders", async () => {
  const s = await startServer();
  try {
    const badCap = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "badcap@example.com", displayName: "Bad Cap", password: "correct-horse", maxStakePct: 6 }),
    });
    assert.equal(badCap.status, 400);

    const cap3 = await signup(s.origin, "cap3@example.com", "Cap Three", 3);
    assert.equal(cap3.json.user.maxStakePct, 3);

    const user = await signup(s.origin, "cap1@example.com", "Cap One", 1);
    assert.equal(user.json.user.maxStakePct, 1);

    const overUnit = await fetch(s.origin + "/api/props/picks", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ player: "EXAMPLE Guard", market: "PTS", side: "over", line: 20.5, stakeMode: "pct", stakeValue: 2 }),
    });
    assert.equal(overUnit.status, 400);

    const three = await fetch(s.origin + "/api/props/picks", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({
        kind: "parlay",
        stakeMode: "pct",
        stakeValue: 1,
        legs: [
          { player: "A", market: "PTS", line: "10+" },
          { player: "B", market: "REB", line: "5+" },
          { player: "C", market: "AST", line: "4+" },
        ],
      }),
    });
    assert.equal(three.status, 400);
    assert.match((await three.json()).error, /3 or more legs/);

    const twoNoKind = await fetch(s.origin + "/api/props/picks", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({
        player: "A", market: "PTS", line: 10, stakeMode: "pct", stakeValue: 1,
        legs: [{ player: "A", market: "PTS", line: "10+" }, { player: "B", market: "REB", line: "5+" }],
      }),
    });
    assert.equal(twoNoKind.status, 400);

    const single = await fetch(s.origin + "/api/props/picks", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ player: "EXAMPLE Guard", market: "PTS", side: "over", line: 20.5, stakeMode: "pct", stakeValue: 1 }),
    });
    assert.equal(single.status, 201);

    const secondSingle = await fetch(s.origin + "/api/props/picks", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ player: "EXAMPLE Wing", market: "REB", side: "over", line: 8.5, stakeMode: "pct", stakeValue: 1 }),
    });
    assert.equal(secondSingle.status, 409);

    const parlay = await fetch(s.origin + "/api/props/picks", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({
        kind: "parlay",
        stakeMode: "pct",
        stakeValue: 1,
        odds: 1.8,
        legs: [
          { player: "Walker Kessler", market: "Double-double", line: "Yes" },
          { player: "Victor Wembanyama", market: "Made two-pointers", line: "8+" },
        ],
      }),
    });
    assert.equal(parlay.status, 201);

    const dupParlay = await fetch(s.origin + "/api/props/picks", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({
        kind: "parlay",
        stakeMode: "pct",
        stakeValue: 1,
        legs: [
          { player: "A", market: "PTS", line: "11+" },
          { player: "B", market: "AST", line: "3+" },
        ],
      }),
    });
    assert.equal(dupParlay.status, 409);

    const ladderOver = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 2 }),
    });
    assert.equal(ladderOver.status, 400);

    const ladderOk = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 1 }),
    });
    assert.equal(ladderOk.status, 200);
    assert.equal((await ladderOk.json()).startingStake, 5);

    const saved = await fetch(s.origin + "/api/account/stake-cap", {
      method: "PUT",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ maxStakePct: 5 }),
    });
    assert.equal(saved.status, 200);
    assert.equal((await saved.json()).maxStakePct, 5);
  } finally {
    await s.stop();
  }
});

test("unit leaderboard lists members and ladder leaderboard stays Level 10 only by amount", async () => {
  const s = await startServer();
  try {
    const a = await signup(s.origin, "unita@example.com", "Unit Ace", 2);
    const b = await signup(s.origin, "unitb@example.com", "Unit Pro", 4);
    await fetch(s.origin + "/api/props/picks", {
      method: "POST",
      headers: { cookie: a.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ player: "EXAMPLE Guard", market: "PTS", side: "over", line: 20.5, stakeMode: "units", stakeValue: 1, odds: 2 }),
    });
    const pick = (await (await fetch(s.origin + "/api/props/picks", { headers: { cookie: a.cookie } })).json()).picks[0];
    await fetch(s.origin + "/api/props/picks/settle", {
      method: "POST",
      headers: { cookie: a.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ id: pick.id, result: "WON" }),
    });
    await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: b.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 2 }),
    });

    let boards = await (await fetch(s.origin + "/api/public/leaderboards", {headers:{cookie:a.cookie}})).json();
    const guest = await (await fetch(s.origin + "/api/public/leaderboards")).json();
    assert.ok(guest.progress.some(row=>row.displayName==="Unit Ace" && row.units===1));
    assert.ok(!guest.progress.some(row=>row.displayName==="Unit Pro"));
    assert.ok(guest.progress.every(row=>row.id===undefined && row.followable===undefined));
    assert.ok(boards.progress.some((row) => row.displayName === "Unit Ace" && row.units === 1));
    assert.ok(boards.progress.some((row) => row.displayName === "Unit Pro"));
    assert.equal(boards.ladder.length, 0);

    for (let i = 0; i < 9; i++) {
      const rec = await fetch(s.origin + "/api/ladder/personal", {
        method: "POST",
        headers: { cookie: b.cookie, origin: s.origin, "content-type": "application/json" },
        body: JSON.stringify({ action: "record", result: "WON", odds: 1.5 }),
      });
      assert.equal(rec.status, 200);
    }
    boards = await (await fetch(s.origin + "/api/public/leaderboards", {headers:{cookie:a.cookie}})).json();
    assert.equal(boards.ladder.length, 1);
    assert.equal(boards.ladder[0].displayName, "Unit Pro");
    assert.equal(boards.ladder[0].level, 10);
    assert.ok(boards.ladder[0].amount > 0);
    assert.ok(boards.progress.every((row) => row.id && row.followable));
    assert.ok(Array.isArray(boards.ladderLeaders));
    assert.equal(boards.ladderLeaders[0].id, "tiffany_ai");
    assert.equal(boards.ladderLeaders[0].level, 7);
    assert.ok(Array.isArray(boards.activeClimbers));
    assert.ok(Array.isArray(boards.allTimeFinishers));
  } finally {
    await s.stop();
  }
});

test("Follow Bet records joinedAtLevel and prizeEligible, including mid-ladder joins", async () => {
  const s = await startServer();
  try {
    const leader = await signup(s.origin, "leader5@example.com", "Ladder Ace", 5);
    const follower = await signup(s.origin, "ridealong@example.com", "Ride Along", 4);
    await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: leader.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 2 }),
    });
    for (let i = 0; i < 4; i++) {
      const rec = await fetch(s.origin + "/api/ladder/personal", {
        method: "POST",
        headers: { cookie: leader.cookie, origin: s.origin, "content-type": "application/json" },
        body: JSON.stringify({ action: "record", result: "WON", odds: 1.5 }),
      });
      assert.equal(rec.status, 200);
    }
    const leaderState = await (await fetch(s.origin + "/api/ladder/personal", { headers: { cookie: leader.cookie } })).json();
    assert.equal(leaderState.level, 5);
    assert.equal(leaderState.prizeEligible, true);

    const late = await fetch(s.origin + "/api/ladder/follow", {
      method: "POST",
      headers: { cookie: follower.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ target: "Ladder Ace", stakePct: 4, autoPrepare: true }),
    });
    assert.equal(late.status, 200);
    const lateJson = await late.json();
    assert.equal(lateJson.following, true);
    assert.equal(lateJson.joinedAtLevel, 5);
    assert.equal(lateJson.prizeEligible, false);
    assert.equal(lateJson.stakePct, 4);
    assert.equal(lateJson.stake, 20);
    assert.match(lateJson.prizeNotice, /Joined at Level 5 — Follow-only \(no prizes\)/);
    assert.equal(lateJson.neverPlacesBets, true);
    assert.equal(lateJson.followedLadder.level, 5);
    assert.equal(lateJson.followedLadder.sourceLabel, "Ladder Ace");
    assert.equal(lateJson.followedLadder.prizeEligible, false);

    const overCap = await fetch(s.origin + "/api/ladder/follow", {
      method: "POST",
      headers: { cookie: follower.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ target: "tiffany_ai", stakePct: 5 }),
    });
    assert.equal(overCap.status, 400);

    const tiffany = await fetch(s.origin + "/api/ladder/follow", {
      method: "POST",
      headers: { cookie: follower.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ target: "tiffany_ai", stakePct: 2 }),
    });
    assert.equal(tiffany.status, 200);
    const tiffanyJson = await tiffany.json();
    assert.equal(tiffanyJson.joinedAtLevel, 7);
    assert.equal(tiffanyJson.prizeEligible, false);
    assert.match(tiffanyJson.prizeNotice, /Joined at Level 7/);
    assert.equal(tiffanyJson.followedLadder.level, 7);
    assert.equal((tiffanyJson.followedLadder.pendingBet?.legs || []).length, 0); // Level 7 is not in the official record yet
    assert.equal(tiffanyJson.followedLadder.prizeEligible, false);

    const card = await (await fetch(s.origin + "/api/public/follow-card?id=" + encodeURIComponent(leader.json.user.id || "Ladder Ace"), { headers: { cookie: await ckTestCookie(s.origin) } })).json();
    assert.equal(card.displayName, "Ladder Ace");
    assert.equal(card.level, 5);
    assert.ok(Array.isArray(card.betHistory));
    assert.ok(card.betHistory.length >= 4);
    assert.ok(card.betHistory.every((row) => row.outcome !== "WON"));
    assert.ok(card.betHistory.some((row) => row.outcome === "HIT"));

    const hub = await fetch(s.origin + "/api/bot-hub", {
      method: "POST",
      headers: { cookie: follower.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ ladderPath: "member", followTarget: "Ladder Ace", unitMode: "single", ladderPct: 1, stakePct: 4 }),
    });
    assert.equal(hub.status, 200);
    const hubJson = await hub.json();
    assert.equal(hubJson.yourBot.follow.prizeEligible, false);
    assert.equal(hubJson.yourBot.follow.joinedAtLevel, 5);
    assert.equal(hubJson.neverPlacesBets, true);
  } finally {
    await s.stop();
  }
});

test("Ladder Challenge submissions reject combined odds under $1.35", async () => {
  const s = await startServer();
  try {
    const user = await signup(s.origin, "minodds@example.com", "Min Odds", 2);
    await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 1 }),
    });
    const under = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "record", result: "WON", odds: 1.34 }),
    });
    assert.equal(under.status, 400);
    assert.match((await under.json()).error, /minimum combined odds of \$1\.35/);

    const shortParlay = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({
        action: "picks",
        picks: [
          { player: "Moussa Diabate", market: "Rebounds", line: "8+", odds: 1.05 },
          { player: "Naz Reid", market: "Rebounds", line: "6+", odds: 1.19 },
        ],
      }),
    });
    assert.equal(shortParlay.status, 400);
    assert.match((await shortParlay.json()).error, /2-leg parlays need minimum combined odds of \$1\.27/);

    // 2-leg parlay at 1.30 x 1.00 range: 1.05 x 1.26 = 1.32 is fine now ($1.27 minimum), a single at 1.30 is still under $1.35.
    const lowParlay = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({
        action: "picks",
        picks: [
          { player: "Moussa Diabate", market: "Rebounds", line: "8+", odds: 1.05 },
          { player: "Naz Reid", market: "Rebounds", line: "6+", odds: 1.26 },
        ],
      }),
    });
    assert.equal(lowParlay.status, 200);

    const okParlay = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({
        action: "picks",
        picks: [
          { player: "A Guard", market: "PTS", line: "18+", odds: 1.2 },
          { player: "B Wing", market: "REB", line: "8+", odds: 1.3 },
        ],
      }),
    });
    assert.equal(okParlay.status, 200);

    const botUnder = await fetch(s.origin + "/api/bot-hub", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({
        ladderPath: "personal",
        unitMode: "single",
        ladderPct: 1,
        single: { player: "EXAMPLE Guard", market: "PTS", line: "20.5", odds: 1.3 },
      }),
    });
    assert.equal(botUnder.status, 400);
    assert.match((await botUnder.json()).error, /minimum combined odds of \$1\.35/);

    const botOk = await fetch(s.origin + "/api/bot-hub", {
      method: "POST",
      headers: { cookie: user.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({
        ladderPath: "personal",
        unitMode: "single",
        ladderPct: 1,
        single: { player: "EXAMPLE Guard", market: "PTS", line: 20.5, odds: 1.5 },
      }),
    });
    assert.equal(botOk.status, 200);
  } finally {
    await s.stop();
  }
});

async function climbLadder(origin, cookie, wins, odds = 1.5) {
  const started = await fetch(origin + "/api/ladder/personal", {
    method: "POST",
    headers: { cookie, origin, "content-type": "application/json" },
    body: JSON.stringify({ action: "start", stakePct: 1 }),
  });
  assert.equal(started.status, 200);
  for (let i = 0; i < wins; i++) {
    const rec = await fetch(origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie, origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "record", result: "WON", odds }),
    });
    assert.equal(rec.status, 200);
  }
}

test("Ladder Challenge board ranks Level 7-10 climbers and all-time finishers, and Follow starts 100 coins", async () => {
  const s = await startServer();
  try {
    const climber7 = await signup(s.origin, "climb7@example.com", "Climb Seven", 2);
    const climber9 = await signup(s.origin, "climb9@example.com", "Climb Nine", 2);
    const finisherA = await signup(s.origin, "finisha@example.com", "Finish Ace", 2);
    const finisherB = await signup(s.origin, "finishb@example.com", "Finish Boss", 2);
    const follower = await signup(s.origin, "follow100@example.com", "Follow Coins", 5);

    await climbLadder(s.origin, climber7.cookie, 6);
    await climbLadder(s.origin, climber9.cookie, 8);
    await climbLadder(s.origin, finisherA.cookie, 10);
    await climbLadder(s.origin, finisherB.cookie, 11);

    const boards = await (await fetch(s.origin + "/api/public/leaderboards",{headers:{cookie:follower.cookie}})).json();
    const guestBoard = await (await fetch(s.origin + "/api/public/leaderboards")).json();
    assert.deepEqual(guestBoard.activeClimbers,[]);
    assert.deepEqual(guestBoard.allTimeFinishers,[]);
    assert.ok(guestBoard.ladder.every(row=>row.id===undefined && row.level===undefined && row.amount===undefined));
    assert.deepEqual(boards.activeClimbers.map((row) => row.displayName), ["Finish Ace", "Finish Boss", "Climb Nine", "Climb Seven"]);
    assert.deepEqual(boards.activeClimbers.map((row) => row.level), [10, 10, 9, 7]);
    assert.equal(boards.allTimeFinishers[0].displayName, "Finish Boss");
    assert.equal(boards.allTimeFinishers[0].completedLadders, 2);
    assert.equal(boards.allTimeFinishers[0].runsBadge, "2×");
    assert.equal(boards.allTimeFinishers[0].runsLabel, "2 runs");
    assert.equal(boards.allTimeFinishers[1].displayName, "Finish Ace");
    assert.equal(boards.allTimeFinishers[1].completedLadders, 1);
    assert.equal(boards.allTimeFinishers[1].runsBadge, "1×");

    const bankroll = await fetch(s.origin + "/api/settings", {
      method: "PUT",
      headers: { cookie: follower.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ startBankroll: 2000 }),
    });
    assert.equal(bankroll.status, 200);

    const follow = await fetch(s.origin + "/api/ladder/follow", {
      method: "POST",
      headers: { cookie: follower.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ target: "Climb Nine", coins: 100, autoPrepare: true }),
    });
    assert.equal(follow.status, 200);
    const followJson = await follow.json();
    assert.equal(followJson.following, true);
    assert.equal(followJson.joinedAtLevel, 9);
    assert.equal(followJson.prizeEligible, false);
    assert.equal(followJson.nftEligible, false);
    assert.equal(followJson.startCoins, 100);
    assert.equal(followJson.coins, 100);
    assert.match(followJson.prizeNotice, /NFT cards unlock only when following from Level 1/);

    const win = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie: climber9.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "record", result: "WON", odds: 1.5 }),
    });
    assert.equal(win.status, 200);
    const compounded = await (await fetch(s.origin + "/api/ladder/follow", { headers: { cookie: follower.cookie } })).json();
    assert.equal(compounded.coins, 150);
    assert.equal(compounded.prizeEligible, false);

    const capped = await signup(s.origin, "capped100@example.com", "Capped Follow", 2);
    const cappedFollow = await fetch(s.origin + "/api/ladder/follow", {
      method: "POST",
      headers: { cookie: capped.cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ target: "Climb Seven", coins: 100 }),
    });
    assert.equal(cappedFollow.status, 200);
    const cappedJson = await cappedFollow.json();
    assert.equal(cappedJson.startCoins, 100, 'the entry is exactly what was chosen, never cut down');
    assert.equal(cappedJson.prizeEligible, false);

    const html = readFileSync(join(ROOT, "site/bot.html"), "utf8");
    const js = readFileSync(join(ROOT, "site/gemini/bot.js"), "utf8");
    const center = readFileSync(join(ROOT, "site/challenge-center.html"), "utf8");
    const centerJs = readFileSync(join(ROOT, "site/gemini/challenge-ladder.js"), "utf8");
    assert.match(html, /data-follow-coins|Follow/);
    assert.match(js, /data-follow-coins/);
    assert.match(center, /Ladder Challenge Leaderboard/);
    assert.match(centerJs, /data-follow-coins/);
    assert.match(centerJs, /coins: 100/);
    assert.match(js, /refreshRocketBoard/);
    assert.match(js, /CKLiveRefresh/);
    assert.match(centerJs, /refreshRocketBoard/);
    assert.match(readFileSync(join(ROOT, "site/gemini/challenge-center.js"), "utf8"), /CKLiveRefresh/);
    assert.doesNotMatch(center, /Current Pending Picks/);
  } finally {
    await s.stop();
  }
});


test("guest public surfaces hide private member detail and pending actions", async () => {
  const s=await startServer();
  try {
    for(const path of ["/api/public/follow-card?id=tiffany_ai","/api/tiffany-ai/alerts","/api/bot/alerts","/api/ladder/personal?mode=member-game"]){
      const r=await fetch(s.origin+path);
      assert.equal(r.status,401,path);
    }
    const post=await fetch(s.origin+"/api/ladder/follow",{method:"POST",headers:{origin:s.origin,"content-type":"application/json"},body:JSON.stringify({target:"tiffany_ai",coins:50})});
    assert.equal(post.status,401);
    const t=await (await fetch(s.origin+"/api/ladder/official")).json();
    assert.equal(t.guest,true);
    assert.equal(t.locked,false);
    assert.ok(Number.isInteger(t.level)&&t.level>=1);
    assert.ok(t.days.every(r=>["HIT","MISS","PENDING"].includes(r.outcome)));
    const b=await (await fetch(s.origin+"/api/public/leaderboards")).json();
    assert.equal(b.guest,true);
    assert.deepEqual(b.activeClimbers,[]);
    assert.ok([...b.progress,...b.ladderLeaders].every(r=>!('id' in r)&&!('coins' in r)&&!('level' in r)));
    const cookie=await ckTestCookie(s.origin);
    const member=await fetch(s.origin+"/api/public/follow-card?id=tiffany_ai",{headers:{cookie}});
    assert.equal(member.status,200);
  } finally {await s.stop();}
});
