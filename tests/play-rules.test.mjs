// Play rules: 1-2 legs, 2 slips a play day, and 1-5% of the CURRENT balance per slip (owner decision 24 Dec 2026).
// Local only: throwaway test accounts, a fake NBA feed and EXAMPLE players on a copy of server.mjs.
// Run: node --test tests/bl-tokens.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, existsSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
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
// Pro Bettor reads the published slate. Here it is a small EXAMPLE slate in a file, so a test can change a price.
const slateLine = "async function getCkSlateService() {\n", slateFile = join(work, "slate.json");
assert.equal(src.split(slateLine).length, 2, "slate service not found");
writeFileSync(join(work, "server.mjs"), src.replace(roleLine, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,')
  .replace(slateLine, slateLine + `  return { buildSlate: async () => ({ props: JSON.parse((await import("node:fs")).readFileSync(${JSON.stringify(slateFile)}, "utf8")) }) };\n`));
if (existsSync(join(ROOT, "member-ladder-game.mjs"))) symlinkSync(join(ROOT, "member-ladder-game.mjs"), join(work, "member-ladder-game.mjs"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
symlinkSync(join(ROOT, "my-bets.mjs"), join(work, "my-bets.mjs"));
const env0 = { DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"), SESSION_SECRET: randomBytes(36).toString("base64url"),
  TEST_MEMBER_USER: "tester@example.com", TEST_MEMBER_PASSWORD_HASH: hash(PW), TEST_MEMBER_USER_2: "boss@example.com", TEST_MEMBER_PASSWORD_HASH_2: hash(PW),
  TEST_MEMBER_USER_3: "pilot@example.com", TEST_MEMBER_PASSWORD_HASH_3: hash(PW), TEST_COMMUNITY_USER: "free@example.com", TEST_COMMUNITY_PASSWORD_HASH: hash(PW) };
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

// ---- a fake NBA feed: today's scoreboard and box scores, all EXAMPLE data ----
const H = 36e5, iso = (ms) => new Date(ms).toISOString();
const NY = "America/New_York";
const nyYmd = (ms) => new Intl.DateTimeFormat("en-CA", { timeZone: NY, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
// Convert an America/New_York wall time to UTC so fake tips stay on one US day.
function nyWallUtc(ymd, hour, minute = 0) {
  const want = `${ymd}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`;
  let guess = Date.parse(want + "Z");
  for (let i = 0; i < 3; i++) {
    const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: NY, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
    guess += Date.parse(want + "Z") - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
  }
  return guess;
}
const feed = { games: {}, boxes: {} };
function resetFeed() {
  const t = Date.now();
  feed.espn = null; feed.espnBox = null;
  // Pro Bettor caps slips by games on the pick's US day. Keep both open games on one
  // America/New_York date so a run near Eastern midnight still has two slips.
  let slateDay = nyYmd(t);
  if (nyWallUtc(slateDay, 19) < t + 2 * H) slateDay = nyYmd(t + 24 * H);
  feed.games = {
    "0022600101": { away: "GSW", home: "NOP", status: 1, tip: iso(nyWallUtc(slateDay, 20)) },
    "0022600102": { away: "MIA", home: "IND", status: 1, tip: iso(nyWallUtc(slateDay, 19)) },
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
  if (req.url.startsWith("/espn.json")) return send(200, { events: feed.espn || [] });
  if (req.url.startsWith("/espnbox/")) return feed.espnBox ? send(200, feed.espnBox) : send(404, {});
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
  const child = spawn(process.execPath, ["server.mjs"], { cwd: work, env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, BLA_NBA_SCOREBOARD_URL: `http://127.0.0.1:${nbaPort}/scoreboard.json`, BLA_ESPN_SCOREBOARD_URL: `http://127.0.0.1:${nbaPort}/espn.json?d={dates}`, BLA_ESPN_BOX_URL: `http://127.0.0.1:${nbaPort}/espnbox/{id}`, BLA_NBA_BOX_URL: `http://127.0.0.1:${nbaPort}/box/{id}.json`, BLA_BLT_NO_CACHE: "1", BLA_BLT_NO_TIMER: "1", ...extra }, stdio: ["ignore", "pipe", "pipe"] });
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

test("play rules: legs, entry size, current balance and daily slips", async (t) => {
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
      assert.equal(r.status, 409); assert.match(r.json.error, /Choose your bankroll %/);
      for (const bad of [0, 6, 2.5, "x"]) assert.equal((await s.api(me, "blt/play-pct", "PUT", { pct: bad })).status, 400, String(bad));
      const ok = await s.api(me, "blt/play-pct", "PUT", { pct: 5 });
      assert.equal(ok.status, 200); assert.equal(ok.json.choice, 5);
    });
    await t.test("5% of 1,000 Coins is a 50 Coin stake, with no balance bracket or daily total", async () => {
      const v = await view();
      assert.equal(v.rules.enabled, true); assert.equal(v.limits.maxLegs, 2);
      assert.deepEqual([v.rules.today.balance, v.rules.today.effectivePct, v.rules.today.maxStake, v.rules.today.maxSlips], [1000, 5, 50, 2]);
    });
    await t.test("refused slips change nothing", async () => {
      const bad = [
        [{ mode: "multi", stake: 10, legs: [POD, GIA, ZIO] }, 400, /1 or 2 legs/],
        [{ mode: "singles", stake: 51, legs: [POD] }, 409, /max stake right now is 50\.00/],
        [{ mode: "singles", stake: 50, legs: [POD, GIA] }, 409, /max stake on slip 2 is 47\.50/],
        [{ mode: "singles", stake: 5, legs: [POD, GIA, ZIO] }, 409, /2 slips per day/],
      ];
      for (const [b, code, re] of bad) { const r = await s.api(me, "blt/slips", "POST", b); assert.equal(r.status, code, JSON.stringify(b)); assert.match(r.json.error, re); }
      assert.equal((await view()).account.balance, 1000);
    });
    await t.test("a two-leg slip counts as one slip; the third slip of the day is refused", async () => {
      const a = await s.api(me, "blt/slips", "POST", { mode: "multi", stake: 50, legs: [POD, GIA] });
      assert.equal(a.status, 201, JSON.stringify(a.json)); assert.equal(a.json.placed[0].kind, "parlay");
      const over = await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 50, legs: [ZIO] });
      assert.equal(over.status, 409, "recalculated after the first slip"); assert.match(over.json.error, /47\.50/);
      assert.equal((await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 47.5, legs: [ZIO] })).status, 201);
      const c = await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 1, legs: [SIA] });
      assert.equal(c.status, 409); assert.match(c.json.error, /0 left today/);
      const v = await view();
      assert.deepEqual([v.rules.today.used, v.rules.today.slips, v.account.balance], [97.5, 2, 902.5]);
    });
    await t.test("winnings compound into the next stake, and don't add slips", async () => {
      finalBox("0022600101", [{ home: false, p: P("Brandin Podziemski", { points: 14 }) }, { home: true, p: P("Zion Williamson", { points: 25 }) }]);
      await s.api(boss, "blt/admin/settle", "POST", {});
      const v = await view();
      assert.equal(v.account.balance, 992.75, "47.50 at 1.90 paid 90.25");
      assert.deepEqual([v.rules.today.balance, v.rules.today.maxStake, v.rules.today.slips], [992.75, 49.63, 2]);
    });
    await t.test("a changed entry size starts on the next play day", async () => {
      const r = await s.api(me, "blt/play-pct", "PUT", { pct: 1 });
      assert.equal(r.status, 200); assert.equal(r.json.choice, 5); assert.equal(r.json.nextChoice.pct, 1);
      assert.ok(r.json.starts > (await view()).rules.today.day);
      assert.equal((await view()).rules.today.effectivePct, 5);
    });
    await t.test("Tiffany_AI's admin slips are not member entries", async () => {
      await s.api(boss, "blt/admin/ai-open", "POST", {});
      resetFeed();
      const r = await s.api(boss, "blt/admin/ai-slip", "POST", { mode: "multi", stake: 50, legs: [POD, GIA, ZIO] });
      assert.notEqual(r.status, 409); assert.ok(r.status !== 400 || !/1 or 2 legs/.test(r.json.error));
    });
  } finally { await s.stop(); }
});

