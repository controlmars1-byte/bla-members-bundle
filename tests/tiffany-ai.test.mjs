// Tiffany_AI bookmaker and competitor (Prompts 2 and 4).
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
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-blt-"));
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
  return { login, api, stop };
}
test("Tiffany_AI runs a capped book and competes under member rules", async (t) => {
  resetFeed();
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 1000 });
    await s.api(me, "blt/open", "POST", {});
    const mk = { player: "Brandin Podziemski", market: "PTS", side: "over", lineNum: 9.5, odds: 1.8, game: "GSW @ NOP" };
    let id;
    await t.test("markets need a price source and a liability cap, admins only", async () => {
      assert.equal((await s.api(me, "blt/admin/market", "POST", { ...mk, source: "EXAMPLE book 1pm", maxLiability: 20 })).status, 403);
      assert.equal((await s.api(boss, "blt/admin/market", "POST", { ...mk, maxLiability: 20 })).status, 400);
      assert.equal((await s.api(boss, "blt/admin/market", "POST", { ...mk, source: "EXAMPLE book 1pm" })).status, 400);
      assert.equal((await s.api(boss, "blt/admin/market", "POST", { ...mk, game: "BOS @ NYK", source: "EXAMPLE", maxLiability: 20 })).status, 400, "started game");
      const r = await s.api(boss, "blt/admin/market", "POST", { ...mk, source: "EXAMPLE book 1pm", maxLiability: 20 });
      assert.equal(r.status, 201); id = r.json.market.id;
      assert.equal((await s.api(me, "blt")).json.offers[0].id, id);
    });
    await t.test("members get the market's price, not their own", async () => {
      const r = await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 10, legs: [{ marketId: id, odds: 9.99 }] });
      assert.equal(r.status, 201); assert.equal(r.json.placed[0].odds, 1.8); assert.equal(r.json.placed[0].potential, 18);
    });
    await t.test("the liability cap stops the book over-reaching", async () => {
      const big = await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 20, legs: [{ marketId: id }] });
      assert.equal(big.status, 409); assert.match(big.json.error, /book is full/);
      assert.equal((await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 15, legs: [{ marketId: id }] })).status, 201, "8 + 12 = 20, at the cap");
    });
    await t.test("Tiffany_AI has her own account and plays by the same rules", async () => {
      assert.equal((await s.api(me, "blt/admin/ai-slip", "POST", { mode: "singles", stake: 5, legs: [mk] })).status, 403);
      assert.equal((await s.api(boss, "blt/admin/ai-slip", "POST", { mode: "singles", stake: 5, legs: [mk] })).status, 409, "account first");
      assert.equal((await s.api(boss, "blt/admin/ai-open", "POST", {})).status, 201);
      assert.equal((await s.api(boss, "blt/admin/ai-slip", "POST", { mode: "singles", stake: 50, legs: [{ ...mk, game: "BOS @ NYK" }] })).status, 400, "tip-off lock applies to her too");
      assert.equal((await s.api(boss, "blt/admin/ai-slip", "POST", { mode: "singles", stake: 50, legs: [{ ...mk, odds: 1.9 }] })).status, 201);
      const book = (await s.api(boss, "blt/admin/book")).json;
      assert.equal(book.ai.balance, 950); assert.equal(book.markets[0].liability, 20, "her own bet is not the book's"); assert.equal(book.markets[0].stakes, 25);
    });
    await t.test("after the final: Tiffany_AI ranks with an AI label and the book reports its result", async () => {
      finalBox("0022600101", [{ home: false, p: P("Brandin Podziemski", { points: 7 }) }]);
      await s.api(boss, "blt/admin/settle", "POST", {});
      const book = (await s.api(boss, "blt/admin/book")).json;
      assert.equal(book.markets[0].house, 25, "both member stakes kept by the book"); assert.equal(book.markets[0].liability, 0);
      const board = (await s.api(me, "blt/board?period=all")).json;
      const ai = board.rows.find((r) => r.name === "Tiffany_AI");
      assert.ok(ai && ai.ai); assert.equal(ai.net, -50);
      assert.equal((await s.api(boss, "blt/admin/market-close", "POST", { id })).status, 200);
      resetFeed();
      assert.equal((await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 1, legs: [{ marketId: id }] })).status, 409, "closed market");
    });
  } finally { await s.stop(); }
});
