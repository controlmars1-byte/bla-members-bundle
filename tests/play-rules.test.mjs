// Play rules (owner request 20 Dec 2026): 1-2 legs, 1-5% entry size capped by bracket, 2 slips and 5% a play day.
// Local only: throwaway test accounts, a fake NBA feed and EXAMPLE players on a copy of server.mjs.
// Run: node --test tests/bl-tokens.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import http from "node:http";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PW = "local-test-only";
const b64u = (b) => Buffer.from(b).toString("base64url");
const hash = (pw) => { const salt = randomBytes(16); return `pbkdf2-sha256$100000$${b64u(salt)}$${b64u(pbkdf2Sync(pw, salt, 100000, 32, "sha256"))}`; };
// Today's props / Ai Watching as published research (EXAMPLE prices): members can only bet what's listed.
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: { "research/latest": {
  props: [{ player: "Brandin Podziemski", market: "PTS", line: 9.5, odds: "1.18", game: "GSW @ NOP" }, { player: "Giannis Antetokounmpo", market: "2PM", line: 8.5, odds: "1.30", game: "MIA @ IND" }, { player: "Zion Williamson", market: "PTS", line: 19.5, odds: "1.90", game: "GSW @ NOP" }, { player: "Pascal Siakam", market: "REB", line: 6, odds: "2.00", game: "MIA @ IND" }],
  alerts: [{ player: "Steph Curry", prop: "3PM", line: "Over 3.5", odds: "1.50", game: "GSW @ NOP" }] } } };
const work = mkdtempSync(join(tmpdir(), "bla-play-"));
const src = readFileSync(join(ROOT, "server.mjs"), "utf8");
const roleLine = '    roles: ["member"],\n    iat: nowSec,';
assert.equal(src.split(roleLine).length, 2, "test-login role line not found");
writeFileSync(join(work, "server.mjs"), src.replace(roleLine, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = { DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"), SESSION_SECRET: randomBytes(36).toString("base64url"),
  TEST_MEMBER_USER: "tester@example.com", TEST_MEMBER_PASSWORD_HASH: hash(PW), TEST_MEMBER_USER_2: "boss@example.com", TEST_MEMBER_PASSWORD_HASH_2: hash(PW),
  TEST_MEMBER_USER_3: "pilot@example.com", TEST_MEMBER_PASSWORD_HASH_3: hash(PW), TEST_COMMUNITY_USER: "free@example.com", TEST_COMMUNITY_PASSWORD_HASH: hash(PW) };
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

// ---- a fake NBA feed: today's scoreboard and box scores, all EXAMPLE data ----
const H = 36e5, iso = (ms) => new Date(ms).toISOString();
const feed = { games: {}, boxes: {} };
function resetFeed() {
  const t = Date.now();
  feed.games = {
    "0022600101": { away: "GSW", home: "NOP", status: 1, tip: iso(t + 3 * H) },
    "0022600102": { away: "MIA", home: "IND", status: 1, tip: iso(t + 2 * H) },
    "0022600103": { away: "BOS", home: "NYK", status: 2, tip: iso(t - 1 * H) },
  };
  feed.boxes = {};
}
const P = (name, st, played = "1") => { const [firstName, ...rest] = name.split(" "); return { name, firstName, familyName: rest.join(" "), played, statistics: { points: 0, reboundsTotal: 0, assists: 0, steals: 0, blocks: 0, threePointersMade: 0, fieldGoalsMade: 0, ...st } }; };
function finalBox(id, players) {
  const g = feed.games[id]; g.status = 3;
  feed.boxes[id] = { game: { gameId: id, gameStatus: 3, gameStatusText: "Final", homeTeam: { teamTricode: g.home, players: players.filter((p) => p.home) .map((p) => p.p) }, awayTeam: { teamTricode: g.away, players: players.filter((p) => !p.home).map((p) => p.p) } } };
}
const nba = http.createServer((req, res) => {
  const send = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  if (req.url === "/scoreboard.json") return send(200, { scoreboard: { gameDate: "2026-12-07", games: Object.entries(feed.games).map(([gameId, g]) => ({ gameId, gameStatus: g.status, gameStatusText: g.status === 1 ? "7:00 pm ET" : g.status === 2 ? "Q2 5:00" : "Final", gameTimeUTC: g.tip, awayTeam: { teamTricode: g.away, score: 0 }, homeTeam: { teamTricode: g.home, score: 0 } })) } });
  const m = req.url.match(/^\/box\/(\d{10})\.json$/);
  if (m && feed.boxes[m[1]]) return send(200, feed.boxes[m[1]]);
  send(403, { error: "AccessDenied" });
});
const nbaPort = await freePort();
await new Promise((r) => nba.listen(nbaPort, "127.0.0.1", r));
test.after(() => nba.close());

async function startServer(extra = {}) {
  const port = await freePort(); const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], { cwd: work, env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, BLA_NBA_SCOREBOARD_URL: `http://127.0.0.1:${nbaPort}/scoreboard.json`, BLA_NBA_BOX_URL: `http://127.0.0.1:${nbaPort}/box/{id}.json`, BLA_BLT_NO_CACHE: "1", BLA_BLT_NO_TIMER: "1", ...extra }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("server did not start")), 15000); child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } }); child.once("exit", (c) => rej(new Error("server exited " + c))); });
  const login = async (user) => { const r = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ username: user, password: PW }) }); assert.equal(r.status, 200); return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); };
  const api = async (cookie, path, method = "GET", body) => { const r = await fetch(origin + "/api/" + path, { method, headers: { cookie, origin, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  const raw = (path, init) => fetch(origin + path, init);
  return { login, api, raw, stop };
}
const leg = (player, market, lineNum, odds, game, side = "over") => ({ player, market, lineNum, odds, game, side });
const POD = leg("Brandin Podziemski", "PTS", 9.5, 1.18, "GSW @ NOP"), GIA = leg("Giannis Antetokounmpo", "2PM", 8.5, 1.3, "MIA @ IND");

const ZIO = leg("Zion Williamson", "PTS", 19.5, 1.9, "GSW @ NOP"), SIA = leg("Pascal Siakam", "REB", 6, 2, "MIA @ IND");

test("play rules stay off until an admin switches them on", async () => {
  resetFeed();
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 1000 });
    await s.api(me, "blt/open", "POST", {});
    const v = (await s.api(me, "blt")).json;
    assert.equal(v.rules.enabled, false); assert.equal(v.limits.maxLegs, 8);
    const r = await s.api(me, "blt/slips", "POST", { mode: "multi", stake: 100, legs: [POD, GIA, ZIO] });
    assert.equal(r.status, 201, "existing behaviour unchanged while off");
  } finally { await s.stop(); }
});

