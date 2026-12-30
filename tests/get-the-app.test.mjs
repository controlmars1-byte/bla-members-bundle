// Standalone public /get-the-app install page, QR code verification, PWA launch flow, and zero-regression checks.
// Run: node --test tests/get-the-app.test.mjs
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
import QRCode from "qrcode";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-get-the-app-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));

const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_TEST_PAID_EMAILS: "*@example.com",
};

const freePort = () =>
  new Promise((res) => {
    const s = createServer();
    s.listen(0, () => {
      const p = s.address().port;
      s.close(() => res(p));
    });
  });

async function startServer() {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: work,
    env: {
      ...process.env,
      ...env0,
      PORT: String(port),
      SITE_ORIGIN: origin,
      BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (d) => {
    output += String(d);
  });
  child.stderr.on("data", (d) => {
    output += String(d);
  });
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("server did not start: " + output)), 20000);
    child.stdout.on("data", (d) => {
      if (String(d).includes("members server up")) {
        clearTimeout(t);
        res();
      }
    });
    child.once("exit", (c) => rej(new Error("server exited " + c + ": " + output)));
  });
  const stop = () =>
    new Promise((res) => {
      child.once("exit", res);
      child.kill("SIGTERM");
    });
  return { origin, stop };
}

async function createPaidMemberCookie(origin) {
  const email = "pwamember" + Date.now() + "@example.com";
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName: "PWA Member", password: "correct-horse" }),
  });
  assert.equal(created.status, 201, "paid member test signup succeeds");
  const cookie = created.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");
  assert.match(cookie, /=/, "session cookie issued");
  return cookie;
}

test("/get-the-app serves standalone public install page, production QR code, and valid PWA assets", async () => {
  const expectedQr = await QRCode.toString("https://court-kingz.com/get-the-app", {
    type: "svg",
    errorCorrectionLevel: "M",
    margin: 2,
    width: 240,
    color: { dark: "#090A0C", light: "#FFFFFF" },
  });
  const committedQr = readFileSync(join(ROOT, "site/get-the-app-qr.svg"), "utf8");
  assert.equal(committedQr, expectedQr, "committed QR SVG encodes https://court-kingz.com/get-the-app");

  const s = await startServer();
  try {
    const guestRes = await fetch(s.origin + "/get-the-app", { redirect: "manual" });
    assert.equal(guestRes.status, 200);
    assert.match(guestRes.headers.get("content-type") || "", /text\/html/);
    assert.equal(guestRes.headers.get("x-frame-options"), "DENY");
    assert.equal(guestRes.headers.get("x-content-type-options"), "nosniff");
    const html = await guestRes.text();

    assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest"/);
    assert.match(html, /<link rel="apple-touch-icon" href="\/icons\/apple-touch-icon\.png"/);
    assert.match(html, /<link rel="canonical" href="https:\/\/court-kingz\.com\/get-the-app"/);
    assert.match(html, /navigator\.serviceWorker\.register\("\/sw\.js"\)/);
    assert.match(html, /src="\/get-the-app-qr\.svg"/);
    assert.match(html, /https:\/\/court-kingz\.com\/get-the-app/);
    assert.match(html, /Add to Home Screen/);
    assert.match(html, /Install app/);
    assert.match(html, /Play Coins/i);
    assert.match(html, /never places real-money bets/i);
    assert.doesNotMatch(html, /guaranteed|sure win|proven/i);

    for (const asset of ["/get-the-app.css", "/get-the-app.js", "/get-the-app-qr.svg", "/manifest.webmanifest", "/sw.js"]) {
      const r = await fetch(s.origin + asset);
      assert.equal(r.status, 200, asset);
    }

    const manifestRes = await fetch(s.origin + "/manifest.webmanifest");
    const manifest = await manifestRes.json();
    assert.equal(manifest.name, "COURT KINGZ");
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.start_url, "/m");
    assert.equal(manifest.scope, "/");
    for (const icon of [...manifest.icons.map((i) => i.src), "/icons/apple-touch-icon.png"]) {
      const ir = await fetch(s.origin + icon);
      assert.equal(ir.status, 200, icon);
      assert.match(ir.headers.get("content-type") || "", /image\/png/);
    }

    // Signed-out PWA launch (/m) and protected routes still gate to /sign-in with no-store.
    for (const gated of ["/m", "/app", "/dashboard", "/profile", "/settings", "/info"]) {
      const r = await fetch(s.origin + gated, { redirect: "manual" });
      assert.equal(r.status, 302, gated + " redirects signed-out user");
      assert.equal(r.headers.get("location"), "/sign-in");
      assert.equal(r.headers.get("cache-control"), "no-store");
    }

    // Signed-in member can still open /get-the-app (e.g. on desktop to scan QR) AND launch /m into the dashboard.
    const cookie = await createPaidMemberCookie(s.origin);
    const memberGetApp = await fetch(s.origin + "/get-the-app", {
      headers: { cookie },
      redirect: "manual",
    });
    assert.equal(memberGetApp.status, 200, "signed-in member can view /get-the-app QR page");

    const memberLaunch = await fetch(s.origin + "/m", {
      headers: { cookie },
      redirect: "manual",
    });
    assert.equal(memberLaunch.status, 200, "signed-in member launching /m receives dashboard");
    const launchHtml = await memberLaunch.text();
    assert.equal(launchHtml, await (await fetch(s.origin + "/dashboard", { headers: { cookie } })).text());
    assert.match(launchHtml, /<div id="root">/);
  } finally {
    await s.stop();
  }
});
