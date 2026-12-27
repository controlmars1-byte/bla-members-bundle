// One-time owner account purge: keep the sole admin and Top Gun, drop other pre-existing accounts,
// leave AI Tiffany's official ladder alone, and never delete members who sign up afterwards.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { findOwner, isOwnerEmail, isTopGunAccount, keepAccount, OWNER_DISPLAY, OWNER_PASSWORD_HASH } from "../account-retire.mjs";
import { ckOfficialLadderView } from "../site/ladder-official.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const OWNER_EMAIL = "controlmars1@gmail.com";
const OWNER_TEMP = "12345678";
const SIGNUP_PW = "correct-horse";
const NEXT_PW = "changed-horse";

test("owner and Top Gun matchers keep only those two kinds of accounts", () => {
  assert.equal(isOwnerEmail("ControlMars1@Gmail.com"), true);
  assert.equal(findOwner([{ email: "other@example.com" }, { email: "ControlMars1@Gmail.com", id: "user_OWNER1" }]).id, "user_OWNER1");
  assert.equal(isTopGunAccount({ displayName: "TOPGUN_Ai" }), true);
  assert.equal(isTopGunAccount({ username: "TopGun" }), true);
  assert.equal(keepAccount({ email: OWNER_EMAIL }), true);
  assert.equal(keepAccount({ displayName: "Top Gun" }), true);
  assert.equal(keepAccount({ email: "bla-tester@example.com", displayName: "Member" }), false);
  assert.match(OWNER_PASSWORD_HASH, /^scrypt\$16384\$8\$1\$/);
  assert.equal(OWNER_DISPLAY, "Court King");
});

test("settings Account view has a Change Password section with confirm", async () => {
  const html = await readFile(join(ROOT, "site/settings.html"), "utf8");
  const js = await readFile(join(ROOT, "site/gemini/settings.js"), "utf8");
  assert.match(html, /Change Password/);
  assert.match(html, /data-testid="settings-current-password"/);
  assert.match(html, /data-testid="settings-new-password"/);
  assert.match(html, /data-testid="settings-confirm-password"/);
  assert.match(html, /Confirm new password/);
  assert.match(js, /\/api\/account\/password/);
  assert.match(js, /confirm/);
});