test("Pro Bettor takes Coins, uses the server's price, settles itself and compounds", async () => {
  resetFeed();
  const prop = (id, player, market, line, odds, gameId, more = {}) => { const g = feed.games[gameId]; return { id, coinEligible: true, away: g.away, home: g.home, tipISO: g.tip, player, market, side: "over", line, decimalOdds: odds, ...more }; };
  const slate = [prop("zion", "Zion Williamson", "PTS", 19.5, 1.9, "0022600101"), prop("pod", "Brandin Podziemski", "PTS", 9.5, 1.5, "0022600101"), prop("old", "Pascal Siakam", "REB", 6, 2, "0022600102", { oddsStale: true }), prop("late", "Example Late", "PTS", 6, 2, "0022600103"), prop("gia", "Giannis Antetokounmpo", "PTS", 20.5, 2, "0022600102")];
  writeFileSync(slateFile, JSON.stringify(slate));
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com"), free = await s.login("free@example.com");
    const pro = (id, key, more = {}) => s.api(me, "account/pro-pick", "POST", { id, idempotencyKey: key, units: 1, ...more });
    const coins = async () => (await s.api(me, "account/my-coins")).json;
    assert.equal((await coins()).pro, false, "the ledger is not open yet");
    await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 500, playRules: true });
    assert.equal((await s.api(free, "account/pro-pick", "POST", { id: "zion", idempotencyKey: "key-free-1" })).status, 403);
    await s.api(me, "settings", "PUT", { startBankroll: 1000 });
    await s.api(me, "account/stake-cap", "PUT", { maxStakePct: 5 });
    assert.equal((await coins()).pro, true);
    for (const [id, more, code] of [["nope", {}, 409], ["old", {}, 409], ["late", {}, 409], ["zion", { odds: 5 }, 409], ["zion", { units: 1.1 }, 409], ["zion", { units: -1 }, 400]]) assert.equal((await pro(id, "key-refused", more)).status, code, id + JSON.stringify(more));
    assert.equal((await coins()).balance, 1000, "refused picks change nothing");

    await s.api(boss, "settings", "PUT", { startBankroll: 1000 });
    const own = await s.api(boss, "account/pro-pick", "POST", { id: "pod", idempotencyKey: "key-owner-01", units: 1 });
    assert.equal(own.status, 201, JSON.stringify(own.json));
    assert.deepEqual((await s.api(boss, "account/my-bets")).json.mine.map((r) => [r.id, r.type, r.status]), [[own.json.receiptId, "Single", "PENDING"]], "the owner's admin login sees its own bets");
    const x = await pro("gia", "key-cancel1");
    assert.deepEqual([x.status, x.json.balance, x.json.slipsLeft], [201, 950, 1]);
    assert.deepEqual((await s.api(me, "account/my-bets")).json.mine.map((r) => [r.id, r.canCancel]), [[x.json.receiptId, true]]);
    const off = await s.api(me, "account/cancel-bet", "POST", { id: x.json.receiptId });
    assert.deepEqual([off.status, off.json.refunded, (await coins()).balance], [200, 50, 1000], "a cancelled bet hands its stake back once");
    assert.equal((await s.api(me, "account/cancel-bet", "POST", { id: x.json.receiptId })).status, 409);
    assert.equal((await coins()).balance, 1000);
    assert.equal((await s.api(me, "account/my-bets")).json.done[0].cancelled, true);

    const a = await pro("zion", "key-000001", { odds: 1.9, stake: 1, line: 0.5 });
    assert.equal(a.status, 201, JSON.stringify(a.json));
    assert.deepEqual([a.json.acknowledgedDebitCoins, a.json.balance, a.json.nextStake, a.json.pick.odds, a.json.pick.line, a.json.slipsLeft], [50, 950, 47.5, 1.9, 19.5, 1]);
    const again = await pro("zion", "key-000001");
    assert.deepEqual([again.status, again.json.receiptId, again.json.replay, (await coins()).balance], [200, a.json.receiptId, true, 950], "a retry never charges twice");
    assert.equal((await pro("pod", "key-000001")).status, 409, "a key belongs to one pick");
    assert.equal((await pro("zion", "key-000002")).status, 409, "the same pick can't be open twice");
    assert.equal((await s.api(me, "props/picks/settle", "POST", { id: a.json.receiptId, result: "WON" })).status, 409, "a member can't grade it");
    const [b, c] = await Promise.all([pro("pod", "key-000003"), pro("gia", "key-000004")]);
    assert.deepEqual([b.status, c.status].sort(), [201, 409], "two at once still can't pass the daily limit");
    assert.equal((await coins()).balance, 902.5);

    finalBox("0022600101", [{ home: true, p: P("Zion Williamson", { points: 25 }) }, { home: false, p: P("Brandin Podziemski", { points: 4 }) }]);
    finalBox("0022600102", [{ home: true, p: P("Giannis Antetokounmpo", { points: 4 }) }]);
    await s.api(boss, "blt/admin/settle", "POST", {}); await s.api(boss, "blt/admin/settle", "POST", {});
    assert.equal((await coins()).balance, 997.5, "50 at 1.90 pays 95, once");
    const picks = (await s.api(me, "props/picks")).json.picks;
    assert.deepEqual(picks.filter((p) => p.result !== "VOID").map((p) => [p.auto, p.result]), [[true, "WON"], [true, "LOST"]]);
    assert.equal((await s.api(me, "blt")).json.rules.today.maxStake, 49.87, "5% of the new balance");
  } finally { await s.stop(); }
});

