// Middling Hub (old Prompt 6 task 1). Local only: throwaway accounts, EXAMPLE middles and a fake NBA feed on a copy of server.mjs.
// Run: node --test tests/middling-hub.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import http from "node:http";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PW = "local-test-only", TESTER = "whop:user_BLATESTER1", PILOT = "whop:user_BLAMEMBER3";
const b64u = (b) => Buffer.from(b).toString("base64url");
const hash = (pw) => { const salt = randomBytes(16); return `pbkdf2-sha256$100000$${b64u(salt)}$${b64u(pbkdf2Sync(pw, salt, 100000, 32, "sha256"))}`; };
const entry = (trackId, date) => ({ trackId, label: `EXAMPLE slip ${trackId}`, legs: [], date, stake: 10, odds: 1.9, result: "WON", pnl: 9, settledAt: `${date}T12:00:00.000Z`, settledBy: "manual", source: "manual", createdAt: `${date}T01:00:00.000Z` });
const member = (id, email, entries) => ({ id, email, settings: { startBankroll: 500, startDate: "2026-12-01", unitPct: 0.02, currency: "USD" }, entries, createdAt: "2026-11-01T00:00:00.000Z" });
const ver = (...ids) => Object.fromEntries(ids.map((id) => [id, { by: "seed@example.com", at: "2026-12-06T00:00:00.000Z" }]));
const days = Array.from({ length: 9 }, (_, i) => `2026-11-${String(20 + i).padStart(2, "0")}`);
// Two seeded members with strong settled records (EXAMPLE data), so the Top 3 rule can be checked.
const seedPost = (id, uid, likes) => ({ id, uid, admin: false, sport: "NBA", competition: "NBA", subject: "EXAMPLE Player " + id, market: "Points", mkt: null, game: null, over: { line: 20.5, price: "1.91", dec: 1.91, book: "Sportsbet" }, under: { line: 23.5, price: "1.91", dec: 1.91, book: "Bet365" }, stake: null, status: "hit", result: { value: 22, outcome: "hit", side: "both", net: 182, at: "2026-12-07T12:00:00.000Z", by: "seed", source: "Admin", why: null, verified: true }, likes: Array.from({ length: likes }, (_, i) => "x" + i), views: { n: likes * 3, seen: {} }, comments: [], boosts: [], createdAt: "2026-12-07T01:00:00.000Z", dupKey: id, cost: 2, bpTx: null });
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {
  "members/index": [TESTER, PILOT],
  [`members/${TESTER}`]: member(TESTER, "tester@example.com", [entry("T1", "2026-12-01")]), [`rocket/verified/${TESTER}`]: ver("T1"),
  [`members/${PILOT}`]: member(PILOT, "pilot@example.com", days.map((d, i) => entry("P" + (i + 1), d))), [`rocket/verified/${PILOT}`]: ver(...days.map((_, i) => "P" + (i + 1))),
  [`rocket/${PILOT}`]: { v: 1, startedAt: "2026-11-20T00:00:00.000Z", completedAt: null, levels: days.map((d, i) => ({ level: i + 1, at: `${d}T13:00:00.000Z`, slip: { trackId: "P" + (i + 1), label: "EXAMPLE", date: d, odds: 1.9 } })) },
  "mh/posts": ["MSEEDA", "MSEEDB"], "mh/post/MSEEDA": seedPost("MSEEDA", "whop:user_SEEDA", 30), "mh/post/MSEEDB": seedPost("MSEEDB", "whop:user_SEEDB", 20),
} };
const work = mkdtempSync(join(tmpdir(), "bla-mh-"));
const src = readFileSync(join(ROOT, "server.mjs"), "utf8"), roleLine = '    roles: ["member"],\n    iat: nowSec,';
assert.equal(src.split(roleLine).length, 2);
writeFileSync(join(work, "server.mjs"), src.replace(roleLine, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const dataDir = join(work, "data"); mkdirSync(dataDir);
const env0 = { DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"), SESSION_SECRET: randomBytes(36).toString("base64url"), TEST_MEMBER_USER: "tester@example.com", TEST_MEMBER_PASSWORD_HASH: hash(PW), TEST_MEMBER_USER_2: "boss@example.com", TEST_MEMBER_PASSWORD_HASH_2: hash(PW), TEST_MEMBER_USER_3: "pilot@example.com", TEST_MEMBER_PASSWORD_HASH_3: hash(PW), TEST_COMMUNITY_USER: "free@example.com", TEST_COMMUNITY_PASSWORD_HASH: hash(PW) };
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const feed = { games: {}, boxes: {} };
const nba = http.createServer((req, res) => {
  const send = (c, b) => { res.writeHead(c, { "content-type": "application/json" }); res.end(JSON.stringify(b)); };
  if (req.url === "/sb.json") return send(200, { scoreboard: { games: Object.entries(feed.games).map(([gameId, g]) => ({ gameId, gameStatus: g.status, gameStatusText: "", gameTimeUTC: g.tip, awayTeam: { teamTricode: g.away }, homeTeam: { teamTricode: g.home } })) } });
  const m = req.url.match(/^\/box\/(\d{10})\.json$/); if (m && feed.boxes[m[1]]) return send(200, feed.boxes[m[1]]);
  send(403, {});
});
const nbaPort = await freePort(); await new Promise((r) => nba.listen(nbaPort, "127.0.0.1", r)); test.after(() => nba.close());
async function start(extra = {}, dir = dataDir) {
  const port = await freePort(), origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], { cwd: work, env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, BLA_DATA_DIR: dir, BLA_NBA_SCOREBOARD_URL: `http://127.0.0.1:${nbaPort}/sb.json`, BLA_NBA_BOX_URL: `http://127.0.0.1:${nbaPort}/box/{id}.json`, BLA_BLT_NO_CACHE: "1", BLA_BLT_NO_TIMER: "1", BLA_MH_ROCKET_MIN_LEVEL: "1", ...extra }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("no start")), 15000); child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } }); child.once("exit", (c) => rej(new Error("exit " + c))); });
  const login = async (u) => { const r = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ username: u, password: PW }) }); assert.equal(r.status, 200); return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); };
  const api = async (ck, path, method = "GET", body) => { const r = await fetch(origin + "/api/" + path, { method, headers: { cookie: ck, origin, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
  return { login, api, stop: () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); }) };
}
const mid = (over, under, extra = {}) => ({ sport: "Other", subject: "EXAMPLE matchup", market: "Total points", over: { line: over, price: "1.91", book: "Sportsbet" }, under: { line: under, price: "1.91", book: "Bet365" }, ...extra });
const H = 36e5, iso = (ms) => new Date(ms).toISOString();
test("Middling Hub end to end", async (t) => {
  feed.games = { "0022600201": { away: "GSW", home: "NOP", status: 1, tip: iso(Date.now() + 3 * H) }, "0022600202": { away: "BOS", home: "NYK", status: 2, tip: iso(Date.now() - H) } };
  let s = await start();
  const me = await s.login("tester@example.com"), pilot = await s.login("pilot@example.com"), boss = await s.login("boss@example.com"), free = await s.login("free@example.com");
  let tid;
  await t.test("free accounts can't use it; old Rocket levels earn their points once", async () => {
    assert.equal((await s.api(free, "mh")).status, 403);
    const v = (await s.api(me, "mh")).json;
    assert.equal(v.me.bp.balance, 0); assert.equal(v.me.canPost.ok, false); assert.equal(v.me.canPost.why, "You need 2 Boost Points to publish this middle.");
    assert.equal((await s.api(pilot, "mh")).json.me.bp.balance, 45, "9 launched levels x 5");
    assert.equal((await s.api(pilot, "mh")).json.me.bp.balance, 45, "not twice");
  });
  await t.test("a Rocket Ladder launch adds +5, once", async () => {
    assert.equal((await s.api(me, "rocket/advance", "POST", { trackId: "T1" })).status, 200);
    const h = (await s.api(me, "mh/bp")).json;
    assert.equal(h.balance, 5); assert.equal(h.tx[0].type, "rocket"); assert.equal(h.tx[0].prev, 0); assert.equal(h.tx[0].next, 5);
  });
  await t.test("only genuine middles can be posted", async () => {
    assert.equal((await s.api(me, "mh/post", "POST", mid(12.5, 13))).json.error, "That isn't a middle: no whole-number result wins both bets");
    assert.equal((await s.api(me, "mh/post", "POST", mid(14.5, 13.5))).status, 400);
    assert.equal((await s.api(me, "mh/post", "POST", mid(12.5, 14.5, { over: { line: 12.5, price: "99", book: "A" } }))).status, 400);
    assert.equal((await s.api(me, "mh/post", "POST", mid(12.5, 14.5, { sport: "NBA", game: "BOS @ NYK", market: "PTS" }))).status, 400, "started game");
    assert.equal((await s.api(me, "mh")).json.me.bp.balance, 5, "nothing charged");
  });
  await t.test("publishing costs 2 BP, once; the maths matches the Middle calculator", async () => {
    const r = await s.api(me, "mh/post", "POST", mid(220.5, 222.5, { stake: 100 }));
    assert.equal(r.status, 201); assert.equal(r.json.balance, 3); tid = r.json.id;
    assert.equal((await s.api(me, "mh/post", "POST", mid(220.5, 222.5, { stake: 100 }))).status, 409, "duplicate");
    const p = (await s.api(me, "mh")).json.feed.find((x) => x.id === tid);
    assert.equal(p.math.window, "221 to 222"); assert.equal(p.math.both, 182); assert.equal(p.math.overOnly, -9); assert.equal(p.math.exposure, 200);
    assert.equal((await s.api(me, "mh/bp")).json.balance, 3);
  });
  await t.test("two posts at once with BP for one: one wins, balance never negative", async () => {
    const [a, b] = await Promise.all([s.api(me, "mh/post", "POST", mid(100.5, 102.5)), s.api(me, "mh/post", "POST", mid(110.5, 112.5))]);
    assert.deepEqual([a.status, b.status].sort(), [201, 403]); assert.equal((await s.api(me, "mh/bp")).json.balance, 1);
  });
  await t.test("likes and views can't be gamed; comments, boosts, follows", async () => {
    assert.equal((await s.api(pilot, "mh/like", "POST", { id: tid })).json.likes, 1);
    assert.equal((await s.api(pilot, "mh/like", "POST", { id: tid })).json.likes, 1);
    assert.equal((await s.api(me, "mh/like", "POST", { id: tid })).status, 409);
    await s.api(pilot, "mh/view", "POST", { ids: [tid] }); await s.api(pilot, "mh/view", "POST", { ids: [tid] }); await s.api(me, "mh/view", "POST", { ids: [tid] });
    assert.equal((await s.api(pilot, "mh/comment", "POST", { id: tid, text: "EXAMPLE nice window" })).status, 201);
    const bo = await s.api(pilot, "mh/boost", "POST", { id: tid }); assert.equal(bo.status, 200); assert.equal(bo.json.balance, 44);
    assert.equal((await s.api(pilot, "mh/boost", "POST", { id: tid })).status, 409);
    assert.equal((await s.api(me, "mh/boost", "POST", { id: tid })).status, 409);
    assert.equal((await s.api(pilot, "mh/follow", "POST", { postId: tid })).status, 200);
    const p = (await s.api(pilot, "mh?f=following")).json.feed.find((x) => x.id === tid);
    assert.ok(p); assert.equal(p.views, 1); assert.equal(p.likes, 1); assert.equal(p.commentCount, 1); assert.equal(p.boosts, 1);
  });
  await t.test("Build my bet slip copies it into Pending slips without touching the post", async () => {
    assert.equal((await s.api(pilot, "mh/slip", "POST", { id: tid })).status, 201);
    assert.equal((await s.api(pilot, "mh/slip", "POST", { id: tid })).status, 409);
    const l = (await s.api(pilot, "mh/pending")).json.slips; assert.equal(l.length, 1); assert.equal(l[0].over.line, 220.5);
    assert.equal((await s.api(pilot, "mh/pending/remove", "POST", { id: l[0].id })).status, 200);
    assert.equal((await s.api(pilot, "mh/pending")).json.slips.length, 0);
  });
  let nid;
  await t.test("results: admins settle by hand, NBA middles settle from the box score", async () => {
    assert.equal((await s.api(me, "mh/admin/settle", "POST", { id: tid, value: 221 })).status, 403);
    assert.equal((await s.api(boss, "mh/admin/settle", "POST", { id: tid, value: 221 })).json.status, "hit");
    const r = await s.api(pilot, "mh/post", "POST", { sport: "NBA", game: "GSW @ NOP", subject: "Brandin Podziemski", market: "Points", over: { line: 10, price: "1.91", book: "Sportsbet" }, under: { line: 12, price: "1.91", book: "TAB" } });
    assert.equal(r.status, 201); nid = r.json.id;
    feed.games["0022600201"].status = 3; feed.games["0022600201"].tip = iso(Date.now() - 4 * H);
    feed.boxes["0022600201"] = { game: { gameId: "0022600201", gameStatus: 3, homeTeam: { teamTricode: "NOP", players: [] }, awayTeam: { teamTricode: "GSW", players: [{ name: "Brandin Podziemski", firstName: "Brandin", familyName: "Podziemski", played: "1", statistics: { points: 10 } }] } } };
  });
  await s.stop(); s = await start();
  await t.test("…including a push exactly on the over line", async () => {
    assert.equal((await s.api(boss, "mh/admin/settle-run", "POST", {})).json.settled, 1);
    const p = (await s.api(pilot, "mh?f=mine")).json.feed.find((x) => x.id === nid);
    assert.equal(p.status, "miss"); assert.equal(p.result.side, "over-push"); assert.equal(p.result.net, 91); assert.equal(p.result.source, "Official NBA box score");
  });
  await t.test("once 3 are ranked, only the Top 3 can post", async () => {
    await s.api(boss, "mh/admin/config", "PUT", { minSettled: 1 });
    await s.api(boss, "mh/admin/settle", "POST", { id: nid, value: 11 });
    const a = (await s.api(me, "mh")).json.me, b = (await s.api(pilot, "mh")).json.me;
    assert.deepEqual([a.rank, b.rank].sort(), [3, 4]);
    const fourth = a.rank === 4 ? me : pilot;
    assert.equal((await s.api(fourth, "mh/post", "POST", mid(50.5, 52.5))).json.error, "Earn Top 3 Rank to post this middle.");
  });
  await t.test("admins post free and aren't ranked; admin tools need a reason", async () => {
    assert.equal((await s.api(boss, "mh/post", "POST", mid(30.5, 33.5))).status, 201);
    assert.ok(!(await s.api(boss, "mh")).json.ladder.some((r) => r.mine));
    assert.equal((await s.api(boss, "mh/admin/bp", "POST", { email: "tester@example.com", amount: 5 })).status, 400);
    assert.equal((await s.api(boss, "mh/admin/bp", "POST", { email: "tester@example.com", amount: 5, reason: "EXAMPLE correction" })).status, 200);
    assert.equal((await s.api(me, "mh/admin/bp", "POST", { email: "tester@example.com", amount: 5, reason: "x" })).status, 403);
  });
  await s.stop();
  await t.test("a failed publish puts the Boost Points back", async () => {
    s = await start({ BLA_MH_TEST_FAIL: "mh/post/" });
    const before = (await s.api(me, "mh/bp")).json.balance;
    const top = (await s.api(me, "mh")).json.me.rank <= 3 ? me : pilot;
    const b0 = (await s.api(top, "mh/bp")).json.balance;
    const r = await s.api(top, "mh/post", "POST", mid(60.5, 62.5));
    assert.equal(r.status, 500); assert.equal((await s.api(top, "mh/bp")).json.balance, b0);
    assert.ok(before >= 0);
    await s.stop();
  });
  await t.test("Sunday midnight: Top 3 rewards once, then the inactivity rule", async () => {
    const mon = (ms) => { const d = new Date(ms); while (d.toLocaleDateString("en-AU", { timeZone: "Australia/Sydney", weekday: "short" }) !== "Mon") d.setTime(d.getTime() + H); return d; };
    const next = mon(Date.now() + 24 * H); next.setTime(next.getTime() + 30 * 6e4);
    s = await start({ BLA_MH_TEST_NOW: next.toISOString() });
    const v = (await s.api(me, "mh")).json, rank = v.me.rank;
    const h = (await s.api(me, "mh/bp")).json.tx.filter((x) => x.type === "weekly");
    if (rank && rank <= 3) assert.equal(h.length, 1); else assert.equal(h.length, 0);
    assert.equal((await s.api(boss, "mh/admin/week-run", "POST", {})).json.ran, null, "no second payout");
    await s.stop();
    s = await start({ BLA_MH_TEST_NOW: new Date(next.getTime() + 7 * 24 * H).toISOString() });
    const v2 = (await s.api(me, "mh")).json;
    assert.ok(v2.ladder.some((r) => r.penalty === 50), "an idle Top 3 member loses 50");
    await s.stop();
  });
});
