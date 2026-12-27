// Forums, usernames, alerts and the Master Bot steam feed: server rules.
// Local only: throwaway test accounts and EXAMPLE posts on a copy of server.mjs.
// Run: node --test tests/forums.test.mjs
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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PW = "local-test-only";
const TOKEN = randomBytes(24).toString("base64url");
const b64u = (b) => Buffer.from(b).toString("base64url");
const hash = (pw) => { const salt = randomBytes(16); return `pbkdf2-sha256$100000$${b64u(salt)}$${b64u(pbkdf2Sync(pw, salt, 100000, 32, "sha256"))}`; };
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };

// A throwaway copy of the server where boss@example.com signs in as an admin (test only).
const work = mkdtempSync(join(tmpdir(), "bla-forums-"));
const src = readFileSync(join(ROOT, "server.mjs"), "utf8");
const gateLine='const CK_FORUM_ADMIN_ONLY = true;';
assert.equal(src.split(gateLine).length,2,"production forum admin gate must be explicit");
// Test only: exercise retained legacy moderation rules with the archived
// member-access policy in a disposable copied server; never change production.
const legacySrc = src.replace(gateLine,'const CK_FORUM_ADMIN_ONLY = false;');
const roleLine = '    roles: ["member"],\n    iat: nowSec,';
assert.equal(src.split(roleLine).length, 2, "test-login role line not found");
writeFileSync(join(work, "server.mjs"), legacySrc.replace(roleLine, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const guardedWork=mkdtempSync(join(tmpdir(),"bla-forums-guarded-"));
// Exact production gate intact. Only synthetic test-login role fixture injected.
writeFileSync(join(guardedWork,"server.mjs"),src.replace(roleLine,'    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT,"site"),join(guardedWork,"site"));
symlinkSync(join(ROOT,"lolnba-route.mjs"),join(guardedWork,"lolnba-route.mjs"));
const env0 = { DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"), SESSION_SECRET: randomBytes(36).toString("base64url"),
  TEST_MEMBER_USER: "tester@example.com", TEST_MEMBER_PASSWORD_HASH: hash(PW), TEST_MEMBER_USER_2: "boss@example.com", TEST_MEMBER_PASSWORD_HASH_2: hash(PW),
  TEST_MEMBER_USER_3: "pilot@example.com", TEST_MEMBER_PASSWORD_HASH_3: hash(PW) };

const LAD = { player: "EXAMPLE Player", market: "Points", side: "over", line: 20.5, odds: "1.90", level: 1, game: "EXAMPLE game" };
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
async function startServer(extra = {}, guarded = false) {
  const port = await freePort(); const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], { cwd: guarded ? guardedWork : work, env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, ...extra }, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("server did not start")), 15000); child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } }); child.once("exit", (c) => rej(new Error("server exited " + c))); });
  const login = async (user) => { const r = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ username: user, password: PW }) }); assert.equal(r.status, 200, "login " + user); return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; "); };
  const api = async (cookie, path, method = "GET", body) => { const r = await fetch(origin + "/api/" + path, { method, headers: { ...(cookie ? { cookie } : {}), origin, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, json: await r.json().catch(() => null) }; };
  // Forums v2: new posts start pending. These legacy tests cover post behaviour after approval,
  // so an admin approves each successful post here. tests/forums-v2.test.mjs covers the pending flow.
  const api0 = api; let bossCookie = null;
  const apiA = async (cookie, path, method = "GET", body) => {
    const r = await api0(cookie, path, method, body);
    if (path === "forum/post" && r.status === 200 && r.json && r.json.thread) {
      bossCookie = bossCookie || await login("boss@example.com");
      const a = await api0(bossCookie, "forum/approve", "POST", { id: r.json.thread.id });
      assert.equal(a.status, 200, "auto-approve");
    }
    return r;
  };
  const raw = (path, headers = {}) => fetch(origin + "/api/" + path, { headers }).then(async (r) => ({ status: r.status, json: await r.json().catch(() => null) }));
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, login, api: apiA, raw, stop };
}
const steam = (title, extra = {}) => ({ forum: "lines", region: "au", tags: ["steam"], title, body: "EXAMPLE note", data: { market: "EXAMPLE points over 25.5", prices: [{ book: "Book A", price: "1.90" }, { book: "Book B", price: "-120" }] }, ...extra });

