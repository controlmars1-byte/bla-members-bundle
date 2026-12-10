// Live +EV chat: server rules (live games only, server-stamped score and clock, no links, no repeats,
// one message every 20 seconds, long-poll delivery, alerts, mute, remove member, lift, delete).
// Local only: throwaway test accounts, EXAMPLE messages and a local stand-in for the NBA scoreboard.
// Run: node --test tests/live-chat.test.mjs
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
const work = mkdtempSync(join(tmpdir(), "bla-chat-"));
const src = readFileSync(join(ROOT, "server.mjs"), "utf8");
const roleLine = '    roles: ["member"],\n    iat: nowSec,';
assert.equal(src.split(roleLine).length, 2, "test-login role line not found");
writeFileSync(join(work, "server.mjs"), src.replace(roleLine, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = { DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"), SESSION_SECRET: randomBytes(36).toString("base64url"),
  TEST_MEMBER_USER: "tester@example.com", TEST_MEMBER_PASSWORD_HASH: hash(PW), TEST_MEMBER_USER_2: "boss@example.com", TEST_MEMBER_PASSWORD_HASH_2: hash(PW),
  TEST_MEMBER_USER_3: "pilot@example.com", TEST_MEMBER_PASSWORD_HASH_3: hash(PW) };
const board = { scoreboard: { games: [
  { gameStatus: 2, gameStatusText: "Q3 4:12", awayTeam: { teamTricode: "MIA", score: 78 }, homeTeam: { teamTricode: "IND", score: 74 } },
  { gameStatus: 1, gameStatusText: "8:10 pm ET", awayTeam: { teamTricode: "GSW", score: 0 }, homeTeam: { teamTricode: "NOP", score: 0 } }] } };
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
async function startBoard() {
  const port = await freePort();
  const srv = http.createServer((req, res) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(board)); });
  await new Promise((r) => srv.listen(port, r));
  return { url: `http://127.0.0.1:${port}/scoreboard.json`, close: () => new Promise((r) => srv.close(r)) };
}
async function startServer(extra = {}) {
  const port = await freePort(); const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], { cwd: work, env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, ...extra }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("server did not start")), 15000); child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } }); child.once("exit", (c) => rej(new Error("server exited " + c))); });
  const login = async (user) => { const r = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ username: user, password: PW }) }); assert.equal(r.status, 200); return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); };
  const api = async (cookie, path, method = "GET", body) => { const r = await fetch(origin + "/api/" + path, { method, headers: { cookie, origin, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { login, api, stop };
}
const live = { away: "MIA", home: "IND", state: "in", score: "1–0", clock: "Q1 12:00" };

test("live chat rules with the scoreboard available", async (t) => {
  const b = await startBoard();
  const s = await startServer({ BLA_NBA_SCOREBOARD_URL: b.url });
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com"), pilot = await s.login("pilot@example.com");
    const say = (cookie, text, extra = {}) => s.api(cookie, "live-chat", "POST", { text, kind: "lag", game: live, ...extra });
    let m1, m2;
    await t.test("posting needs a username, a reason, a live game and no links", async () => {
      assert.equal((await say(me, "EXAMPLE Book A still 1.90 after the run")).status, 409);
      for (const [c, n] of [[me, "Tester_1"], [boss, "BossMod"], [pilot, "Pilot_9"]]) assert.equal((await s.api(c, "profile", "PUT", { username: n })).status, 200);
      assert.equal((await say(me, "EXAMPLE see example.com for the line")).status, 400);
      assert.equal((await say(me, "short")).status, 400);
      assert.equal((await say(me, "EXAMPLE no reason given here", { kind: "chat" })).status, 400);
      assert.equal((await say(me, "EXAMPLE pregame line is soft", { game: { away: "GS", home: "NO", state: "in" } })).status, 409, "GSW @ NOP has not tipped off");
    });
    await t.test("the server stamps the official score and clock", async () => {
      const r = await say(me, "EXAMPLE Book A still 1.90 after the 10-0 run");
      assert.equal(r.status, 200); m1 = r.json.msg;
      assert.deepEqual(m1.game, { label: "MIA @ IND", score: "78–74", clock: "Q3 4:12" });
      assert.equal(m1.name, "@Tester_1"); assert.equal(m1.mine, true); assert.equal("by" in m1, false, "members never see member ids");
      assert.equal((await say(me, "EXAMPLE second call straight after")).status, 429, "one message every 20 seconds");
    });
    await t.test("long-poll delivers a new message, and alerts reach members who follow the chat", async () => {
      assert.equal((await s.api(pilot, "notifications/prefs", "PUT", { live: true })).json.prefs.live, true);
      const seq = (await s.api(pilot, "live-chat")).json.seq;
      const started = Date.now();
      const poll = s.api(pilot, `live-chat?after=${seq}&wait=1`);
      await new Promise((r) => setTimeout(r, 300));
      const r = await s.api(boss, "live-chat", "POST", { text: "EXAMPLE timeout: Book B hasn't moved", kind: "timeout", game: live });
      assert.equal(r.status, 200); m2 = r.json.msg;
      const got = await poll;
      assert.ok(Date.now() - started < 5000, "delivered without waiting out the poll");
      assert.deepEqual(got.json.msgs.map((x) => x.id), [m2.id]);
      const n = (await s.api(pilot, "notifications")).json;
      assert.ok(n.items.some((i) => i.kind === "live" && i.forum === "live" && i.title.startsWith("MIA @ IND: EXAMPLE timeout")));
    });
    await t.test("no repeats", async () => {
      const r = await say(pilot, "Example Book A still 1.90 after the 10-0 run!");
      assert.equal(r.status, 409); assert.match(r.json.error, /No repeats/);
    });
    await t.test("moderators mute, remove members for 24h, lift and delete", async () => {
      assert.equal((await s.api(me, "live-chat/mod", "POST", { action: "remove", msgId: m2.id })).status, 403, "members can't moderate");
      assert.equal((await s.api(boss, "live-chat/mod", "POST", { action: "mute", msgId: m1.id, minutes: 60 })).status, 200);
      const muted = await s.api(me, "live-chat");
      assert.ok(muted.json.me.mutedUntil, "still reads while muted");
      assert.equal((await say(me, "EXAMPLE muted members can't post")).status, 403);
      assert.equal((await s.api(boss, "live-chat/mod", "POST", { action: "kick", msgId: m1.id })).status, 200);
      const kicked = await s.api(me, "live-chat");
      assert.equal(kicked.status, 403); assert.match(kicked.json.error, /removed you from the live chat until/);
      const adminView = (await s.api(boss, "live-chat")).json;
      assert.ok(adminView.removed.includes(m1.id), "their recent messages are taken down");
      assert.deepEqual(adminView.mods.map((x) => x.type).sort(), ["kicked", "muted"]);
      assert.equal((await s.api(pilot, "live-chat")).json.mods, undefined, "members don't see the moderation list");
      assert.equal((await s.api(boss, "live-chat/mod", "POST", { action: "lift", memberId: adminView.mods[0].memberId })).status, 200);
      assert.equal((await s.api(me, "live-chat")).status, 200, "lifted");
      assert.equal((await s.api(boss, "live-chat/mod", "POST", { action: "remove", msgId: m2.id })).status, 200);
      assert.ok((await s.api(pilot, "live-chat")).json.removed.includes(m2.id));
    });
  } finally { await s.stop(); await b.close(); }
});

test("when the scoreboard can't be reached, only games the page shows as live are accepted", async () => {
  const s = await startServer({ BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/unreachable.json" });
  try {
    const me = await s.login("tester@example.com");
    assert.equal((await s.api(me, "profile", "PUT", { username: "Offline_1" })).status, 200);
    assert.equal((await s.api(me, "live-chat", "POST", { text: "EXAMPLE pregame call", kind: "lag", game: { ...live, state: "pre" } })).status, 409);
    const ok = await s.api(me, "live-chat", "POST", { text: "EXAMPLE break: Book C is slow", kind: "break", game: live });
    assert.equal(ok.status, 200); assert.equal(ok.json.msg.game.clock, "Q1 12:00");
    assert.equal((await s.api(me, "live-chat")).json.live, null);
  } finally { await s.stop(); }
});
