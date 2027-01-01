// Red and black COURT KINGZ landing page at /, with the previous home moved to /signup.
// Run: node --test tests/redblack-landing.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-redblack-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
symlinkSync(join(ROOT, "king-prop-replay.mjs"), join(work, "king-prop-replay.mjs"));
symlinkSync(join(ROOT, "king-followup.mjs"), join(work, "king-followup.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_TEST_PAID_EMAILS: "*@example.com",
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
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, stop };
}

const ASSETS = [
  "ck-signup-hero-redblack-16x9.webp",
  "ck-top20-hero-redblack-16x9.webp",
  "ck-whop-landing-layout-redblack-9x16.webp",
  "ck-whop-cover-redblack-16x9.webp",
  "ck-whop-banner-redblack-3x1.webp",
  "ck-logo-navbar-redblack.webp",
  "ck-hdr-climb-the-ladder.webp",
  "ck-hdr-copy-the-top-20.webp",
  "ck-box-01-ladder.webp",
  "ck-box-02-ai-prep.webp",
  "ck-box-03-top20.webp",
  "ck-box-04-learn-riskfree.webp",
  "ck-box-05-vegas-lines.webp",
  "ck-box-06-disciplined-pro.webp",
  "ck-box-07-see-receipts.webp",
  "ck-box-08-big-screen-tv.webp",
  "ck-box-09-point-score.webp",
  "ck-box-10-stop-parlays-club.webp",
  "ck-top20-panel-01-browse.webp",
  "ck-top20-panel-02-copy.webp",
  "ck-top20-panel-03-play-coins.webp",
  "ck-ui-cta-backplate-red.webp",
  "ck-badge-18plus-play-coins.webp",
  "ck-icon-member-avatar.webp",
  "ck-mini-01-ladder.webp",
  "ck-mini-02-ai-slips.webp",
  "ck-mini-03-top20.webp",
  "ck-mini-04-tv-mode.webp",
  "ck-mini-05-results.webp",
  "ck-mini-06-point-score.webp",
];

test("the finished Gemini webp set is committed and served", async () => {
  const files = readdirSync(join(ROOT, "site/assets/landing-redblack")).filter((name) => name.endsWith(".webp")).sort();
  assert.deepEqual(files, [...ASSETS].sort());
  const s = await startServer();
  try {
    for (const name of ASSETS) {
      const res = await fetch(s.origin + "/assets/landing-redblack/" + name);
      assert.equal(res.status, 200, name);
      assert.equal(res.headers.get("content-type"), "image/webp", name);
    }
  } finally {
    await s.stop();
  }
});

test("guest / uses the King & Queen black-and-green landing page and removes the old landing page", async () => {
  const html = readFileSync(join(ROOT, "site/install.html"), "utf8");
  const css = readFileSync(join(ROOT, "site/install.css"), "utf8");
  assert.match(css, /--ck-bg:\s*#06090b/);
  assert.match(css, /--ck-green:\s*#00ff88/);
  assert.match(html, /Every Court<\/span>[\s\S]*Has A King<\/span>/);
  assert.match(html, /We are NOT selling AI picks\./);
  assert.match(html, /data-testid="approved-app-preview"/);
  assert.match(html, /href="#join-and-faq"[^>]*data-testid="landing-main-cta"/);
  assert.match(html, /href="\/join"[^>]*data-testid="landing-free-cta"/);
  assert.match(html, /href="\/sign-in"/);
  assert.doesNotMatch(html, /guaranteed|sure win|proven|\bfilters?\b/i);
  assert.doesNotMatch(html, /id="ladder-level-grid"|ladder-level-card|REWARD UNLOCKED|Climb odds|Base odds/);

  const s = await startServer();
  try {
    const landing = await (await fetch(s.origin + "/")).text();
    assert.match(landing, /Every Court<\/span>[\s\S]*Has A King<\/span>/);
    assert.match(landing, /See All Plans/i);
    assert.match(landing, /Start Free, No Card/i);
    assert.match(landing, /Already a member\? <a href="\/sign-in">Sign in<\/a>/);
    const oldLanding = await fetch(s.origin + "/redblack-landing.html", { redirect: "manual" });
    assert.equal(oldLanding.status, 404, "old redblack-landing.html is removed");
    const signup = await (await fetch(s.origin + "/signup")).text();
    assert.match(signup, /KNOW THE GAME/);
    assert.match(signup, /30 Day Free Ladder Trial/);
    assert.match(signup, /href="\/join"/);
    assert.match(signup, /href="\/membership\/checkout\/monthly"/);
    assert.match(signup, /href="\/membership\/checkout\/lifetime"/);
    const boards = await fetch(s.origin + "/api/public/leaderboards");
    assert.equal(boards.status, 200);
    const sigRes = await fetch(s.origin + "/api/public/signal-records");
    assert.equal(sigRes.status, 200);
    const sig = await sigRes.json();
    assert.equal(sig.guest, true);
    assert.ok(sig.king && typeof sig.king.decided === "number");
    assert.ok(sig.queen && typeof sig.queen.decided === "number");
  } finally {
    await s.stop();
  }
});
