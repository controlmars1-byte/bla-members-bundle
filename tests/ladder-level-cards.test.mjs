// Rocket Ladder level unlock cards transferred from the old Launch Pad NFT prize vault.
// Run: node --test tests/ladder-level-cards.test.mjs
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
import { CK_ROCKET_LEVEL_CARDS, ckLevelCardsFor, ckNftPrizeEligible } from "../site/ladder-level-cards.mjs";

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
const work = mkdtempSync(join(tmpdir(), "bla-level-cards-"));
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

async function signup(origin, email, displayName) {
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName, password: "correct-horse" }),
  });
  assert.equal(created.status, 201);
  return created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}

test("all 10 transferred Rocket Ladder level cards exist with original NFT prize data", () => {
  assert.equal(CK_ROCKET_LEVEL_CARDS.length, 10);
  assert.deepEqual(CK_ROCKET_LEVEL_CARDS.map((card) => card.level), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(CK_ROCKET_LEVEL_CARDS.map((card) => card.name), [
    "Rookie Launch NFT",
    "Ignition Spark NFT",
    "Blue Flame Holo NFT",
    "Iron Shield Foil NFT",
    "Twin Engines Surge NFT",
    "Orbital Rings Holo NFT",
    "Deep Space Flight NFT",
    "Hyperdrive Prism NFT",
    "Court Kingz Crown NFT",
    "Kingz Victory Grail NFT",
  ]);
  assert.equal(CK_ROCKET_LEVEL_CARDS[0].edition, "#001");
  assert.equal(CK_ROCKET_LEVEL_CARDS[9].rarity, "MYTHIC");
  assert.equal(CK_ROCKET_LEVEL_CARDS[4].perk, "NFT Prize Card + 5X Boost + 5 BP");
});

test("Levels 1-5 unlock for a Level 5 ladder and Levels 6-10 stay locked", () => {
  const cards = ckLevelCardsFor(5);
  assert.equal(cards.length, 10);
  assert.deepEqual(cards.filter((card) => card.unlocked).map((card) => card.level), [1, 2, 3, 4, 5]);
  assert.deepEqual(cards.filter((card) => !card.unlocked).map((card) => card.level), [6, 7, 8, 9, 10]);
  assert.equal(cards[4].status, "Unlocked");
  assert.equal(cards[4].prizeType, "NFT Card");
  assert.equal(cards[4].lockLabel, "Unlocked NFT Card");
  assert.equal(cards[5].lockLabel, "Unlock at Level 6");
  assert.equal(cards[9].lockLabel, "Unlock at Level 10");
  const advanced = ckLevelCardsFor(6);
  assert.equal(advanced[5].unlocked, true);
  assert.equal(advanced[6].lockLabel, "Unlock at Level 7");
  assert.equal(ckNftPrizeEligible({ startedFromLevel: 1 }), true);
  assert.equal(ckNftPrizeEligible({ startedFromLevel: 1, followMidLadder: true }), false);
  const late = ckLevelCardsFor(5, { eligible: false });
  assert.equal(late.every((card) => card.unlocked === false), true);
  assert.equal(late[0].lockLabel, "Level 1 start required");
});

test("challenge center and bot pages publish the transferred level cards", () => {
  const challenge = readFileSync(join(ROOT, "site/challenge-center.html"), "utf8");
  const bot = readFileSync(join(ROOT, "site/bot.html"), "utf8");
  const cardsJs = readFileSync(join(ROOT, "site/gemini/level-cards.js"), "utf8");
  assert.match(challenge, /id="level-cards"/);
  assert.match(challenge, /data-level-cards-grid/);
  assert.match(challenge, /\/gemini\/level-cards\.js/);
  assert.match(challenge, /CKLevelCards\.render\("level-cards", currentLevel/);
  assert.doesNotMatch(challenge, /sound-toggle/);
  assert.doesNotMatch(challenge, /id="step-pills"/);
  assert.match(bot, /id="tiffany-level-cards"/);
  assert.doesNotMatch(bot, /id="your-level-cards"/);
  assert.match(bot, /data-box="ai-tiffany"/);
  assert.doesNotMatch(bot, /data-box="your-bot"/);
  assert.match(cardsJs, /Rookie Launch NFT/);
  assert.match(cardsJs, /Kingz Victory Grail NFT/);
  assert.match(cardsJs, /Unlock at Level/);
  assert.match(cardsJs, /NFT CARD PRIZE/);
  assert.match(cardsJs, /data-swipe-prev/);
  assert.match(cardsJs, /data-swipe-next/);
  assert.match(cardsJs, /touchstart/);
  assert.match(cardsJs, /mousedown/);
  assert.match(cardsJs, /paintDeck\(el, false\)/);
  assert.match(cardsJs, /window.addEventListener\("touchend"/);
  assert.match(cardsJs, /Level 1 start required/);
  assert.match(cardsJs, /🔒 Unlock at Level/);
});

test("official Level 6 ladder API unlocks cards 1-6 and keeps 7-10 locked", async () => {
  const s = await startServer();
  try {
    const official = await (await fetch(s.origin + "/api/ladder/official", { headers: { cookie: await ckTestCookie(s.origin) } })).json();
    assert.equal(official.level, 6);
    assert.equal(official.levelCards.length, 10);
    assert.deepEqual(official.levelCards.filter((card) => card.unlocked).map((card) => card.level), [1, 2, 3, 4, 5, 6]);
    assert.deepEqual(official.levelCards.filter((card) => !card.unlocked).map((card) => card.lockLabel), [
      "Unlock at Level 7",
      "Unlock at Level 8",
      "Unlock at Level 9",
      "Unlock at Level 10",
    ]);
    assert.equal(official.levelCards[0].name, "Rookie Launch NFT");
    assert.equal(official.levelCards[4].name, "Twin Engines Surge NFT");
    assert.equal(official.levelCards[0].prizeType, "NFT Card");
    assert.equal(official.nftPrizeEligible, true);
    assert.equal(official.startedFromLevel, 1);
    assert.equal(official.levelCardSummary.unlockedCount, 6);

    const bot = await (await fetch(s.origin + "/api/bot-hub", { headers: { cookie: await ckTestCookie(s.origin) } })).json();
    assert.equal(bot.tiffany.level, 6);
    assert.equal(bot.tiffany.levelCards.filter((card) => card.unlocked).length, 6);
    assert.equal(bot.tiffany.levelCards[6].unlocked, false);

    const page = await (await fetch(s.origin + "/challenge-center", { headers: { cookie: await ckTestCookie(s.origin) } })).text();
    assert.match(page, /id="level-cards"/);
    assert.match(page, /data-level-cards-grid/);
    assert.doesNotMatch(page, /id="step-pills"/);
    const botPage = await (await fetch(s.origin + "/bot", { headers: { cookie: await ckTestCookie(s.origin) } })).text();
    assert.match(botPage, /tiffany-level-cards/);
    assert.doesNotMatch(botPage, /your-level-cards/);
  } finally {
    await s.stop();
  }
});

test("personal ladder unlocks the next level card after a recorded win", async () => {
  const s = await startServer();
  try {
    const cookie = await signup(s.origin, "cards@example.com", "Card Climber");
    const started = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 1 }),
    });
    assert.equal(started.status, 200);
    const startState = await started.json();
    assert.equal(startState.level, 1);
    assert.equal(startState.startedFromLevel, 1);
    assert.equal(startState.nftPrizeEligible, true);
    assert.equal(startState.prizeEligible, true);
    assert.equal(startState.levelCards.filter((card) => card.unlocked).length, 1);
    assert.equal(startState.levelCards[1].lockLabel, "Unlock at Level 2");

    const won = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "record", result: "WON", odds: 1.5 }),
    });
    assert.equal(won.status, 200);
    const next = await won.json();
    assert.equal(next.level, 2);
    assert.deepEqual(next.levelCards.filter((card) => card.unlocked).map((card) => card.level), [1, 2]);
    assert.equal(next.levelCards[2].lockLabel, "Unlock at Level 3");

    const hub = await (await fetch(s.origin + "/api/bot-hub", { headers: { cookie } })).json();
    assert.equal(hub.yourBot.personal.level, 2);
    assert.equal(hub.yourBot.personal.levelCards.filter((card) => card.unlocked).length, 2);
    assert.equal(hub.yourBot.nftPrizeEligible, true);

    await fetch(s.origin + "/api/bot-hub", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ ladderPath: "tiffany", unitMode: "single", ladderPct: 1 }),
    });
    const followed = await (await fetch(s.origin + "/api/bot-hub", { headers: { cookie } })).json();
    assert.equal(followed.yourBot.ladderPath, "tiffany");
    assert.equal(followed.yourBot.follow.prizeEligible, false);
    assert.equal(followed.yourBot.personal.nftPrizeEligible, true);
  } finally {
    await s.stop();
  }
});