test("tomorrow's live board: a regular line, and two ALT lines on Pro and on the ladder, save and settle from ESPN", async () => {
  resetFeed(); feed.games = {};
  const tip = iso(Date.now() + 3 * H), ev = (state, name) => ({ id: "401909097", date: tip.slice(0, 16) + "Z", status: { type: { state, name } }, competitions: [{ competitors: [{ homeAway: "home", team: { abbreviation: "NY" } }, { homeAway: "away", team: { abbreviation: "SA" } }] }] });
  feed.espn = [ev("pre", "STATUS_SCHEDULED")];
  const tipISO = iso(Date.parse(tip.slice(0, 16) + "Z"));
  const row = (id, pid, player, market, line, odds, alt, price) => ({ id, coinEligible: false, espnGameId: "401909097", espnPlayerId: pid, bookmaker: "DraftKings", away: "SAS", home: "NYK", tipISO, player, market, side: "over", line, decimalOdds: odds, queenAltLine: { line: alt, side: "over", decimalOdds: price } });
  writeFileSync(slateFile, JSON.stringify([row("e1", "11", "Example One", "PTS", 19.5, 1.9, 15.5, 1.4), row("e2", "12", "Example Two", "REB", 7.5, 1.8, 5.5, 1.5), row("e3", "13", "Example Three", "AST", 5.5, 1.8, 3.5, 1.5), { ...row("e4", "14", "Example Four", "PTS", 5.5, 1.8, 3.5, 1.5), bookmaker: null }]));
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 500, playRules: true });
    await s.api(me, "settings", "PUT", { startBankroll: 1000 });
    await s.api(me, "account/stake-cap", "PUT", { maxStakePct: 2 });
    let n = 0; const pro = (more) => s.api(me, "account/pro-pick", "POST", { idempotencyKey: "key-espn-" + n++, units: 1, ...more });
    const coins = async () => (await s.api(me, "account/my-coins")).json.balance;
    const pair = ["e1::alt-15.5", "e2::alt-5.5"];
    for (const [more, code] of [[{ id: "e1::alt-15.5" }, 400], [{ ids: ["e1", "e2::alt-5.5"] }, 400], [{ ids: ["e1::alt-15.5", "e1::alt-15.5"] }, 400], [{ ids: ["e1::alt-14.5", "e2::alt-5.5"] }, 409], [{ ids: ["e1::alt-", "e2::alt-5.5"] }, 409], [{ id: "e4" }, 409], [{ ids: pair, units: 2.5 }, 400], [{ id: "e1", units: 2.1 }, 400], [{ ids: pair, odds: 9 }, 409]]) { const r = await pro(more); assert.equal(r.status, code, JSON.stringify([more, r.json])); }
    assert.equal(await coins(), 1000, "refused picks change nothing");
    const pal = await s.login("pilot@example.com"), meId = (await s.api(me, "me")).json.id;
    const copying = await s.api(pal, "ladder/follow", "POST", { action: "copy-member", target: meId });
    assert.equal(copying.status, 200, JSON.stringify(copying.json));
    const a = await pro({ ids: pair, units: 2, odds: 2.1 });
    assert.equal(a.status, 201, JSON.stringify(a.json));
    assert.deepEqual([a.json.acknowledgedDebitCoins, a.json.balance, a.json.pick.odds, a.json.pick.kind, a.json.pick.legs.map((l) => l.line)], [40, 960, 2.1, "parlay", [15.5, 5.5]]);
    const palBets = async () => (await s.api(pal, "account/my-bets")).json;
    const seen = await palBets();
    assert.deepEqual(seen.copy.map((r) => [r.kind, r.status, r.legs.length, r.stake, r.pnl, !!r.canCancel]), [["Parlay", "PENDING", 2, null, null, false]], "a copied member's parlay lands in Copy Bets without their stake");
    assert.equal(seen.mine.length, 0, "it never mixes into My Bets");
    assert.equal(seen.copying.what, "both");
    const pings = async () => (await s.api(pal, "notifications")).json.items.filter((x) => x.copied && /placed a bet\. Check your Copy Bets: Example One .* \+ Example Two/.test(x.title));
    const grok = async () => (await s.api(pal, "bot/alerts")).json.alerts.filter((x) => x.source === meId);
    const choose = (what) => s.api(pal, "ladder/follow", "POST", { action: "copy-what", what });
    assert.equal((await pings()).length, 1, "a copied parlay sends one alert"); assert.equal((await pings())[0].unread, true); assert.doesNotMatch((await pings())[0].title, /@/);
    assert.deepEqual((await grok()).map((x) => [x.kind, x.legs.length, x.stake]), [["parlay", 2, null]], "the member's AI sees the same bet, never the stake");
    const state = async () => (await s.api(pal, "ladder/follow?mode=member-copy")).json;
    assert.deepEqual([(await state()).target, (await state()).what, typeof (await state()).targetName], [meId, "both", "string"]); assert.doesNotMatch((await state()).targetName, /@/);
    assert.equal((await choose("everything")).status, 400); assert.equal((await choose("ladder")).status, 200);
    assert.deepEqual([(await palBets()).copy.length, (await pings()).length, (await grok()).length], [0, 0, 0], "Ladder only: no singles or parlays, and no alerts for them");
    assert.equal((await choose("pro")).status, 200); assert.equal((await palBets()).copy.length, 1); assert.equal((await pings()).length, 1);
    assert.deepEqual((await s.api(me, "account/my-bets")).json.mine.map((r) => r.type), ["Parlay"]);
    const lad = (b) => s.api(me, "ladder/personal", "POST", { mode: "member-game", ...b });
    assert.equal((await lad({ action: "start", startCoins: 100 })).status, 200);
    assert.equal((await lad({ action: "picks", ids: ["e1::alt-15.5"], shared: true })).status, 409, "a lone ALT is refused");
    const l = await lad({ action: "picks", ids: ["e1::alt-15.5", "e3::alt-3.5"], shared: true });
    assert.equal(l.status, 200, JSON.stringify(l.json));
    assert.deepEqual([l.json.run.pick.odds, l.json.run.pick.legs.map((x) => x.lineNum)], [2.1, [15.5, 3.5]]);
    const kinds = async () => (await palBets()).copy.map((r) => r.kind).sort();
    assert.deepEqual(await kinds(), ["Parlay"], "Pro Bettor only: the ladder pick stays out"); assert.equal((await grok()).some((x) => x.kind === "ladder"), false);
    await choose("ladder"); assert.deepEqual(await kinds(), ["Ladder"]);
    await choose("both"); assert.deepEqual(await kinds(), ["Ladder", "Parlay"]);

    const keys = ["minutes", "points", "fieldGoalsMade-fieldGoalsAttempted", "threePointFieldGoalsMade-threePointFieldGoalsAttempted", "freeThrowsMade-freeThrowsAttempted", "rebounds", "assists", "turnovers", "steals", "blocks"];
    const at = (id, name, pts, reb, ast, dnp) => ({ didNotPlay: !!dnp, athlete: { id, displayName: name }, stats: dnp ? [] : ["30", String(pts), "5-9", "2-4", "4-4", String(reb), String(ast), "1", "0", "0"] });
    const fill = (k) => Array.from({ length: 5 }, (_, i) => at(k + i, "Filler " + k + i, 2, 2, 2));
    const summary = (state, completed, list) => ({ header: { id: "401909097", competitions: [{ status: { type: { state, completed, name: "STATUS_FINAL" } } }] }, boxscore: { players: [{ statistics: [{ keys, athletes: list }] }, { statistics: [{ keys, athletes: fill("9") }] }] } });
    feed.espn = [ev("post", "STATUS_FINAL")];
    feed.espnBox = summary("post", true, []);
    await s.api(boss, "blt/admin/settle", "POST", {});
    assert.equal(await coins(), 860, "an empty final box settles nothing");
    feed.espnBox = summary("post", true, [...fill("8"), at("11", "Example One", 16, 1, 1), at("12", "Example Two", 0, 0, 0, true)]);
    await s.api(boss, "blt/admin/settle", "POST", {}); await s.api(boss, "blt/admin/settle", "POST", {});
    const later = await palBets();
    assert.ok(!later.copy.some((r) => r.kind === "Parlay") && later.done.some((r) => r.kind === "Parlay" && r.status === "HIT" && r.pnl === null), "it moves to Results once settled");
    assert.equal((await s.api(pal, "ladder/follow", "POST", { action: "stop-copy" })).status, 200);
    assert.deepEqual([(await state()).target, (await kinds()).length, (await pings()).length], [null, 0, 0], "cancelling stops the bets and the alerts");
    assert.equal((await choose("both")).status, 409, "nothing to change once cancelled");
    assert.equal(await coins(), 916, "one leg hit at 1.40 and one did not play: 40 pays 56, once");
  } finally { await s.stop(); }
});