test("BLA_PLAY_RULES=on switches the rules on with no admin step, and an admin can still turn them off", async () => {
  resetFeed();
  const s = await startServer({ BLA_PLAY_RULES: "on" });
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 1000 });
    await s.api(me, "blt/open", "POST", { playPct: 2 });
    let v = (await s.api(me, "blt")).json;
    assert.equal(v.rules.enabled, true); assert.equal(v.limits.maxLegs, 2);
    assert.equal((await s.api(me, "blt/slips", "POST", { mode: "multi", stake: 10, legs: [POD, GIA, ZIO] })).status, 400);
    await s.api(boss, "blt/admin/config", "PUT", { playRules: false });
    v = (await s.api(me, "blt")).json;
    assert.equal(v.rules.enabled, false);
  } finally { await s.stop(); }
});

test("play rules: legs, entry size, bracket, daily slips and daily limit", async (t) => {
  resetFeed();
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    const view = async () => (await s.api(me, "blt")).json;
    await t.test("admin switches the rules on and it is audited", async () => {
      assert.equal((await s.api(me, "blt/admin/config", "PUT", { playRules: true })).status, 403);
      const r = await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 1000, playRules: true });
      assert.equal(r.status, 200); assert.equal(r.json.config.playRules, true);
      assert.ok((await s.api(boss, "admin/edits")).json.audit.some((a) => a.action === "blt.config" && /play rules true/.test(a.detail || a.summary || JSON.stringify(a))));
    });
    await t.test("an entry size must be chosen before any slip", async () => {
      assert.equal((await s.api(me, "blt/open", "POST", { playPct: 9 })).status, 400);
      assert.equal((await s.api(me, "blt/open", "POST", {})).status, 201);
      const r = await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 5, legs: [POD] });
      assert.equal(r.status, 409); assert.match(r.json.error, /Choose your entry size/);
      for (const bad of [0, 6, 2.5, "x"]) assert.equal((await s.api(me, "blt/play-pct", "PUT", { pct: bad })).status, 400, String(bad));
      const ok = await s.api(me, "blt/play-pct", "PUT", { pct: 5 });
      assert.equal(ok.status, 200); assert.equal(ok.json.choice, 5);
    });
    await t.test("exactly 1,000 Coins is the 2% bracket: max stake 20, daily limit 40", async () => {
      const v = await view();
      assert.equal(v.rules.enabled, true); assert.equal(v.limits.maxLegs, 2);
      assert.deepEqual([v.rules.today.opening, v.rules.today.bracketPct, v.rules.today.effectivePct, v.rules.today.maxStake, v.rules.today.limit, v.rules.today.maxSlips], [1000, 2, 2, 20, 40, 2]);
    });
    await t.test("refused slips change nothing", async () => {
      const bad = [
        [{ mode: "multi", stake: 10, legs: [POD, GIA, ZIO] }, 400, /1 or 2 legs/],
        [{ mode: "singles", stake: 21, legs: [POD] }, 409, /max stake today is 20\.00/],
        [{ mode: "singles", stake: 5, legs: [POD, GIA, ZIO] }, 409, /2 slips per day/],
      ];
      for (const [b, code, re] of bad) { const r = await s.api(me, "blt/slips", "POST", b); assert.equal(r.status, code, JSON.stringify(b)); assert.match(r.json.error, re); }
      assert.equal((await view()).account.balance, 1000);
    });
    await t.test("a two-leg slip counts as one slip; the third slip of the day is refused", async () => {
      const a = await s.api(me, "blt/slips", "POST", { mode: "multi", stake: 20, legs: [POD, GIA] });
      assert.equal(a.status, 201, JSON.stringify(a.json)); assert.equal(a.json.placed[0].kind, "parlay");
      assert.equal((await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 20, legs: [ZIO] })).status, 201);
      const c = await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 1, legs: [SIA] });
      assert.equal(c.status, 409); assert.match(c.json.error, /0 left today/);
      const v = await view();
      assert.deepEqual([v.rules.today.used, v.rules.today.left, v.rules.today.slips, v.account.balance], [40, 0, 2, 960]);
    });
    await t.test("a win settled today does not refill today's limit", async () => {
      finalBox("0022600101", [{ home: false, p: P("Brandin Podziemski", { points: 14 }) }, { home: true, p: P("Zion Williamson", { points: 25 }) }]);
      await s.api(boss, "blt/admin/settle", "POST", {});
      const v = await view();
      assert.ok(v.account.balance > 960, "the win paid out");
      assert.deepEqual([v.rules.today.opening, v.rules.today.limit, v.rules.today.left], [1000, 40, 0]);
    });
    await t.test("a changed entry size starts on the next play day", async () => {
      const r = await s.api(me, "blt/play-pct", "PUT", { pct: 1 });
      assert.equal(r.status, 200); assert.equal(r.json.choice, 5); assert.equal(r.json.nextChoice.pct, 1);
      assert.ok(r.json.starts > (await view()).rules.today.day);
      assert.equal((await view()).rules.today.effectivePct, 2);
    });
    await t.test("Tiffany_AI's admin slips are not member entries", async () => {
      await s.api(boss, "blt/admin/ai-open", "POST", {});
      resetFeed();
      const r = await s.api(boss, "blt/admin/ai-slip", "POST", { mode: "multi", stake: 50, legs: [POD, GIA, ZIO] });
      assert.notEqual(r.status, 409); assert.ok(r.status !== 400 || !/1 or 2 legs/.test(r.json.error));
    });
  } finally { await s.stop(); }
});

