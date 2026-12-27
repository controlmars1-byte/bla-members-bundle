import test from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, statSync } from "node:fs";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

async function startTestServer() {
  const probe = createServer();
  await new Promise((r) => probe.listen(0, "127.0.0.1", r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const origin = `http://localhost:${port}`;
  let out = "";
  const seed = gzipSync(
    JSON.stringify({
      career: { startDate: "2026-12-01", startBankroll: 100, bets: [] },
      kv: { "members/index": [] },
    })
  ).toString("base64");
  const proc = spawn(process.execPath, ["server.mjs"], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      NODE_ENV: "test",
      BLA_DATA_DIR: mkdtempSync(join(tmpdir(), "ck-install-test-")),
      PORT: String(port),
      SITE_ORIGIN: origin,
      SESSION_SECRET: randomBytes(36).toString("base64url"),
      WHOP_TEST_PAID_EMAILS: "*@example.com",
      BLA_LADDER_NO_TIMER: "1",
      BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json",
      DATA_SEED: seed,
    },
  });
  proc.stdout.on("data", (d) => (out += d));
  proc.stderr.on("data", (d) => (out += d));
  for (let i = 0; i < 300 && !out.includes("members server up"); i++) {
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.match(out, /members server up/);
  return { origin, stop: () => proc.kill("SIGKILL") };
}

test("standalone /install page uses exact approved layout baselines without touching existing site pages", () => {
  const html = read("site/install.html");
  const css = read("site/install.css");
  const js = read("site/install.js");

  assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(html, /rel="apple-touch-icon" href="\/icons\/apple-touch-icon\.png"/);
  assert.match(html, /data-testid="approved-app-preview"/);
  assert.match(html, /\/art\/install\/approved-props-baseline\.webp/);
  assert.match(html, /\/art\/install\/approved-arena-baseline\.webp/);
  assert.match(html, /\/install\/qr\.svg/);
  assert.match(css, /--inst-bg:\s*#040B09/);
  assert.match(js, /beforeinstallprompt/);
  assert.match(js, /display-mode:\s*standalone/);

  for (const img of [
    "site/art/install/approved-props-baseline.webp",
    "site/art/install/approved-arena-baseline.webp",
  ]) {
    assert.ok(existsSync(join(ROOT, img)), img);
    const size = statSync(join(ROOT, img)).size;
    assert.ok(size > 10_000 && size < 300_000, `${img} size ${size}`);
  }

  // Existing dashboard & guest shell never import /install assets
  assert.doesNotMatch(read("site/index.html"), /install\.(css|js)/);
  assert.doesNotMatch(read("site/public-shell.js"), /install\.(css|js)/);
});

test("Capacitor native mobile-app shell points strictly to https://court-kingz.com and passes verification", () => {
  execFileSync(process.execPath, ["mobile-app/scripts/sync-assets.mjs"], { cwd: ROOT });
  execFileSync(process.execPath, ["mobile-app/scripts/verify-shell.mjs"], { cwd: ROOT });
  execFileSync(process.execPath, ["--check", "mobile-app/www/native-bridge.js"], { cwd: ROOT });
  execFileSync(process.execPath, ["--check", "site/install.js"], { cwd: ROOT });

  const cap = JSON.parse(read("mobile-app/capacitor.config.json"));
  assert.equal(cap.appId, "com.courtkingz.app");
  assert.equal(cap.server.url, "https://court-kingz.com");
  assert.equal(cap.server.cleartext, false);
  assert.equal(cap.server.errorPath, "offline.html");

  const bridge = read("mobile-app/www/native-bridge.js");
  assert.match(bridge, /enablePushNotifications/);
  assert.match(bridge, /authenticateBiometric/);
  assert.match(bridge, /resolveDeepLinkPath/);

  const privacy = read("mobile-app/ios-config/PrivacyInfo.xcprivacy");
  assert.match(privacy, /NSPrivacyTracking/);
});

test("live /install, /install/qr.svg, and /m PWA start_url routes work for both guests and signed-in members", async (t) => {
  const s = await startTestServer();
  t.after(s.stop);

  // 1. Guest can open /install and fetch /install/qr.svg
  const guestInstall = await fetch(s.origin + "/install", { redirect: "manual" });
  assert.equal(guestInstall.status, 200);
  assert.match(guestInstall.headers.get("content-type") || "", /text\/html/);
  const guestHtml = await guestInstall.text();
  assert.match(guestHtml, /INSTALL <span>COURT KINGZ\.<\/span>/);

  const qrRes = await fetch(s.origin + "/install/qr.svg");
  assert.equal(qrRes.status, 200);
  assert.match(qrRes.headers.get("content-type") || "", /image\/svg\+xml/);
  const qrSvg = await qrRes.text();
  assert.match(qrSvg, /<svg[\s>]/);

  // 2. Guest hitting /m (manifest start_url) redirects cleanly to /sign-in
  const guestM = await fetch(s.origin + "/m", { redirect: "manual" });
  assert.equal(guestM.status, 302);
  assert.equal(guestM.headers.get("location"), "/sign-in");

  // 3. Signed-in member can STILL open /install directly (no forced redirect away from installer!)
  const signup = await fetch(s.origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin: s.origin, "content-type": "application/json" },
    body: JSON.stringify({
      email: "installer@example.com",
      displayName: "InstallerMember",
      password: "correct-horse-battery",
    }),
  });
  assert.equal(signup.status, 201);
  const cookie = signup.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

  const memberInstall = await fetch(s.origin + "/install", {
    headers: { cookie },
    redirect: "manual",
  });
  assert.equal(memberInstall.status, 200);

  // 4. Signed-in member launching /m opens the exact approved /dashboard#/?member=court-kings layout
  const memberM = await fetch(s.origin + "/m", {
    headers: { cookie },
    redirect: "manual",
  });
  assert.equal(memberM.status, 302);
  assert.equal(memberM.headers.get("location"), "/dashboard#/?member=court-kings");
});
