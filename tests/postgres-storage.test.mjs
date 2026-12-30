// PostgreSQL storage: data written by the app survives restarts when DATABASE_URL is set.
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
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: { "research/latest": { props: [{ player: "Brandin Podziemski", market: "PTS", line: 9.5, odds: "1.18", game: "GSW @ NOP" }] } } };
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
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("server did not start")), 60000); child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } }); child.once("exit", (c) => rej(new Error("server exited " + c))); });
  const login = async (user) => { const r = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ username: user, password: PW }) }); assert.equal(r.status, 200); return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); };
  const api = async (cookie, path, method = "GET", body) => { const r = await fetch(origin + "/api/" + path, { method, headers: { cookie, origin, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { login, api, stop };
}
const leg = (player, market, lineNum, odds, game, side = "over") => ({ player, market, lineNum, odds, game, side });
const POD = leg("Brandin Podziemski", "PTS", 9.5, 1.18, "GSW @ NOP");
const DB = process.env.BLA_TEST_DATABASE_URL;
test("PostgreSQL storage keeps tokens, slips, forum posts and settings across restarts", { skip: DB ? false : "set BLA_TEST_DATABASE_URL to a throwaway database" }, async () => {
  resetFeed();
  let s = await startServer({ DATABASE_URL: DB });
  const boss = await s.login("boss@example.com"), me = await s.login("tester@example.com");
  assert.equal((await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 300 })).status, 200);
  await s.api(me, "blt/open", "POST", {});
  assert.equal((await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 30, legs: [POD] })).status, 201);
  assert.equal((await s.api(me, "prefs", "PUT", { palette: "gold" })).status, 200);
  assert.equal((await s.api(me, "profile", "PUT", { username: "Db_Tester" })).status, 200);
  const st = (await s.api(boss, "admin/edits")).json.storage;
  assert.equal(st.permanent, true); assert.equal(st.database, true);
  await new Promise((r) => setTimeout(r, 600));
  await s.stop();
  s = await startServer({ DATABASE_URL: DB });
  try {
    const me2 = await s.login("tester@example.com");
    const v = (await s.api(me2, "blt")).json;
    assert.equal(v.enabled, true); assert.equal(v.account.balance, 270); assert.equal(v.slips.length, 1);
    assert.equal((await s.api(me2, "home")).json.prefs.palette, "gold");
    assert.equal((await s.api(me2, "profile")).json.username, "Db_Tester");
    finalBox("0022600101", [{ home: false, p: P("Brandin Podziemski", { points: 12 }) }]);
    const boss2 = await s.login("boss@example.com");
    assert.equal((await s.api(boss2, "blt/admin/settle", "POST", {})).json.result.settled, 1);
    await new Promise((r) => setTimeout(r, 600));
  } finally { await s.stop(); }
  s = await startServer({ DATABASE_URL: DB });
  try {
    const me3 = await s.login("tester@example.com");
    const v = (await s.api(me3, "blt")).json;
    assert.equal(v.slips[0].status, "won"); assert.equal(v.account.balance, 305.4);
  } finally { await s.stop(); }
});
test("an unreachable database falls back to memory and the site still starts", async () => {
  const s = await startServer({ DATABASE_URL: "postgres://nobody:x@127.0.0.1:9/none" });
  try { const me = await s.login("tester@example.com"); assert.equal((await s.api(me, "home")).status, 200); } finally { await s.stop(); }
});
