// Player Scout Card popup on the landing sample leaderboard and live /leaderboard.
// Run: node --test tests/player-scout-card.test.mjs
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
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const landing = readFileSync(join(ROOT, "site/landing.html"), "utf8");
const boardHtml = readFileSync(join(ROOT, "site/leaderboard.html"), "utf8");
const boardJs = readFileSync(join(ROOT, "site/gemini/leaderboard.js"), "utf8");
const scoutJs = readFileSync(join(ROOT, "site/gemini/player-scout-card.js"), "utf8");
const scoutCss = readFileSync(join(ROOT, "site/gemini/player-scout-card.css"), "utf8");
const previewJs = readFileSync(join(ROOT, "site/gemini/ck-leaderboard-preview.js"), "utf8");

const SAMPLE_PLAYERS = ["DunkMaster_99", "CurryCooks", "BallerPro_23", "CourtGeneral", "HoopsKing_06"];

test("landing Top 5 leaderboard rows open a scout card and keep the current board copy", () => {
  assert.match(landing, /Top 5 Leaderboards/);
  assert.match(landing, /Demo \/ Preview Leaderboard Entries/);
  assert.match(landing, /\/gemini\/player-scout-card\.css/);
  assert.match(landing, /\/gemini\/player-scout-card\.js/);
  assert.match(landing, /Tap a player to open their scout card/);
  assert.match(previewJs, /data-scout-player/);
  assert.match(previewJs, /ck-scout-row/);
  assert.match(previewJs, /CKScoutCard/);
  for (const name of SAMPLE_PLAYERS) {
    assert.match(previewJs, new RegExp(name));
    assert.match(scoutJs, new RegExp(name));
  }
  assert.match(scoutCss, /cursor:\s*pointer/);
  assert.match(scoutJs, /Sample Profile/);
  assert.match(scoutJs, /Follow Player/);
  assert.match(scoutJs, /Sign In/);
  assert.match(scoutJs, /Escape/);
});

test("sample scout profiles include last 5, ROI, markets, and a follow take for every Top 5 player", () => {
  const sandbox = {
    window: {},
    document: {
      readyState: "complete",
      body: { appendChild() {}, style: {} },
      getElementById() { return null; },
      addEventListener() {},
      querySelectorAll() { return []; },
      createElement() {
        return { setAttribute() {}, addEventListener() {}, querySelector() { return { addEventListener() {} }; }, innerHTML: "" };
      },
    },
  };
  sandbox.window = sandbox;
  sandbox.global = sandbox;
  vm.runInNewContext(scoutJs, sandbox);
  const samples = sandbox.CKScoutCard.samples;
  for (const name of SAMPLE_PLAYERS) {
    const scout = samples[name];
    assert.ok(scout, name);
    assert.equal(scout.sample, true);
    assert.equal(scout.last5.length, 5);
    assert.equal(scout.last5Picks.length, 5);
    assert.ok(scout.winRate > 0);
    assert.ok(scout.record);
    assert.ok(Number.isFinite(scout.roi));
    assert.ok(scout.favoriteMarkets.length >= 1);
    assert.ok(scout.riskTag);
    assert.ok(scout.scoutTake);
    assert.ok(scout.last5Picks.every((pick) => pick.result === "HIT" || pick.result === "MISS"));
  }
});