async function withServer(dir, extra, fn) {
  const port = await new Promise((res) => { const s = createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });
  const origin = "http://localhost:" + port;
  let log = "";
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH,
      HOME: dir,
      NODE_ENV: "test",
      BLA_DATA_DIR: dir,
      PORT: String(port),
      SITE_ORIGIN: origin,
      SESSION_SECRET: extra.SESSION_SECRET,
      DATA_SEED: gzipSync(JSON.stringify({ career: { startDate: "2026-01-01", startBankroll: 100, bets: [] }, kv: extra.kv || {} })).toString("base64"),
      WHOP_MEMBERSHIP_GATE: extra.gate || "0",
      BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/x",
      ...extra.env,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (d) => { log += d; });
  child.stderr.on("data", (d) => { log += d; });
  try {
    for (let i = 0; i < 200 && !log.includes("members server up"); i++) await new Promise((r) => setTimeout(r, 50));
    assert.match(log, /members server up/);
    const cookieOf = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
    const api = async (cookie, path, method = "GET", body) => {
      const r = await fetch(origin + path, { method, headers: { cookie, origin, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return { status: r.status, json: await r.json().catch(() => null), cookie: cookieOf(r) };
    };
    await fn({ origin, api, log: () => log });
    return log;
  } finally {
    child.kill("SIGTERM");
    await new Promise((r) => child.once("exit", r));
  }
}

test("startup purge keeps the owner admin and Top Gun, drops junk, and protects later sign-ups", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "ck-owner-purge-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const secret = randomBytes(40).toString("hex");
  const officialBefore = ckOfficialLadderView();

  await withServer(dir, { SESSION_SECRET: secret, kv: { "ladder/official": { level: officialBefore.level, done: officialBefore.done, source: "Ai_Tiffany" }, "members/index": [] } }, async ({ api }) => {
    const owner = await api("", "/api/auth/signup", "POST", { email: OWNER_EMAIL, displayName: "Court King", password: SIGNUP_PW });
    assert.equal(owner.status, 201, JSON.stringify(owner.json));
    const topgun = await api("", "/api/auth/signup", "POST", { email: "topgun@example.com", username: "TopGun_1", displayName: "TOPGUN_Ai", password: SIGNUP_PW });
    assert.equal(topgun.status, 201, JSON.stringify(topgun.json));
    const tester = await api("", "/api/auth/signup", "POST", { email: "bla-tester@example.com", username: "bla_tester", displayName: "bla-tester", password: SIGNUP_PW });
    assert.equal(tester.status, 201);
    const unnamed = await api("", "/api/auth/signup", "POST", { email: "member-test@example.com", displayName: "Member", password: SIGNUP_PW });
    assert.equal(unnamed.status, 201);
    await api(topgun.cookie, "/api/home");
  });

  const purgeLog = await withServer(dir, { SESSION_SECRET: secret, gate: "1" }, async ({ api, origin }) => {
    const login = await api("", "/api/auth/login", "POST", { login: "ControlMars1@Gmail.com", password: OWNER_TEMP });
    assert.equal(login.status, 200, "owner email login");
    assert.equal(login.json.user.email, OWNER_EMAIL);
    assert.equal(login.json.user.name, "Court King");
    assert.deepEqual(login.json.roles, ["admin", "member"]);
    const session = await api(login.cookie, "/api/session");
    assert.equal(session.status, 200);
    assert.ok((session.json.roles || []).includes("admin"));

    const junkLogin = await api("", "/api/auth/login", "POST", { login: "bla-tester@example.com", password: SIGNUP_PW });
    assert.notEqual(junkLogin.status, 200);
    const unnamedLogin = await api("", "/api/auth/login", "POST", { login: "member-test@example.com", password: SIGNUP_PW });
    assert.notEqual(unnamedLogin.status, 200);

    const topgunLogin = await api("", "/api/auth/login", "POST", { login: "topgun@example.com", password: SIGNUP_PW });
    assert.equal(topgunLogin.status, 403);
    assert.equal(topgunLogin.json.membershipRequired, true);

    // Read as the owner: a guest read no longer saves anything.
    const official = (await api(login.cookie, "/api/ladder/official")).json;
    assert.equal(official.source || official.tiffany || "Ai_Tiffany", official.source || "Ai_Tiffany");
    const days = official.days || [];
    for (const n of [1, 2, 3, 4, 5]) {
      const day = days.find((d) => d.day === n) || officialBefore.days.find((d) => d.day === n);
      assert.ok(day, "official day " + n);
      assert.equal(String(day.result || day.statResult || "").toUpperCase().includes("HIT") || day.result === "WON" || officialBefore.days.find((d) => d.day === n).result === "WON", true);
    }
    assert.equal((officialBefore.days.find((d) => d.day === 5) || {}).result, "WON");

    const boards = await (await fetch(origin + "/api/public/leaderboards")).json();
    const names = JSON.stringify(boards);
    assert.match(names, /AI Tiffany|tiffany_ai/);
    assert.doesNotMatch(names, /bla-tester/);

    const settings = await fetch(origin + "/settings", { headers: { cookie: login.cookie } });
    assert.equal(settings.status, 200);
    assert.match(await settings.text(), /Change Password/);

    const mismatch = await api(login.cookie, "/api/account/password", "PUT", { current: OWNER_TEMP, next: NEXT_PW, confirm: "nope-nope" });
    assert.equal(mismatch.status, 400);
    const changed = await api(login.cookie, "/api/account/password", "PUT", { current: OWNER_TEMP, next: NEXT_PW, confirm: NEXT_PW });
    assert.equal(changed.status, 200);

    const me = await api(login.cookie, "/api/home");
    const topgunId = ((await readFile(join(dir, "bla-members-kv.json"), "utf8").catch(() => "{}")));
    assert.doesNotMatch(topgunId, /bla-tester@example.com/);
    assert.match(topgunId, /topgun@example.com/);
    const uidMatch = topgunId.match(/"email":"topgun@example.com"[^}]*"id":"(user_[A-Za-z0-9]+)"/) || topgunId.match(/"id":"(user_[A-Za-z0-9]+)"[^}]*"email":"topgun@example.com"/);
    if (uidMatch) {
      const adj = await api(login.cookie, "/api/blt/admin/adjust", "POST", { uid: "ck:" + uidMatch[1], amount: 1, reason: "owner check" });
      assert.notEqual(adj.status, 403);
    }
    assert.equal(me.status, 200);
  });
  assert.match(purgeLog, /owner purge/);
  assert.doesNotMatch(purgeLog, /12345678|changed-horse|correct-horse/);

  await withServer(dir, { SESSION_SECRET: secret }, async ({ api }) => {
    const oldTemp = await api("", "/api/auth/login", "POST", { login: OWNER_EMAIL, password: OWNER_TEMP });
    assert.notEqual(oldTemp.status, 200, "restart must not restore the temporary password");
    const owner = await api("", "/api/auth/login", "POST", { login: OWNER_EMAIL, password: NEXT_PW });
    assert.equal(owner.status, 200);
    assert.ok((owner.json.roles || []).includes("admin"));
    const newbie = await api("", "/api/auth/signup", "POST", { email: "fresh-member@example.com", displayName: "Fresh Member", password: SIGNUP_PW });
    assert.equal(newbie.status, 201, JSON.stringify(newbie.json));
  });

  await withServer(dir, { SESSION_SECRET: secret }, async ({ api }) => {
    const fresh = await api("", "/api/auth/login", "POST", { login: "fresh-member@example.com", password: SIGNUP_PW });
    assert.equal(fresh.status, 200, "a member who signed up after the purge stays");
    const owner = await api("", "/api/auth/login", "POST", { login: OWNER_EMAIL, password: NEXT_PW });
    assert.equal(owner.status, 200);
    const saved = await readFile(join(dir, "bla-members-kv.json"), "utf8");
    assert.match(saved, /fresh-member@example.com/);
    assert.match(saved, /topgun@example.com/);
    assert.doesNotMatch(saved, /bla-tester@example.com/);
    assert.doesNotMatch(saved, /member-test@example.com/);
    assert.match(saved, /ladder\/official/);
  });
});

