// Bot tab: two-box /bot page, 1-leg / 2-leg parlay rules, 1/2/4/5% stake caps,
// Unit leaderboard for all members, Level-10-only Ladder leaderboard by amount.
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

test("bot page, nav, and two-box layout are published", async () => {
  const html = readFileSync(join(ROOT, "site/bot.html"), "utf8");
  const nav = readFileSync(join(ROOT, "site/gemini/ck-nav.js"), "utf8");
  const shell = readFileSync(join(ROOT, "site/public-shell.js"), "utf8");
  assert.match(html, /data-box="ai-tiffany"/);
  assert.match(html, /data-box="your-bot"/);
  assert.match(html, /AI Tiffany/);
  assert.match(html, /Your Bot/);
  assert.match(html, /Follow AI Tiffany/);
  assert.match(html, /Copy a Top Leaderboard Member/);
  assert.match(html, /Run Your Own Personal Ladder/);
  assert.match(html, /Build a Two-Leg Altered-Lines Parlay/);
  assert.match(html, /never places real bets automatically/);
  assert.match(nav, /href: "\/bot", label: "Bot"/);
  assert.match(shell, /href="\/bot"/);
  assert.match(readFileSync(join(ROOT, "site/challenge-center.html"), "utf8"), /href="\/bot"/);

  const s = await startServer();
  try {
    const page = await fetch(s.origin + "/bot");
    assert.equal(page.status, 200);
    const body = await page.text();
    assert.match(body, /data-box="ai-tiffany"/);
    assert.match(body, /data-box="your-bot"/);
    assert.match(body, /Rocket Ladder Level 5/);
    assert.match(body, /Last 3 Ladder Props/);
    assert.match(body, /Two-Leg Parlay Unit Bet/);
    assert.doesNotMatch(body, /Pending Picks/);
    assert.doesNotMatch(body, /tiffany-pending/);
    assert.doesNotMatch(readFileSync(join(ROOT, "site/gemini/bot.js"), "utf8"), /tiffany-pending|pendingPicks/);
    const api = await (await fetch(s.origin + "/api/bot-hub")).json();
    assert.equal(api.tiffany.level, 5);
    assert.equal(api.tiffany.tier, "Sixth Man");
    assert.equal(api.tiffany.lastThreeProps.length, 3);
    assert.deepEqual(api.tiffany.lastThreeProps.map((card) => card.day), [2, 3, 4]);
    assert.deepEqual(api.tiffany.lastThreeProps.map((card) => card.result), ["WON", "WON", "WON"]);
    assert.deepEqual(api.tiffany.pendingPicks, []);
    assert.equal(api.tiffany.twoLegParlay, null);
  } finally {
    await s.stop();
  }
});

test("signup and settings enforce 1/2/4/5% caps on units, parlays, and ladders", async () => {
  const s = await startServer();
  try {
    const badCap = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "badcap@example.com", displayName: "Bad Cap", password: "correct-horse", maxStakePct: 3 }),
    });
    assert.equal(badCap.status, 400);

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

    let boards = await (await fetch(s.origin + "/api/public/leaderboards")).json();
    assert.ok(boards.progress.some((row) => row.displayName === "Unit Ace" && row.units === 1));
    assert.ok(boards.progress.some((row) => row.displayName === "Unit Pro"));
    assert.equal(boards.ladder.length, 0);

    for (let i = 0; i < 9; i++) {
      const rec = await fetch(s.origin + "/api/ladder/personal", {
        method: "POST",
        headers: { cookie: b.cookie, origin: s.origin, "content-type": "application/json" },
        body: JSON.stringify({ action: "record", result: "WON", odds: 1.4 }),
      });
      assert.equal(rec.status, 200);
    }
    boards = await (await fetch(s.origin + "/api/public/leaderboards")).json();
    assert.equal(boards.ladder.length, 1);
    assert.equal(boards.ladder[0].displayName, "Unit Pro");
    assert.equal(boards.ladder[0].level, 10);
    assert.ok(boards.ladder[0].amount > 0);
  } finally {
    await s.stop();
  }
});