test("live scout cards use published history and never invent markets for empty members", () => {
  const sandbox = {
    window: {},
    document: {
      readyState: "complete",
      body: { appendChild() {}, style: {} },
      getElementById() { return null; },
      addEventListener() {},
      querySelectorAll() { return []; },
      createElement() {
        return { setAttribute() {}, addEventListener() {}, querySelector() { return { addEventListener() {} }; }, innerHTML: "" };
      },
    },
  };
  sandbox.window = sandbox;
  vm.runInNewContext(scoutJs, sandbox);

  const empty = sandbox.CKScoutCard.buildLiveScout({
    id: "m1",
    displayName: "New Climber",
    rank: 4,
    record: "0-0",
    strike: null,
    units: 0,
    level: 1,
    tier: "Rookie",
    betHistory: [],
  }, {});
  assert.equal(empty.sample, false);
  assert.equal(empty.historyCount, 0);
  assert.equal(empty.last5.length, 0);
  assert.equal(empty.favoriteMarkets.length, 0);
  assert.equal(empty.riskTag, "Limited History");
  assert.match(empty.scoutTake, /limited published history/);
  assert.equal(empty.roi, null);

  const live = sandbox.CKScoutCard.buildLiveScout({
    id: "m2",
    displayName: "Ladder Ace",
    rank: 1,
    record: "3-1",
    strike: 75,
    units: 2.4,
    roi: 12.5,
    coins: 140,
    level: 5,
    tier: "Sixth Man",
    streak: "2W Streak",
    stakePct: 2,
    betHistory: [
      { outcome: "HIT", odds: 1.6, stakeAud: 10, date: "2026-12-10", legs: [{ player: "Jokić", market: "Rebounds", line: "8+" }], labels: ["Jokić 8+ Rebounds"] },
      { outcome: "MISS", odds: 1.7, stakeAud: 10, date: "2026-12-11", legs: [{ player: "Tatum", market: "Points", line: "24+" }], labels: ["Tatum 24+ Points"] },
      { outcome: "HIT", odds: 1.55, stakeAud: 10, date: "2026-12-12", legs: [{ player: "Jokić", market: "Rebounds", line: "9+" }], labels: ["Jokić 9+ Rebounds"] },
      { outcome: "HIT", odds: 1.8, stakeAud: 10, date: "2026-12-13", legs: [{ player: "Curry", market: "3PM", line: "4+" }, { player: "Lillard", market: "3PM", line: "3+" }], labels: ["Curry 4+ 3PM", "Lillard 3+ 3PM"] },
    ],
  }, {});
  assert.equal(live.winRate, 75);
  assert.equal(live.roi, 12.5);
  assert.equal(live.last5.join(""), "WLWW");
  assert.equal(live.last5Picks[0].result, "HIT");
  assert.equal(live.last5Picks[1].result, "MISS");
  assert.ok(live.favoriteMarkets.includes("Rebounds") || live.favoriteMarkets.includes("3PM"));
  assert.equal(live.stakeStyle, "Ladder Challenge · 2% flat");
  assert.equal(live.sample, false);
});

test("live leaderboard rows open the same scout card from published member ids", () => {
  assert.match(boardHtml, /\/gemini\/player-scout-card\.css/);
  assert.match(boardHtml, /\/gemini\/player-scout-card\.js/);
  assert.match(boardHtml, /Tap a player to open their scout card/);
  assert.match(previewJs, /data-scout-id/);
  assert.match(previewJs, /CKScoutCard/);
  assert.match(scoutJs, /\/api\/public\/follow-card/);
  assert.match(scoutJs, /\/api\/ladder\/follow/);
});

test("follow-card API exposes real ladder scout fields without fabricating history", async () => {
  const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
  const work = mkdtempSync(join(tmpdir(), "bla-scout-"));
  writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
  symlinkSync(join(ROOT, "site"), join(work, "site"));
  symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
  const port = await new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
  const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: work,
    env: {
      ...process.env,
      PORT: String(port),
      SITE_ORIGIN: origin,
      DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
      SESSION_SECRET: randomBytes(36).toString("base64url"),
      CK_SIGNUP_CHALLENGE: "off",
    },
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
  try {
    const landingRes = await fetch(origin + "/");
    const landingHtml = await landingRes.text();
    assert.equal(landingRes.status, 200);
    assert.match(landingHtml, /player-scout-card\.js/);
    assert.match(readFileSync(join(ROOT, "site/landing.html"), "utf8"), /Top 5 Leaderboards/);

    const boardRes = await fetch(origin + "/leaderboard");
    assert.equal(boardRes.status, 200);
    assert.match(await boardRes.text(), /player-scout-card\.js/);

    const created = await fetch(origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "scout@example.com", username: "ScoutAce", displayName: "Scout Ace", password: "correct-horse", avatar: { kind: "preset", id: "crown" } }),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const user = await created.json();
    const cookie = created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const card = await (await fetch(origin + "/api/public/follow-card?id=" + encodeURIComponent(user.user.id), { headers: { cookie } })).json();
    assert.equal(card.displayName, "Scout Ace");
    assert.ok(Array.isArray(card.betHistory));
    assert.equal(card.betHistory.length, 0);
    assert.equal(card.roi, null);
    assert.equal(card.coins, null);
    assert.equal(card.streak, null);
  } finally {
    await new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  }
});