for (const [start, pick, bracket, maxStake, limit] of [[500, 5, 1, 5, 10], [10000, 5, 3, 300, 500], [12000, 5, 5, 600, 600], [12000, 2, 5, 240, 480]]) {
  test(`opening ${start} with ${pick}% chosen: ${bracket}% bracket, max stake ${maxStake}, daily limit ${limit}`, async () => {
    resetFeed();
    const s = await startServer();
    try {
      const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
      await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: start, playRules: true });
      assert.equal((await s.api(me, "blt/open", "POST", { playPct: pick })).status, 201);
      const today = (await s.api(me, "blt")).json.rules.today;
      assert.deepEqual([today.bracketPct, today.effectivePct, today.maxStake, today.limit], [bracket, Math.min(pick, bracket), maxStake, limit]);
      assert.equal((await s.api(me, "blt/slips", "POST", { mode: "singles", stake: maxStake, legs: [POD] })).status, 201);
      const second = await s.api(me, "blt/slips", "POST", { mode: "singles", stake: maxStake, legs: [GIA] });
      if (limit >= 2 * maxStake) assert.equal(second.status, 201);
      else { assert.equal(second.status, 409); assert.match(second.json.error, /over today's limit/); }
    } finally { await s.stop(); }
  });
}

test("ladder entries are paid from Coins, cash out after 4 wins pays the full total, and the house ledger tracks it", async () => {
  resetFeed();
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 1000 });
    assert.equal((await s.api(me, "blt/open", "POST", {})).status, 201);
    const bossId = (await s.api(boss, "me")).json.id;
    await s.api(boss, "ladder/personal", "POST", { action: "start", stakePct: 1 });
    const join = await s.api(me, "ladder/follow", "POST", { target: bossId, coins: 10 });
    assert.equal(join.status, 200, JSON.stringify(join.json));
    assert.equal(join.json.entryPaid, true);
    assert.equal((await s.api(me, "blt")).json.account.balance, 990);
    assert.equal((await s.api(me, "ladder/follow", "POST", { action: "cashout" })).status, 409);
    for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 5)), await s.api(boss, "ladder/personal", "POST", { action: "record", result: "WON", odds: 1.5 });
    const view = (await s.api(me, "ladder/follow")).json;
    assert.equal(view.wins, 4);
    assert.equal(view.canCashOut, true);
    assert.equal(view.cashoutAmount, 50.63);
    assert.equal(view.crowns.onLevel, 5);
    assert.equal(view.crowns.pending, 0);
    const out = await s.api(me, "ladder/follow", "POST", { action: "cashout" });
    assert.equal(out.status, 200, JSON.stringify(out.json));
    assert.equal(out.json.paid, 50.63);
    assert.equal((await s.api(me, "blt")).json.account.balance, 1040.63);
    assert.equal((await s.api(me, "ladder/follow", "POST", { action: "cashout" })).status, 409);
    assert.equal((await s.api(me, "ladder/house")).status, 403);
    const house = (await s.api(boss, "ladder/house")).json;
    assert.equal(house.unlimited, true);
    assert.equal(house.entriesIn, 10);
    assert.equal(house.paidOut, 50.63);
    assert.equal(house.cashouts, 1);
  } finally { await s.stop(); }
});

