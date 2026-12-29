// Public Prop Stats, Ladder Challenge, and Hub routes plus member-only gates.
// Run: node --test tests/public-access.test.mjs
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
const seed = {
  career: { startDate: "2026-12-01", startBankroll: 100, bets: [] },
  kv: {
    "research/latest": {
      props: [],
      alerts: [{ id: "AW1", player: "EXAMPLE Watch", team: "BOS", game: "BOS@DET", market: "Points", side: "over", line: 20.5 }],
    },
  },
};
const work = mkdtempSync(join(tmpdir(), "bla-public-"));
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
    env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json" },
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

test("public nav opens existing Prop Stats and Ladder, with Hub members-only", async () => {
  const s = await startServer();
  try {
    const home = await fetch(s.origin + "/", { redirect: "manual" });
    assert.equal(home.status, 200);
    const homeHtml = await home.text();
    assert.match(homeHtml, /<main[\s\S]*?<a href="\/nba\/players">NBA player stats<\/a>[\s\S]*?<\/main>/);
    assert.match(homeHtml, /<main[\s\S]*?<a href="\/nba-props-guides-faq\.html">NBA prop guides<\/a>[\s\S]*?<\/main>/);

    const landing = await (await fetch(s.origin + "/signup")).text();
    assert.match(landing, /href="\/sign-in"/);
    assert.match(landing, /Start free, no card/);
    assert.match(landing, /href="\/join"/);
    assert.doesNotMatch(landing, /data-settings-link/);

    const props = await fetch(s.origin + "/props", { redirect: "manual" });
    assert.equal(props.status, 200, "Props is open to guests, read-only");
    assert.match(await props.text(), /public-shell\.js/);

    const dashGuest = await fetch(s.origin + "/dashboard", { redirect: "manual" });
    assert.equal(dashGuest.status, 302);
    assert.equal(dashGuest.headers.get("location"), "/sign-in");

    const hub = await fetch(s.origin + "/hub", { redirect: "manual" });
    const hubHtml = await hub.text();
    assert.equal(hub.status, 200);
    assert.match(hubHtml, /data-testid="members-only"/);
    assert.doesNotMatch(hubHtml, /\/assets\/index-[A-Za-z0-9_-]+\.js/);
    const challenge = await fetch(s.origin + "/challenge-center", { headers: { cookie: await ckTestCookie(s.origin) } });
    assert.equal(challenge.status, 200);
    assert.match(await challenge.text(), /ladder-canvas/);
    const leaders = await fetch(s.origin + "/leaderboard", { headers: { cookie: await ckTestCookie(s.origin) } });
    const leadersHtml = await leaders.text();
    assert.equal(leaders.status, 200);
    assert.match(leadersHtml, /Live NBA Leaderboard/);
    assert.match(leadersHtml, /10-Level Ladder Rankings/);

    const challengePage = await fetch(s.origin + "/challenge-center", { redirect: "manual" });
    const challengeHtml = await challengePage.text();
    assert.equal(challengePage.status, 200);
    assert.match(challengeHtml, /NBA Ladder Challenge|NBA <span class="text-emerald-gradient">LADDER<\/span> CHALLENGE/);
    assert.match(challengeHtml, /id="ladder-canvas"/);
    assert.match(challengeHtml, /data-ck-lobby-3d/);
    assert.match(challengeHtml, /3D Challenge Lobby/);
    assert.match(challengeHtml, /href="\/challenge-center"/);
    assert.doesNotMatch(challengeHtml, /3D CLIMB/);

    const settings = await fetch(s.origin + "/settings", { redirect: "manual" });
    assert.equal(settings.status, 302);
    assert.equal(settings.headers.get("location"), "/sign-in");
    const info = await fetch(s.origin + "/info", { redirect: "manual" });
    assert.equal(info.status, 302);
    assert.equal(info.headers.get("location"), "/sign-in");

    const dash = await fetch(s.origin + "/dashboard", { redirect: "manual" });
    assert.equal(dash.status, 302);
    assert.equal(dash.headers.get("location"), "/sign-in");
  } finally {
    await s.stop();
  }
});