test("forum rules, likes, replies, moderation, alerts and the bot feed", async (t) => {
  const s = await startServer({ BLA_BOT_FEED_TOKEN: TOKEN });
  try {
    const me = await s.login("tester@example.com"), boss = await s.login("boss@example.com"), pilot = await s.login("pilot@example.com");

    await t.test("usernames are required, validated, unique and never reserved", async () => {
      assert.equal((await s.api(me, "forum/post", "POST", steam("EXAMPLE steam one"))).status, 409);
      assert.equal((await s.api(me, "profile", "PUT", { username: "no spaces" })).status, 400);
      assert.equal((await s.api(me, "profile", "PUT", { username: "Admin" })).status, 400);
      assert.equal((await s.api(me, "profile", "PUT", { username: "ab" })).status, 400);
      assert.deepEqual((await s.api(me, "profile", "PUT", { username: "@Tester_1" })).json, { username: "Tester_1", admin: false });
      assert.equal((await s.api(pilot, "profile", "PUT", { username: "tester_1" })).status, 409, "taken, ignoring case");
      assert.equal((await s.api(pilot, "profile", "PUT", { username: "Pilot_9" })).status, 200);
      assert.equal((await s.api(boss, "profile", "PUT", { username: "BossMod" })).status, 200);
      const bossProfile = (await s.api(boss, "profile")).json;
      assert.equal(bossProfile.username, "BossMod");
      assert.equal(bossProfile.admin, true);
      assert.equal(bossProfile.readOnly, false);
      assert.equal((await s.api(me, "profile", "PUT", { username: "Tester_2" })).status, 200, "rename frees the old name");
      assert.equal((await s.api(pilot, "profile", "PUT", { username: "Tester_1" })).status, 200);
      assert.equal((await s.api(pilot, "profile", "PUT", { username: "Pilot_9" })).status, 200);
    });

    await t.test("alerts start off; turning one on only counts posts from then on", async () => {
      const n = (await s.api(pilot, "notifications")).json;
      assert.deepEqual(n.prefs, { steam: false, sharp: false, middling: false, pickem: false, ladder: false, live: false, rocket: false });
      assert.equal(n.unread, 0);
      assert.equal((await s.api(pilot, "notifications/prefs", "PUT", { steam: true, middling: true, sharp: "yes" })).json.prefs.steam, true);
    });

    await t.test("member content opt-ins are independent and scoped to the signed-in account", async () => {
      const first = (await s.api(me, "notifications")).json;
      assert.deepEqual(first.topicPrefs, {"ai-watching":false,"today-bets":false,"rocket-challenge":false,"tiffany-picks":false});
      assert.deepEqual(first.topicSince, {});
      assert.match(first.memberScope, /^[A-Za-z0-9_-]{43}$/);
      const after = (await s.api(me, "notifications/prefs", "PUT", {"ai-watching":true,"today-bets":true,"rocket-challenge":"yes"})).json;
      assert.equal(after.memberScope, first.memberScope);
      assert.deepEqual(after.topicPrefs, {"ai-watching":true,"today-bets":true,"rocket-challenge":false,"tiffany-picks":false});
      assert.deepEqual(Object.keys(after.topicSince), ["ai-watching","today-bets"]);
      const other = (await s.api(pilot, "notifications")).json;
      assert.notEqual(other.memberScope, first.memberScope);
      assert.deepEqual(other.topicSince, {});
      const off = (await s.api(me, "notifications/prefs", "PUT", {"ai-watching":false})).json;
      assert.deepEqual(Object.keys(off.topicSince), ["today-bets"]);
      assert.equal(off.topicPrefs["today-bets"], true);
      assert.equal((await s.api(null, "notifications")).status, 401);
    });

    let steamId;
    await t.test("line comparing: global posts, odds screen, sharp money rule, links and clean text", async () => {
      assert.equal((await s.api(me, "forum/post", "POST", steam("EXAMPLE bad price", { data: { prices: [{ book: "Book A", price: "abc" }] } }))).status, 400);
      assert.equal((await s.api(me, "forum/post", "POST", steam("EXAMPLE bad link", { link: "javascript:alert(1)" }))).status, 400);
      const worse = await s.api(me, "forum/post", "POST", { ...steam("EXAMPLE sharp worse"), tags: ["sharp"], data: { market: "EXAMPLE", prices: [], sharp: { venue: "Polymarket", whalePrice: "1.95", yourPrice: "1.90" } } });
      assert.equal(worse.status, 400); assert.match(worse.json.error, /better than what the whales got/);
      const sharp = await s.api(me, "forum/post", "POST", { ...steam("EXAMPLE sharp better"), tags: ["sharp"], data: { market: "EXAMPLE", prices: [], sharp: { venue: "Kalshi", whalePrice: "-110", yourPrice: "+105" } } });
      assert.equal(sharp.status, 200); assert.equal(sharp.json.thread.data.sharp.yourDec, 2.05);
      const r = await s.api(me, "forum/post", "POST", steam("EXAMPLE steam ‮one", { body: "<script>x</script>\u0007 line", link: "https://example.com/screen.png" }));
      assert.equal(r.status, 200);
      const th = r.json.thread; steamId = th.id;
      assert.equal(th.title, "EXAMPLE steam one"); assert.equal(th.body, "<script>x</script> line"); assert.equal(th.by, "@Tester_2"); assert.equal(th.mine, true);
      assert.deepEqual(th.data.prices.map((p) => p.dec), [1.9, 1.8333]);
      assert.equal(th.link, "https://example.com/screen.png");
      assert.equal("reports" in th, false, "members never see report counts");
      assert.equal((await s.api(me, "forum/post", "POST", steam("EXAMPLE steam one"))).status, 409, "duplicate");
    });

    await t.test("pick'em and middling templates", async () => {
      assert.equal((await s.api(me, "forum/post", "POST", { forum: "pickem", title: "EXAMPLE 9 legs", data: { book: "Underdog", legs: 9, payout: 3, edge: 4 } })).status, 400);
      const pk = await s.api(me, "forum/post", "POST", { forum: "pickem", title: "EXAMPLE 2-pick", data: { book: "PrizePicks", legs: 2, payout: 3, edge: 4.5 } });
      assert.equal(pk.status, 200); assert.equal(pk.json.thread.data.requiredHit, 57.7);
      assert.equal((await s.api(me, "forum/post", "POST", { forum: "middling", data: { over: { line: 13.5, price: "-110" }, under: { line: 12.5, price: "-110" } } })).status, 400);
      const mid = await s.api(me, "forum/post", "POST", { forum: "middling", data: { market: "EXAMPLE rebounds", over: { line: 12.5, price: "-110", book: "Book A" }, under: { line: 13.5, price: "-110", book: "Book B" } } });
      assert.equal(mid.status, 200); assert.equal(mid.json.thread.title, "EXAMPLE rebounds: over 12.5 / under 13.5");
    });

    await t.test("likes: toggle, never your own, sort by most liked, filters", async () => {
      const other = await s.api(pilot, "forum/post", "POST", steam("EXAMPLE steam two", { region: "us", tags: ["move"] }));
      assert.equal(other.status, 200);
      assert.equal((await s.api(me, "forum/like", "POST", { id: steamId })).status, 409, "own post");
      assert.deepEqual((await s.api(pilot, "forum/like", "POST", { id: steamId })).json, { likes: 1, liked: true });
      assert.deepEqual((await s.api(boss, "forum/like", "POST", { id: steamId })).json, { likes: 2, liked: true });
      assert.deepEqual((await s.api(boss, "forum/like", "POST", { id: steamId })).json, { likes: 1, liked: false });
      const liked = (await s.api(me, "forum?f=lines&sort=liked")).json.threads;
      assert.equal(liked[0].id, steamId);
      const newest = (await s.api(me, "forum?f=lines&sort=new")).json.threads;
      assert.equal(newest[0].id, other.json.thread.id);
      assert.ok((await s.api(me, "forum?f=lines&region=us")).json.threads.every((x) => x.region === null), "no regions on new posts");
      assert.ok((await s.api(me, "forum?f=lines&tag=sharp")).json.threads.every((x) => x.tags.includes("sharp")));
    });

    await t.test("replies, reports, author delete and moderator remove and restore", async () => {
      const rp = await s.api(pilot, "forum/reply", "POST", { id: steamId, body: "EXAMPLE reply" });
      assert.equal(rp.status, 200); const rid = rp.json.thread.replyList[0].id;
      assert.equal((await s.api(pilot, "forum/reply", "POST", { id: steamId, body: "EXAMPLE reply" })).status, 409, "repeat reply");
      assert.deepEqual((await s.api(me, "forum/like", "POST", { id: steamId, replyId: rid })).json, { likes: 1, liked: true });
      assert.equal((await s.api(me, "forum/report", "POST", { id: steamId, replyId: rid, reason: "spam" })).status, 200);
      assert.equal((await s.api(pilot, "forum/report", "POST", { id: steamId, replyId: rid })).status, 409, "can't report your own");
      assert.equal((await s.api(boss, "forum/thread?id=" + steamId)).json.thread.replyList[0].reports, 1);
      assert.equal((await s.api(me, "forum/remove", "POST", { id: steamId, replyId: rid })).status, 403, "not yours");
      assert.equal((await s.api(pilot, "forum/remove", "POST", { id: steamId, replyId: rid })).status, 200);
      assert.deepEqual(Object.keys((await s.api(me, "forum/thread?id=" + steamId)).json.thread.replyList[0]).sort(), ["at", "id", "removed"]);
      assert.equal((await s.api(boss, "forum/thread?id=" + steamId)).json.thread.replyList[0].body, "EXAMPLE reply");
      const two = (await s.api(me, "forum?f=lines")).json.threads.find((x) => x.title === "EXAMPLE steam two");
      assert.equal((await s.api(me, "forum/remove", "POST", { id: two.id, restore: true })).status, 403);
      assert.equal((await s.api(boss, "forum/remove", "POST", { id: two.id })).status, 200);
      assert.equal((await s.api(me, "forum?f=lines")).json.threads.some((x) => x.id === two.id), false, "hidden from members");
      assert.equal((await s.api(me, "forum/thread?id=" + two.id)).status, 404);
      assert.equal((await s.api(boss, "forum?f=lines")).json.threads.find((x) => x.id === two.id).removed, "mod");
      assert.equal((await s.api(boss, "forum/remove", "POST", { id: two.id, restore: true })).status, 200);
      assert.equal((await s.api(me, "forum?f=lines")).json.threads.some((x) => x.id === two.id), true, "restored");
    });

    await t.test("alerts list followed posts from others, newest first, until seen", async () => {
      const n = (await s.api(pilot, "notifications")).json;
      const titles = n.items.map((i) => i.title);
      assert.ok(titles.includes("EXAMPLE steam one") && titles.includes("EXAMPLE rebounds: over 12.5 / under 13.5"));
      assert.ok(!titles.includes("EXAMPLE steam two"), "own posts are left out");
      assert.ok(!titles.includes("EXAMPLE 2-pick"), "pick'em is off");
      assert.ok(!titles.includes("EXAMPLE sharp better"), "sharp money is off");
      assert.equal(n.items.find((i) => i.title === "EXAMPLE steam one").priority, "high");
      assert.equal(n.unread, n.items.length);
      assert.equal((await s.api(pilot, "notifications/seen", "POST", {})).json.unread, 0);
      assert.equal((await s.api(me, "notifications")).json.items.length, 0, "follows nothing");
    });

    await t.test("Master Bot: admin inbox and the token feed, with no member identity", async () => {
      assert.equal((await s.api(me, "admin/bot-inbox")).status, 403);
      const inbox = (await s.api(boss, "admin/bot-inbox")).json;
      assert.equal(inbox.feedOn, true);
      assert.deepEqual(inbox.alerts.map((a) => a.title), ["EXAMPLE steam one"]);
      assert.equal((await s.raw("bot/feed")).status, 401);
      assert.equal((await s.raw("bot/feed", { authorization: "Bearer wrong-token-wrong-token-wrong" })).status, 401);
      const feed = await s.raw("bot/feed", { authorization: "Bearer " + TOKEN });
      assert.equal(feed.status, 200);
      assert.equal(feed.json.alerts[0].priority, "high");
      assert.ok(!JSON.stringify(feed.json).includes("Tester_2") && !JSON.stringify(feed.json).includes("ck:") && !JSON.stringify(feed.json).includes("whop:"), "no member identity in the feed");
    });

    await t.test("posting limits", async () => {
      const codes = [];
      for (let i = 0; i < 6; i++) codes.push((await s.api(boss, "forum/post", "POST", { forum: "ladder", title: "EXAMPLE ladder post " + i, data: LAD })).status);
      assert.deepEqual(codes.slice(0, 6), [200, 200, 200, 200, 200, 200]);
      assert.equal((await s.api(boss, "forum/post", "POST", { forum: "ladder", title: "EXAMPLE ladder post 7", data: LAD })).status, 429);
    });
  } finally { await s.stop(); }
});

