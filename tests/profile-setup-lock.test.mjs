// First-time profile setup lock: display name, email, and username stay immutable after setup.
// Run: node --test tests/profile-setup-lock.test.mjs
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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-profile-lock-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_TEST_PAID_EMAILS: "*@example.com",
  ADMIN_EMAILS: "owner-lock@example.com",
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
  const cookieOf = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, cookieOf, stop };
}

test("profile setup markup stays compact and settings locks identity fields", () => {
  const dash = readFileSync(join(ROOT, "site/index.html"), "utf8");
  const setupJs = readFileSync(join(ROOT, "site/gemini/profile-setup.js"), "utf8");
  const setupCss = readFileSync(join(ROOT, "site/gemini/profile-setup.css"), "utf8");
  const settings = readFileSync(join(ROOT, "site/settings.html"), "utf8");
  const profile = readFileSync(join(ROOT, "site/profile.html"), "utf8");
  assert.match(dash, /profile-setup\.js/);
  assert.match(dash, /profile-setup\.css/);
  assert.match(setupJs, /Save &amp; Continue/);
  assert.match(setupJs, /Permanent — once chosen, your display name cannot be changed/);
  assert.match(setupJs, /completeSetup: true/);
  assert.match(setupJs, /setup\.done !== true/);
  assert.match(setupCss, /max-width: 380px/);
  assert.match(setupCss, /ck-upload-pill/);
  assert.match(settings, /href="\/profile"/);
  assert.match(settings, /Display Name, DP, and bankroll % are on/);
  assert.doesNotMatch(settings, /data-testid="settings-email"/);
  assert.doesNotMatch(settings, /data-stake-cap-form/);
  assert.match(profile, /Synced automatically — managed via your membership account/);
  assert.match(profile, /Locked — display names cannot be changed after setup/);
  assert.match(profile, /data-testid="profile-avatar-picker"/);
  assert.match(profile, /data-testid="profile-bankroll"/);
});

test("profile keeps its editor and header but omits the deleted summary", () => {
  const profile = readFileSync(join(ROOT, "site/profile.html"), "utf8");
  const script = readFileSync(join(ROOT, "site/gemini/profile-hub.js"), "utf8");
  assert.doesNotMatch(profile, /ck-profile-hub-card|data-hub-(dp|name|meta|level|units|strike)|Open Settings|View Leaderboards/);
  assert.match(profile, /data-profile-chip/);
  assert.match(profile, /data-testid="profile-edit-card"/);
  assert.match(profile, /href="\/leaderboard"/);
  assert.match(profile, /Save DP/);
  assert.match(script, /fetch\("\/api\/account\/profile"/);
  assert.match(script, /window\.CKProfile\.applyChip\(session\)/);
  assert.match(script, /location\.replace\("\/sign-in"\)/);
  assert.doesNotMatch(script, /data-hub-|\/api\/(home|rocket|ladder\/personal)/);
});

const PHOTO = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test("new members start incomplete, lock display name after setup, and change their DP only by uploading", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "setup@example.com", username: "SetupKing", displayName: "Setup King", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);

    const session = await (await fetch(s.origin + "/api/session", { headers: { cookie } })).json();
    assert.equal(session.profileSetupComplete, false);
    assert.equal(session.displayNameLocked, false);

    const before = await (await fetch(s.origin + "/api/account/profile", { headers: { cookie } })).json();
    assert.equal(before.profileSetupComplete, false);
    assert.equal(before.email, "setup@example.com");
    assert.equal(before.username, "SetupKing");

    const setup = await fetch(s.origin + "/api/account/profile", {
      method: "PUT",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ displayName: "Court Ace", avatar: { kind: "preset", id: "trophy" }, completeSetup: true }),
    });
    assert.equal(setup.status, 200);
    const saved = await setup.json();
    assert.equal(saved.displayName, "Court Ace");
    assert.equal(saved.avatar.id, "crown", "an emoji cannot be chosen; no roster is loaded here, so the ordinary crown shows");
    assert.equal(saved.profileSetupComplete, true);
    assert.equal(saved.displayNameLocked, true);

    const rename = await fetch(s.origin + "/api/account/profile", {
      method: "PUT",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ displayName: "Renamed King", avatar: { kind: "upload", dataUrl: PHOTO } }),
    });
    assert.equal(rename.status, 200);
    const locked = await rename.json();
    assert.equal(locked.displayName, "Court Ace");
    assert.equal(locked.avatar.dataUrl, PHOTO);
    const put = (avatar) => fetch(s.origin + "/api/account/profile", { method: "PUT", headers: { cookie, origin: s.origin, "content-type": "application/json" }, body: JSON.stringify({ avatar }) });
    assert.equal((await put({ kind: "upload", dataUrl: "data:image/png;base64," + "A".repeat(130000) })).status, 400, "too big is refused, not swapped for a crown");
    assert.equal((await put({ kind: "upload", dataUrl: "https://example.com/x.png" })).status, 400);
    const picked = await (await put({ kind: "player", id: "3945274", team: "LAL" })).json();
    assert.notEqual(picked.avatar.kind, "player", "nobody can pick a player head for themselves");
    assert.equal((await (await put({ kind: "upload", dataUrl: PHOTO })).json()).avatar.dataUrl, PHOTO);
    const session2 = await (await fetch(s.origin + "/api/session", { headers: { cookie } })).json();
    assert.equal(session2.avatar.dataUrl, PHOTO);

    const emailChange = await fetch(s.origin + "/api/account/profile", {
      method: "PUT",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "other@example.com", avatar: { kind: "preset", id: "star" } }),
    });
    assert.equal(emailChange.status, 403);

    const usernameChange = await fetch(s.origin + "/api/account/profile", {
      method: "PUT",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ username: "OtherName", avatar: { kind: "preset", id: "star" } }),
    });
    assert.equal(usernameChange.status, 403);

    const after = await (await fetch(s.origin + "/api/account/profile", { headers: { cookie } })).json();
    assert.equal(after.displayName, "Court Ace");
    assert.equal(after.email, "setup@example.com");
    assert.equal(after.username, "SetupKing");
    assert.equal(after.avatar.dataUrl, PHOTO);

    const dash = await fetch(s.origin + "/dashboard", { headers: { cookie } });
    assert.equal(dash.status, 200);
    assert.match(await dash.text(), /profile-setup\.js/);
  } finally {
    await s.stop();
  }
});

test("admin accounts can still rename after profile setup", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "owner-lock@example.com", displayName: "Owner", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);
    const setup = await fetch(s.origin + "/api/account/profile", {
      method: "PUT",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ displayName: "Owner", avatar: { kind: "preset", id: "crown" }, completeSetup: true }),
    });
    assert.equal(setup.status, 200);
    const renamed = await fetch(s.origin + "/api/account/profile", {
      method: "PUT",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ displayName: "Head Office", avatar: { kind: "preset", id: "king" } }),
    });
    assert.equal(renamed.status, 200);
    assert.equal((await renamed.json()).displayName, "Head Office");
  } finally {
    await s.stop();
  }
});