test("logged-out visitors can read approved public stats only; live challenge levels and Hub stay private", async () => {
  const s = await startServer();
  try {
    const home = await fetch(s.origin + "/api/home");
    assert.equal(home.status, 200);
    const homeJson = await home.json();
    assert.equal(homeJson.guest, true);
    assert.equal(homeJson.role, "guest");
    assert.equal("settings" in homeJson, false);
    assert.equal("sizing" in homeJson, false);
    assert.equal("entries" in homeJson, false);

    const slate = await fetch(s.origin + "/api/court-kings/slate");
    assert.equal(slate.status, 200);
    const slateJson = await slate.json();
    assert.equal(slateJson.public, true);
    // Same player cards as members, never private picks or coins (owner, 26 Dec 2026).
    assert.equal(slateJson.props.filter((r) => /AI Watching|Tiffany/i.test(`${r.source} ${r.bookmaker}`) || r.coinEligible).length, 0);
    assert.equal(slateJson.counts.coinEligibleProps, 0);

    const challenge = await fetch(s.origin + "/api/public/challenge");
    assert.equal(challenge.status, 200);
    const board = await challenge.json();
    assert.equal("aiWatching" in board, false);
    assert.deepEqual(board, { guest: true, total: 10, leaderboards: [] });
    const member = await (await fetch(s.origin + "/api/public/challenge", { headers: { cookie: await ckTestCookie(s.origin) } })).json();
    assert.deepEqual(member.leaderboards.map((row) => row.id), ["ladder", "members"], "members keep both boards");
    assert.equal(board.leaderboards.some((row) => /AI Watching/i.test(row.name || "") || row.id === "ai-watching"), false);
    const dumped = JSON.stringify(board);
    assert.doesNotMatch(dumped, /AI Watching/i);
    assert.doesNotMatch(dumped, /Queta|Tatum|Wembanyama|Kessler|legs|slipLegs|player/i);
    assert.doesNotMatch(dumped, /@example\.com/);

    const forum = await fetch(s.origin + "/api/forum?f=lines");
    assert.equal(forum.status, 401);
    assert.equal((await forum.json()).threads, undefined);
    assert.equal((await fetch(s.origin + "/api/live-chat")).status,401);

    for (const path of ["/api/research", "/api/watchlist", "/api/blt", "/api/rocket", "/api/settings", "/api/notifications", "/api/picks", "/api/me"]) {
      const res = await fetch(s.origin + path);
      assert.equal(res.status, 401, path);
    }
  } finally {
    await s.stop();
  }
});

test("signed-in members keep Props, Challenge Center, Hub, Settings, Coins, Bankroll, and the bell", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "member-public@example.com", displayName: "Member", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);

    const props = await fetch(s.origin + "/props", { headers: { cookie }, redirect: "manual" });
    assert.equal(props.status, 302);
    assert.equal(props.headers.get("location"), "/dashboard#/?member=court-kings");
    for (const path of ["/challenge-center", "/hub", "/dashboard"]) {
      const res = await fetch(s.origin + path, { headers: { cookie }, redirect: "manual" });
      assert.equal(res.status, 200, path);
    }
    const memberChallenge = await (await fetch(s.origin + "/challenge-center", { headers: { cookie } })).text();
    assert.match(memberChallenge, /id="ladder-canvas"/);
    const settings = await fetch(s.origin + "/settings", { headers: { cookie }, redirect: "manual" });
    assert.equal(settings.status, 200);
    assert.match(await settings.text(), /My Coins/);
    const info = await fetch(s.origin + "/info", { headers: { cookie }, redirect: "manual" });
    assert.equal(info.status, 200);
    assert.match(await info.text(), /How COURT KINGZ works/);

    for (const path of ["/api/home", "/api/research", "/api/blt", "/api/rocket", "/api/notifications", "/api/court-kings/slate"]) {
      const res = await fetch(s.origin + path, { headers: { cookie } });
      assert.equal(res.status, 200, path);
    }
    const home = await (await fetch(s.origin + "/api/home", { headers: { cookie } })).json();
    assert.equal(home.role, "member");
    assert.ok(home.sizing);
  } finally {
    await s.stop();
  }
});