test("crowns match the level from Level 7 and are kept only by finishing Level 10", async () => {
  resetFeed();
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    const bossId = (await s.api(boss, "me")).json.id;
    await s.api(boss, "ladder/personal", "POST", { action: "start", stakePct: 1 });
    assert.equal((await s.api(me, "ladder/follow", "POST", { target: bossId, coins: 10 })).status, 200);
    const seen = [];
    for (let i = 0; i < 10; i++) {
      await new Promise((r) => setTimeout(r, 5));
      await s.api(boss, "ladder/personal", "POST", { action: "record", result: "WON", odds: 1.5 });
      seen.push((await s.api(me, "ladder/follow")).json.crowns);
    }
    assert.deepEqual(seen.slice(0, 9).map((c) => c.pending), [0, 0, 0, 0, 0, 7, 8, 9, 10].map((n, i) => (i === 8 ? 10 : n)));
    assert.equal(seen[9].awarded, true);
    assert.equal(seen[9].total, 20);
    assert.equal((await s.api(me, "ladder/follow")).json.crowns.total, 20, "crowns are awarded once");
  } finally { await s.stop(); }
});

test("My Coins: the ledger opens with the member's chosen Coins, and one balance is shown everywhere", async () => {
  resetFeed();
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), other = await s.login("pilot@example.com"), boss = await s.login("boss@example.com");
    await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 500 });
    const before = (await s.api(me, "account/my-coins")).json;
    assert.deepEqual([before.linked, before.chosen, before.balance, before.maxCoins], [false, false, 500, 10000]);
    assert.equal((await s.api(me, "settings", "PUT", { startBankroll: 4000 })).status, 200);
    let mine = (await s.api(me, "account/my-coins")).json;
    assert.deepEqual([mine.linked, mine.chosen, mine.balance, mine.started, mine.inPlay], [true, true, 4000, 4000, 0]);
    assert.equal((await s.api(me, "blt")).json.account.balance, 4000);
    assert.equal((await s.api(me, "settings", "PUT", { startBankroll: 9000 })).status, 409, "chosen once");
    const bossId = (await s.api(boss, "me")).json.id;
    await s.api(boss, "ladder/personal", "POST", { action: "start", stakePct: 1 });
    assert.equal((await s.api(me, "ladder/follow", "POST", { target: bossId, coins: 50 })).json.entryPaid, true);
    mine = (await s.api(me, "account/my-coins")).json;
    assert.deepEqual([mine.balance, mine.inPlay, mine.recent[0].type], [3950, 50, "stake"]);
    assert.equal((await s.api(me, "home")).json.sizing.bankroll, 3950, "the shown balance is the ledger balance");
    // A member who never chose starts on the default 500, and joining a ladder now costs Coins.
    const join = await s.api(other, "ladder/follow", "POST", { target: bossId, coins: 10 });
    assert.equal(join.json.entryPaid, true);
    assert.equal((await s.api(other, "account/my-coins")).json.balance, 490);
  } finally { await s.stop(); }
});