test("ladder entries are paid from Coins, only settled results move them, and the house ledger tracks it", async () => {
  resetFeed();
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 1000 });
    assert.equal((await s.api(me, "blt/open", "POST", {})).status, 201);
    const bossId = (await s.api(boss, "me")).json.id;
    await s.api(boss, "ladder/personal", "POST", { action: "start", stakePct: 1 });
    const join = await s.api(me, "ladder/follow", "POST", { target: bossId, coins: 50 });
    assert.equal(join.status, 200, JSON.stringify(join.json));
    assert.equal(join.json.entryPaid, true);
    assert.equal((await s.api(me, "blt")).json.account.balance, 950);
    assert.equal((await s.api(me, "ladder/follow", "POST", { action: "cashout" })).status, 409);
    for (let i = 0; i < 4; i++) await new Promise((r) => setTimeout(r, 5)), await s.api(boss, "ladder/personal", "POST", { action: "record", result: "WON", odds: 1.5 });
    const view = (await s.api(me, "ladder/follow")).json;
    assert.deepEqual([view.wins, view.canCashOut, view.coins], [0, false, 50], "results a member types in never move Coins");
    assert.equal((await s.api(me, "ladder/follow", "POST", { action: "cashout" })).status, 409);
    assert.equal((await s.api(me, "ladder/house")).status, 403);
    assert.equal((await s.api(boss, "ladder/house")).json.entriesIn, 50);
    assert.equal((await s.api(me, "ladder/follow", "POST", { action: "unfollow" })).status, 200);
    assert.equal((await s.api(me, "blt")).json.account.balance, 1000, "leaving before any result hands the entry back");
  } finally { await s.stop(); }
});