test("public shell and landing source keep the founder nav and guest gates", () => {
  const landing = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const shell = readFileSync(join(ROOT, "site/public-shell.js"), "utf8");
  const css = readFileSync(join(ROOT, "site/public-shell.css"), "utf8");
  const bundle = readFileSync(join(ROOT, "site/assets/index-e710ec1d32.js"), "utf8");
  assert.match(landing, /href="\/dashboard#\/\?member=court-kings"/);
  assert.match(landing, /href="\/challenge-center"/);
  assert.match(landing, /href="\/hub"/);
  const nav = landing.match(/<nav[\s\S]*?<\/nav>/);
  assert.ok(nav);
  assert.doesNotMatch(nav[0], /Settings/);
  assert.match(shell, /\/dashboard#\/\?member=court-kings/);
  assert.match(shell, /member=court-kings/);
  assert.match(shell, /member=forums/);
  assert.match(shell, /\/challenge-center/);
  assert.match(shell, /\/api\/public\/challenge/);
  assert.match(shell, /SIGN IN/);
  assert.match(shell, /\/brand\/ck-logo\.png/);
  assert.match(readFileSync(join(ROOT, "site/landing.html"), "utf8"), /\/brand\/ck-logo\.png/);
  assert.match(readFileSync(join(ROOT, "site/theme/ck-ground.css"), "utf8"), /#070e0b/);
  assert.match(shell, /membership-lock/);
  assert.match(shell, /\/membership\/checkout\/trial-24h/);
  assert.match(shell, /\/membership\/checkout\/monthly/);
  assert.match(shell, /\/membership\/checkout\/season/);
  assert.match(shell, /1 day of AI's prop alert/);
  assert.match(shell, /AI's picks/);
  assert.match(readFileSync(join(ROOT, "site/theme/ck-ground.css"), "utf8"), /#34d399/);
  assert.match(readFileSync(join(ROOT, "site/index.html"), "utf8"), /theme\/ck-ground\.css/);
  assert.match(readFileSync(join(ROOT, "site/theme/ck-prism.css"), "utf8"), /#34d399/);
  assert.match(readFileSync(join(ROOT, "site/challenge-center.html"), "utf8"), /data-ck-lobby-3d/);
  assert.match(readFileSync(join(ROOT, "site/challenge-center.html"), "utf8"), /id="ladder-canvas"/);
  assert.match(css, /ck-prog3d/);
  assert.match(css, /cks-coin-tag/);
  assert.match(css, /toggle-list/);
  assert.match(css, /data-view="mylist"/);
  assert.match(css, /live-alerts/);
  assert.match(shell, /toggle-list/);
  assert.match(shell, /\.cks-quickstart, \.cks-nav-list/);
  assert.doesNotMatch(shell, />BELL</);
  assert.match(css, /cks-quickstart/);
  assert.match(css, /cks-nav-list/);
  assert.match(shell, /e\.guest|ck-compact-progress|My Progress/);
  const boardJs = readFileSync(join(ROOT, "site/court-kings/board.js"), "utf8");
  assert.doesNotMatch(boardJs, /Pick a 3D category tab above/);
  assert.doesNotMatch(boardJs, /Tap any 3D category tab above/);
  assert.match(boardJs, /ck-category-companion/);
  assert.match(bundle, /e\.guest\|\|e\.role==="guest"/);
  assert.doesNotMatch(readFileSync(join(ROOT, "site/landing.html"), "utf8"), /AI Watching levels/);
  assert.match(readFileSync(join(ROOT, "site/landing.html"), "utf8"), /AI Watching bets/);
  assert.match(bundle, /p==="\/props"\|\|p==="\/dashboard"\|\|p==="\/challenge-center"\|\|p==="\/hub"/);
  assert.match(bundle, /"\/props","\/challenge-center","\/hub"/);
});