test("opting in again: hidden switch, only after losing everything, one payment once, never a membership", async () => {
  resetFeed();
  const SECRET = "test-hook", PLAN = "plan_testoptin";
  const { createHmac } = await import("node:crypto");
  const s = await startServer({ WHOP_WEBHOOK_SECRET: SECRET, WHOP_TOPUP_PLAN_ID: PLAN, CK_COIN_TOPUP: "on" });
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    const who = (await s.api(me, "me")).json;
    await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 500 });
    assert.equal((await s.api(me, "settings", "PUT", { startBankroll: 1000 })).status, 200);
    const pay = (id) => { const raw = JSON.stringify({ type: "payment.succeeded", data: { id, plan_id: PLAN, user: { email: who.email || "tester@example.com" } } }), ts = String(Math.floor(Date.now() / 1000));
      return s.raw("/api/whop/webhook", { method: "POST", headers: { "webhook-id": "m", "webhook-timestamp": ts, "webhook-signature": "v1," + createHmac("sha256", SECRET).update("m." + ts + "." + raw).digest("base64") }, body: raw }); };
    const optIn = (coins) => s.api(me, "account/coin-topup", "POST", { coins });
    assert.equal((await pay("pay_1")).status, 200); assert.equal((await pay("pay_1")).status, 200);
    assert.equal((await optIn(500)).status, 409, "still has Coins");
    const uid = (await s.api(boss, "blt/admin")).json.accounts[0].uid;
    assert.equal((await s.api(boss, "blt/admin/adjust", "POST", { uid, amount: -1000, reason: "test: lost it all" })).status < 300, true);
    assert.equal((await optIn(10001)).status, 400);
    assert.equal((await optIn(800)).status, 200);
    assert.equal((await s.api(me, "account/my-coins")).json.balance, 800);
    assert.equal((await optIn(800)).status, 409, "no stacking");
    assert.equal((await s.api(boss, "blt/admin/adjust", "POST", { uid, amount: -800, reason: "test: lost it all" })).status < 300, true);
    assert.equal((await optIn(800)).status, 402, "a payment works once");
  } finally { await s.stop(); }
});