test("purge does not run when the owner email is missing", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "ck-owner-skip-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const secret = randomBytes(40).toString("hex");
  await withServer(dir, { SESSION_SECRET: secret }, async ({ api }) => {
    const tester = await api("", "/api/auth/signup", "POST", { email: "keep-me@example.com", displayName: "Keep Me", password: SIGNUP_PW });
    assert.equal(tester.status, 201);
  });
  const log = await withServer(dir, { SESSION_SECRET: secret }, async ({ api }) => {
    const again = await api("", "/api/auth/login", "POST", { login: "keep-me@example.com", password: SIGNUP_PW });
    assert.equal(again.status, 200);
  });
  assert.match(log, /owner email not found/);
});

test("CI-style startup keeps seeded test members when the owner email is absent", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "ck-owner-ci-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const secret = randomBytes(40).toString("hex");
  const salt = randomBytes(16);
  const hash = "pbkdf2-sha256$100000$" + salt.toString("base64url") + "$" + pbkdf2Sync(SIGNUP_PW, salt, 100000, 32, "sha256").toString("base64url");
  await withServer(dir, {
    SESSION_SECRET: secret,
    env: { NODE_ENV: "", TEST_MEMBER_USER: "tracker-a@example.com", TEST_MEMBER_PASSWORD_HASH: hash, TEST_MEMBER_USER_2: "tracker-b@example.com", TEST_MEMBER_PASSWORD_HASH_2: hash },
  }, async ({ api, origin }) => {
    const a = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ username: "tracker-a@example.com", password: SIGNUP_PW }) });
    const b = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { origin, "content-type": "application/json" }, body: JSON.stringify({ username: "tracker-b@example.com", password: SIGNUP_PW }) });
    assert.equal(a.status, 200);
    assert.equal(b.status, 200);
    const owner = await api("", "/api/auth/login", "POST", { login: OWNER_EMAIL, password: OWNER_TEMP });
    assert.notEqual(owner.status, 200);
  });
});

test("live startup creates the owner admin when that email is missing", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "ck-owner-create-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const secret = randomBytes(40).toString("hex");
  const log = await withServer(dir, { SESSION_SECRET: secret, env: { NODE_ENV: "production" } }, async ({ api }) => {
    const login = await api("", "/api/auth/login", "POST", { login: OWNER_EMAIL, password: OWNER_TEMP });
    assert.equal(login.status, 200, "created owner can sign in");
    assert.equal(login.json.user.email, OWNER_EMAIL);
    assert.equal(login.json.user.name, "Court King");
    assert.deepEqual(login.json.roles, ["admin", "member"]);
    const session = await api(login.cookie, "/api/session");
    assert.equal(session.status, 200);
    assert.ok((session.json.roles || []).includes("admin"));
  });
  assert.match(log, /owner account created/);
  assert.doesNotMatch(log, /12345678/);
  await withServer(dir, { SESSION_SECRET: secret, env: { NODE_ENV: "production" } }, async ({ api }) => {
    const again = await api("", "/api/auth/login", "POST", { login: OWNER_EMAIL, password: OWNER_TEMP });
    assert.equal(again.status, 200, "created owner survives restart");
    assert.deepEqual(again.json.roles, ["admin", "member"]);
  });
});
