// BL Tokens (Prompts 1 and 5): ledger, slips, automatic settlement, leaderboard and admin controls.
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
const leg = (player, market, lineNum, odds, game, side = "over") => ({ player, market, lineNum, odds, game, side });
const POD = leg("Brandin Podziemski", "PTS", 9.5, 1.18, "GSW @ NOP"), GIA = leg("Giannis Antetokounmpo", "2PM", 8.5, 1.3, "MIA @ IND");

test("BL Tokens end to end", async (t) => {
  resetFeed();
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com"), pilot = await s.login("pilot@example.com"), free = await s.login("free@example.com");
    const bal = async (c) => (await s.api(c, "blt")).json.account.balance;

    await t.test("stays closed until an admin opens it", async () => {
      const v = (await s.api(me, "blt")).json;
      assert.equal(v.enabled, false); assert.equal(v.account, null);
      assert.equal((await s.api(me, "blt/open", "POST", {})).status, 409);
      assert.equal((await s.api(me, "blt/admin/config", "PUT", { enabled: true })).status, 403);
      assert.equal((await s.api(boss, "blt/admin/config", "PUT", { startBalance: -5 })).status, 400);
      const r = await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 1000 });
      assert.equal(r.status, 200); assert.deepEqual([r.json.config.enabled, r.json.config.startBalance], [true, 1000]);
    });
    await t.test("free accounts can't use it", async () => {
      for (const [p, m] of [["blt", "GET"], ["blt/open", "POST"], ["blt/board", "GET"], ["blt/slips", "POST"]]) assert.equal((await s.api(free, p, m, m === "POST" ? {} : undefined)).status, 403, p);
    });
    await t.test("opening an account posts the starting balance once", async () => {
      const r = await s.api(me, "blt/open", "POST", {});
      assert.equal(r.status, 201); assert.equal(r.json.account.balance, 1000);
      assert.equal((await s.api(me, "blt/open", "POST", {})).status, 409);
      assert.equal(r.json.games.length, 2, "only games before tip-off are offered");
    });
    let multi;
    await t.test("a multi takes the stake and shows its return", async () => {
      const r = await s.api(me, "blt/slips", "POST", { mode: "multi", stake: 10, legs: [POD, GIA] });
      assert.equal(r.status, 201, JSON.stringify(r.json));
      multi = r.json.placed[0];
      assert.equal(multi.kind, "parlay"); assert.equal(multi.odds, 1.53); assert.equal(multi.stake, 10); assert.equal(multi.potential, 15.3); assert.equal(multi.profit, 5.3); assert.equal(multi.status, "open");
      assert.equal(r.json.balance, 990); assert.equal(await bal(me), 990);
    });
    await t.test("bad slips are refused and change nothing", async () => {
      const bad = [
        [{ mode: "multi", stake: 10, legs: [POD, leg("Jayson Tatum", "PTS", 20.5, 1.9, "BOS @ NYK")] }, 400, /started/],
        [{ mode: "singles", stake: 10, legs: [leg("Someone Else", "PTS", 10.5, 1.9, "LAL @ DEN")] }, 400, /schedule/],
        [{ mode: "singles", stake: 10, legs: [{ ...POD, odds: 51 }] }, 400, /odds/],
        [{ mode: "singles", stake: 10, legs: [{ ...POD, market: "Fantasy points" }] }, 400, /market/],
        [{ mode: "singles", stake: 0.5, legs: [POD] }, 400, /at least 1/],
        [{ mode: "singles", stake: 10.005, legs: [POD] }, 400, /0\.01/],
        [{ mode: "multi", stake: 10, legs: [POD] }, 400, /2 legs/],
        [{ mode: "multi", stake: 10, legs: [POD, { ...POD }] }, 400, /twice/],
        [{ mode: "singles", stake: 5000, legs: [POD] }, 409, /Not enough/],
      ];
      for (const [b, code, re] of bad) { const r = await s.api(me, "blt/slips", "POST", b); assert.equal(r.status, code, JSON.stringify(b)); assert.match(r.json.error, re); }
      assert.equal(await bal(me), 990);
    });
    let singles;
    await t.test("singles make one slip per leg", async () => {
      const r = await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 5, legs: [POD, GIA] });
      assert.equal(r.status, 201); singles = r.json.placed;
      assert.deepEqual(singles.map((x) => [x.kind, x.odds, x.potential]), [["single", 1.18, 5.9], ["single", 1.3, 6.5]]);
      assert.equal(await bal(me), 980);
    });
    await t.test("parallel stakes never overdraw", async () => {
      await s.api(pilot, "blt/open", "POST", {});
      const rs = await Promise.all(Array.from({ length: 14 }, () => s.api(pilot, "blt/slips", "POST", { mode: "singles", stake: 100, legs: [POD] })));
      assert.equal(rs.filter((r) => r.status === 201).length, 10); assert.equal(rs.filter((r) => r.status === 409).length, 4);
      assert.equal(await bal(pilot), 0);
    });
    await t.test("nothing settles before the final", async () => {
      const r = await s.api(boss, "blt/admin/settle", "POST", {});
      assert.equal(r.status, 200); assert.equal(r.json.result.settled, 0);
    });
    await t.test("a final settles from the box score, once", async () => {
      // EXAMPLE stat lines: Podziemski 14 points (over 9.5 wins); Giannis 8 twos (under the 8.5 line, so the over loses).
      finalBox("0022600101", [{ home: false, p: P("Brandin Podziemski", { points: 14 }) }]);
      const r = await s.api(boss, "blt/admin/settle", "POST", {});
      assert.equal(r.json.result.settled, 11, "Podziemski single for tester + 10 pilot singles");
      const v = (await s.api(me, "blt")).json;
      const podSingle = v.slips.find((x) => x.id === singles[0].id);
      assert.equal(podSingle.status, "won"); assert.equal(podSingle.payout, 5.9); assert.equal(podSingle.legs[0].stat, 14); assert.equal(podSingle.by, "AI settler");
      assert.equal(v.slips.find((x) => x.id === multi.id).status, "open", "multi waits for its other game");
      assert.equal(v.account.balance, 985.9);
      assert.equal(await bal(pilot), 1180, "10 x 100 at 1.18");
      assert.equal((await s.api(boss, "blt/admin/settle", "POST", {})).json.result.settled, 0);
      assert.equal(await bal(pilot), 1180, "running again pays nothing twice");
      finalBox("0022600102", [{ home: false, p: P("Giannis Antetokounmpo", { fieldGoalsMade: 9, threePointersMade: 1 }) }]);
      assert.equal((await s.api(boss, "blt/admin/settle", "POST", {})).json.result.settled, 2);
      const v2 = (await s.api(me, "blt")).json;
      const ms = v2.slips.find((x) => x.id === multi.id), gs = v2.slips.find((x) => x.id === singles[1].id);
      assert.equal(ms.status, "lost"); assert.equal(ms.payout, 0); assert.deepEqual(ms.legs.map((l) => [l.result, l.stat]), [["WON", 14], ["LOST", 8]]);
      assert.equal(gs.status, "lost");
      assert.equal(v2.account.balance, 985.9);
      assert.deepEqual([v2.stats.earned, v2.stats.lost, v2.stats.net, v2.stats.won, v2.stats.lostCount, v2.stats.winPct], [0.9, 15, -14.1, 1, 2, 33.33]);
      assert.equal(v2.stats.roi, -70.5);
    });
    await t.test("void legs drop out and a void single refunds", async () => {
      resetFeed();
      await s.api(me, "blt/slips", "POST", { mode: "multi", stake: 20, legs: [leg("Zion Williamson", "PTS", 19.5, 1.9, "GSW @ NOP"), leg("Steph Curry", "3PM", 3.5, 1.5, "GSW @ NOP")] });
      await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 10, legs: [leg("Pascal Siakam", "REB", 6, 2, "MIA @ IND")] });
      finalBox("0022600101", [{ home: true, p: P("Zion Williamson", {}, "0") }, { home: false, p: P("Stephen Curry", { threePointersMade: 5 }) }]);
      finalBox("0022600102", [{ home: true, p: P("Pascal Siakam", { reboundsTotal: 6 }) }]);
      const before = await bal(me);
      assert.equal((await s.api(boss, "blt/admin/settle", "POST", {})).json.result.settled, 2);
      const v = (await s.api(me, "blt")).json;
      const m2 = v.slips.find((x) => x.kind === "parlay" && x.status !== "lost"), push = v.slips.find((x) => x.legs[0].player === "Pascal Siakam");
      assert.equal(m2.status, "won"); assert.equal(m2.settledOdds, 1.5); assert.equal(m2.payout, 30);
      assert.deepEqual(m2.legs.map((l) => l.result), ["VOID", "WON"]); assert.match(m2.legs[0].why, /Did not play/);
      assert.equal(m2.legs[1].stat, 5, "Steph matched to Stephen by first initial");
      assert.equal(push.status, "void"); assert.equal(push.payout, 10); assert.match(push.legs[0].why, /Push/);
      assert.equal(Math.round((v.account.balance - before) * 100) / 100, 40);
    });
    await t.test("promo tokens add to the balance but never to PNL", async () => {
      const net0 = (await s.api(me, "blt")).json.stats.net;
      const uid = (await s.api(boss, "blt/admin")).json.accounts.find((a) => a.name.endsWith("TER1") || a.name === "Member TER1")?.uid;
      assert.ok(uid, "tester's account listed");
      assert.equal((await s.api(boss, "blt/admin/promo", "POST", { uid, amount: 50 })).status, 400, "needs a note");
      assert.equal((await s.api(me, "blt/admin/promo", "POST", { uid, amount: 50, note: "EXAMPLE promo" })).status, 403);
      const r = await s.api(boss, "blt/admin/promo", "POST", { uid, amount: 50, note: "EXAMPLE welcome promo" });
      assert.equal(r.status, 200); assert.equal(r.json.account.promo, 50);
      const v = (await s.api(me, "blt")).json;
      assert.equal(v.stats.net, net0); assert.equal(v.account.promo, 50);
    });
    await t.test("admin adjustments, freezes and reversals are audited", async () => {
      const acc = (await s.api(boss, "blt/admin")).json.accounts, uid = acc.find((a) => a.balance > 1000 && a.name !== "Member TER1").uid;
      assert.equal((await s.api(boss, "blt/admin/adjust", "POST", { uid, amount: -5000, reason: "EXAMPLE too much" })).status, 409, "no negative balance");
      assert.equal((await s.api(boss, "blt/admin/adjust", "POST", { uid, amount: -10 })).status, 400, "reason needed");
      const adj = await s.api(boss, "blt/admin/adjust", "POST", { uid, amount: -10, reason: "EXAMPLE correction" });
      assert.equal(adj.status, 200); assert.equal(adj.json.tx.prev, 1180); assert.equal(adj.json.tx.next, 1170); assert.equal(adj.json.tx.by, "boss@example.com");
      assert.equal((await s.api(boss, "blt/admin/freeze", "POST", { uid, frozen: true, reason: "EXAMPLE review" })).status, 200);
      resetFeed();
      const blocked = await s.api(pilot, "blt/slips", "POST", { mode: "singles", stake: 1, legs: [POD] });
      assert.equal(blocked.status, 403); assert.match(blocked.json.error, /frozen/);
      assert.equal((await s.api(boss, "blt/admin/freeze", "POST", { uid, frozen: false })).status, 200);
      assert.equal((await s.api(pilot, "blt/slips", "POST", { mode: "singles", stake: 1, legs: [POD] })).status, 201);
      const detail = (await s.api(boss, "blt/admin/member?uid=" + encodeURIComponent(uid))).json;
      const win = detail.txs.find((x) => x.type === "win");
      for (const k of ["id", "type", "amount", "prev", "next", "slipId", "at", "ref", "by"]) assert.ok(k in win, k);
      assert.match(win.ref, /^settle:S/);
      const rv = await s.api(boss, "blt/admin/reverse", "POST", { uid, txId: win.id, reason: "EXAMPLE stat correction" });
      assert.equal(rv.status, 200, JSON.stringify(rv.json)); assert.equal(rv.json.tx.amount, -118); assert.equal(rv.json.tx.reverses, win.id);
      assert.equal((await s.api(boss, "blt/admin/reverse", "POST", { uid, txId: win.id, reason: "EXAMPLE again" })).status, 409);
      const held = (await s.api(boss, "blt/admin/member?uid=" + encodeURIComponent(uid))).json.slips.find((x) => x.id === win.slipId);
      assert.equal(held.status, "open"); assert.equal(held.hold, true);
      assert.equal((await s.api(boss, "blt/admin/settle", "POST", {})).json.result.settled, 0, "held slips wait for an admin");
      const vd = await s.api(boss, "blt/admin/void", "POST", { uid, slipId: held.id, reason: "EXAMPLE void after review" });
      assert.equal(vd.status, 200); assert.equal(vd.json.slip.status, "void"); assert.equal(vd.json.slip.payout, 100);
      const audit = (await s.api(boss, "admin/edits")).json.audit;
      for (const a of ["blt.adjust", "blt.freeze", "blt.unfreeze", "blt.reverse", "blt.void"]) assert.ok(audit.some((x) => x.action === a && x.by === "boss@example.com"), a + " in the admin audit log");
    });
    await t.test("the leaderboard ranks by net PNL and shows your own place", async () => {
      const all = (await s.api(me, "blt/board?period=all")).json;
      assert.equal(all.period, "all"); assert.ok(all.rows.length >= 2);
      assert.ok(all.rows[0].net >= all.rows[1].net);
      assert.equal(all.rows.filter((r) => r.me).length, 1); assert.ok(all.me && all.me.rank >= 1);
      assert.equal("uid" in all.rows[0], false, "no account ids in public rows");
      for (const p of ["week", "month"]) { const b = (await s.api(me, "blt/board?period=" + p)).json; assert.equal(b.period, p); assert.ok(b.since); }
      const v = (await s.api(me, "blt")).json; assert.equal(v.rank, all.me.rank);
    });
  } finally { await s.stop(); }
});