test("crowns match the level from Level 7 and are kept only by finishing Level 10", async () => {
  resetFeed();
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    const bossId = (await s.api(boss, "me")).json.id;
    await s.api(boss, "ladder/personal", "POST", { action: "start", stakePct: 1 });
    assert.equal((await s.api(me, "ladder/follow", "POST", { target: bossId, coins: 50 })).status, 200);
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
    assert.deepEqual([mine.progress.nextPayout, mine.progress.pnl, mine.progress.strike, mine.progress.points.map((p) => p.balance)], [null, 0, null, [4000, 3950]], "My Progress reads the ledger");
    assert.equal((await s.api(me, "home")).json.sizing.bankroll, 3950, "the shown balance is the ledger balance");
    // A member who never chose starts on the default 500, and joining a ladder now costs Coins.
    const join = await s.api(other, "ladder/follow", "POST", { target: bossId, coins: 50 });
    assert.equal(join.json.entryPaid, true);
    assert.equal((await s.api(other, "account/my-coins")).json.balance, 450);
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

test("Add to bankroll: hidden until switched on, its own payment, and monthly members never go above 10,000", async () => {
  resetFeed();
  const SECRET = "test-hook", ADD = "plan_testadd", AGAIN = "plan_testagain";
  const { createHmac } = await import("node:crypto");
  for (const env of [{}, { WHOP_ADD_COINS_PLAN_ID: ADD }, { CK_COIN_ADD: "on" }]) {
    const off = await startServer({ CK_FREE_TOPUP: "off", ...env });
    try {
      const me = await off.login("tester@example.com"), mine = (await off.api(me, "account/my-coins")).json;
      assert.deepEqual([mine.add, mine.optIn], [{ enabled: false }, { enabled: false }]);
      assert.equal((await off.api(me, "account/coin-add", "POST", { coins: 100 })).status, 409);
      assert.equal((await off.raw("/membership/checkout/coins-add", { redirect: "manual" })).headers.get("location"), "/settings");
    } finally { await off.stop(); }
  }
  const s = await startServer({ WHOP_WEBHOOK_SECRET: SECRET, WHOP_ADD_COINS_PLAN_ID: ADD, CK_COIN_ADD: "on", WHOP_TOPUP_PLAN_ID: AGAIN, CK_COIN_TOPUP: "on" });
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    const who = (await s.api(me, "me")).json;
    await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 500 });
    await s.api(me, "settings", "PUT", { startBankroll: 9000 });
    const pay = (id, plan_id) => { const raw = JSON.stringify({ type: "payment.succeeded", data: { id, plan_id, user: { email: who.email || "tester@example.com" } } }), ts = String(Math.floor(Date.now() / 1000));
      return s.raw("/api/whop/webhook", { method: "POST", headers: { "webhook-id": "m", "webhook-timestamp": ts, "webhook-signature": "v1," + createHmac("sha256", SECRET).update("m." + ts + "." + raw).digest("base64") }, body: raw }); };
    const add = (coins) => s.api(me, "account/coin-add", "POST", { coins }), coins = async () => (await s.api(me, "account/my-coins")).json;
    assert.match((await s.raw("/membership/checkout/coins-add", { redirect: "manual" })).headers.get("location"), /plan_testadd/);
    await pay("pay_again", AGAIN);
    assert.equal((await add(500)).status, 402, "an opt-in payment can't be used to add");
    await pay("pay_add", ADD); await pay("pay_add", ADD);
    const before = await coins();
    assert.deepEqual([before.add.can, before.add.max, before.add.paid, before.optIn.can], [true, 1000, true, false]);
    for (const [n, code] of [[1001, 409], [99, 400], [100.5, 400]]) assert.equal((await add(n)).status, code, String(n));
    const both = await Promise.all([add(600), add(600)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], "two at once can't pass the limit");
    const after = await coins();
    assert.deepEqual([after.balance, after.started, after.add.max, after.add.paid], [9600, 9000, 400, false]);
    assert.equal((await add(100)).status, 402, "one payment, one use");
    const uid = (await s.api(boss, "blt/admin")).json.accounts[0].uid;
    await s.api(boss, "blt/admin/adjust", "POST", { uid, amount: -9600, reason: "test: lost it all" });
    const lost = await coins();
    assert.deepEqual([lost.add.can, lost.optIn.can], [false, true]);
    assert.equal((await add(100)).status, 409);
    assert.equal((await s.api(me, "account/coin-topup", "POST", { coins: 1000 })).status, 200);
    assert.equal((await coins()).balance, 1000);
  } finally { await s.stop(); }
});

test("Free top up is open to members with no payment, and monthly members never go above 10,000", async () => {
  resetFeed();
  const s = await startServer({});
  try {
    const me = await s.login("tester@example.com");
    await s.api(me, "settings", "PUT", { startBankroll: 9000 });
    const mine = async () => (await s.api(me, "account/my-coins")).json, add = (coins) => s.api(me, "account/coin-add", "POST", { coins });
    assert.deepEqual((await mine()).add, { enabled: true, free: true, can: true, max: 1000, paid: true });
    assert.equal((await add(1001)).status, 409);
    const both = await Promise.all([add(600), add(600)]);
    assert.deepEqual(both.map((r) => r.status).sort(), [200, 409], "two at once can't pass the limit");
    assert.equal((await mine()).add.max, 400);
    assert.equal((await mine()).optIn.enabled, false, "the paid opt-in stays off");
  } finally { await s.stop(); }
});