test("the bot feed stays off without a token, and posts survive a restart when storage is on", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bla-forums-data-"));
  let s = await startServer({ BLA_DATA_DIR: dir });
  const me = await s.login("tester@example.com");
  assert.equal((await s.raw("bot/feed", { authorization: "Bearer " + TOKEN })).status, 404);
  assert.equal((await s.api(me, "profile", "PUT", { username: "Keeper" })).status, 200);
  assert.equal((await s.api(me, "forum/post", "POST", { forum: "ladder", title: "EXAMPLE kept post", data: LAD })).status, 200);
  assert.equal((await s.api(me, "forum?f=ladder")).json.permanent, true);
  await s.stop();
  s = await startServer({ BLA_DATA_DIR: dir });
  const me2 = await s.login("tester@example.com");
  assert.deepEqual((await s.api(me2, "forum?f=ladder")).json.threads.map((x) => x.title), ["EXAMPLE kept post"]);
  assert.equal((await s.api(me2, "profile")).json.username, "Keeper");
  await s.stop();
});

// Direct HTTP evidence of actual production gate, with synthetic identities only.
test("admin-only Forum and Games deny guest and member, preserve admin and member chat",async()=>{
 const s=await startServer({WHOP_TEST_PAID_EMAILS:"*@example.com",BLA_BOT_FEED_TOKEN:TOKEN},true);
 try{
  const me=await s.login("tester@example.com"),boss=await s.login("boss@example.com");
  for(const route of ["forum?f=lines","forum/thread?id=fixture"]){assert.equal((await s.raw(route)).status,401);assert.equal((await s.api(me,route)).status,403)}
  assert.equal((await s.api(me,"forum/post","POST",steam("EXAMPLE blocked"))).status,403);
  assert.equal((await s.api(boss,"forum?f=lines")).status,200);
  assert.equal((await s.raw("live-chat")).status,401); assert.equal((await s.api(me,"live-chat")).status,200);
  const n=await s.api(me,"notifications");assert.equal(n.status,200);assert.equal(n.json.forumAdmin,false);assert.equal(n.json.prefs.steam,undefined);
  assert.equal((await s.api(boss,"notifications")).json.forumAdmin,true);
  // Existing separately token-authenticated service feed; no human non-admin access.
  assert.equal((await s.raw("bot/feed")).status,401);assert.equal((await s.raw("bot/feed",{authorization:"Bearer "+TOKEN})).status,200);
  for(const p of ["/game","/game/index.html","/game/guest","/game/online","/game%2fshot-clock.html","/game/online/api/status","/game/guest/api/status"]){
   assert.equal((await fetch(s.origin+p,{redirect:"manual"})).status,403,p);
   assert.equal((await fetch(s.origin+p,{headers:{cookie:me},redirect:"manual"})).status,403,p);
  }
  for(const p of ["/game","/game/index.html","/game/shot-clock.html"]){const r=await fetch(s.origin+p,{headers:{cookie:boss},redirect:"manual"});assert.equal(r.status,200,p);assert.match(r.headers.get("cache-control")||"",/no-store/)}
  assert.equal((await fetch(s.origin+"/challenge-center",{headers:{cookie:me}})).status,200,"Ladder unaffected");
 }finally{await s.stop()}
});