test("balances and slips survive a restart with permanent storage", async () => {
  resetFeed();
  const dir = mkdtempSync(join(tmpdir(), "bla-blt-disk-"));
  let s = await startServer({ BLA_DATA_DIR: dir });
  const boss = await s.login("boss@example.com");
  await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 250 });
  const me = await s.login("tester@example.com");
  await s.api(me, "blt/open", "POST", {});
  assert.equal((await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 25, legs: [POD] })).status, 201);
  await new Promise((r) => setTimeout(r, 400));
  await s.stop();
  s = await startServer({ BLA_DATA_DIR: dir });
  try {
    const me2 = await s.login("tester@example.com");
    const v = (await s.api(me2, "blt")).json;
    assert.equal(v.enabled, true); assert.equal(v.account.balance, 225); assert.equal(v.slips.length, 1); assert.equal(v.slips[0].status, "open");
    finalBox("0022600101", [{ home: false, p: P("Brandin Podziemski", { points: 9 }) }]);
    const boss2 = await s.login("boss@example.com");
    assert.equal((await s.api(boss2, "blt/admin/settle", "POST", {})).json.result.settled, 1);
    assert.equal((await s.api(me2, "blt")).json.slips[0].status, "lost");
  } finally { await s.stop(); }
});
test("members can only bet selections shown in Ai Watching or Today's props, at the listed price", async () => {
  resetFeed();
  const s = await startServer();
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com");
    await s.api(boss, "blt/admin/config", "PUT", { enabled: true, startBalance: 1000 });
    await s.api(me, "blt/open", "POST", {});
    const off = await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 5, legs: [leg("Brandin Podziemski", "PTS", 12.5, 1.9, "GSW @ NOP")] });
    assert.equal(off.status, 400); assert.match(off.json.error, /only selections shown in Ai Watching or Today's props/);
    const ok = await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 5, legs: [{ ...POD, odds: 3 }] });
    assert.equal(ok.status, 201); assert.equal(ok.json.placed[0].odds, 1.18, "the listed price, not the member's");
    assert.equal((await s.api(me, "blt/slips", "POST", { mode: "singles", stake: 5, legs: [leg("Steph Curry", "3PM", 3.5, 1.5, "GSW @ NOP")] })).status, 201, "Ai Watching line");
    const w = (await s.api(me, "blt")).json.wallet;
    assert.equal(w.earned, 1000); assert.equal(w.spent, 10); assert.equal(w.recent[0].type, "stake"); assert.equal(w.recent[0].next, 990);
  } finally { await s.stop(); }
});
