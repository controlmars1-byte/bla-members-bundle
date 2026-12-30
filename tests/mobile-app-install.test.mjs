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

test("public / and /install landing page follows King & Queen rules, black-and-green theme, 5 real showcases, and never touches member pages", () => {
  const html = read("site/install.html");
  const css = read("site/install.css");
  const js = read("site/install.js");

  assert.match(html, /rel="manifest" href="\/manifest\.webmanifest"/);
  assert.match(html, /rel="apple-touch-icon" href="\/icons\/apple-touch-icon\.png"/);
  assert.match(html, /data-testid="approved-app-preview"/);
  assert.match(html, /class="ck-3d-line ck-3d-white"[^>]*>Every Court<\/span>/);
  assert.match(html, /class="ck-3d-line ck-3d-green"[^>]*>Has A King<\/span>/);
  assert.match(html, /id="ck-wave-canvas"/);
  assert.doesNotMatch(html, /id="ck-wave-toggle"|Pause wave/i);
  assert.match(html, /class="ck-glass-stage"/);
  assert.match(html, /We are NOT selling AI picks\./);
  assert.doesNotMatch(html, /id="king-and-queen"|data-testid="king-queen-section"/);
  assert.match(html, /We Do the Research and <span>Get the Props Ready for You<\/span>/);
  assert.equal((html.match(/class="ck-way-card/g)||[]).length,5);
  assert.equal((html.match(/data-plan-slot=/g)||[]).length,2);
  assert.doesNotMatch(html,/class="ck-promo-strip"|regular Queen Signals|5 full minutes|five full minutes/i);
  for(const key of ["king","queen"]) {
    assert.ok(html.includes('data-live-record="'+key+'"'));
    assert.ok(html.includes('data-record-link="'+key+'"'));
  }
  assert.match(html,/data-live-record-terms/);
  assert.match(html, /5 Ways to Use <span>COURT KINGZ<\/span>/);
  assert.match(html, /The Exact Tools <span>the Owner Uses<\/span>/);
  assert.match(html, /Search the Leaderboard\. <span>Copy What Fits You\.<\/span>/);
  assert.match(html, /Your AI Helper: <span>Alerts, Odds &amp; Tracking<\/span>/);
  assert.match(html, /Play Your Own Ladder, <span>or Follow the AI’s<\/span>/);
  assert.match(html, /Track It All <span>in One Place<\/span>/);
  assert.match(html, /owner’s own formula/);
  assert.match(html, /Play Coins have no cash value/);
  assert.match(html, /COURT KINGZ never places bets or holds betting money/);
  assert.match(html, /Past results do not promise future results\./);
  assert.match(html, /data-testid="free-ladder-section"/);
  assert.match(html, /data-testid="tv-3d-showcase"/);
  assert.match(html, /\/install\/qr\.svg/);
  // Strict rules: never use "filter/filters", never invent hit-rate percentages, never say AI places bets
  assert.doesNotMatch(html, /\bfilters?\b/i);
  assert.doesNotMatch(html, /90% hit rate|100% hit rate|never lose|guaranteed|sure win|proven|Hands-Off Option|can do it for you/i);
  assert.match(html, /\/art\/install\/ck-logo-clean\.webp/);
  assert.ok(existsSync(join(ROOT, "site/art/install/ck-logo-clean.webp")), "clean static logo exists");
  assert.match(html, /class="ck-inst-brand-group"/);
  assert.match(html, /class="ck-kicker ck-hero-kicker ck-header-kicker"/);
  assert.match(css, /\.ck-inst-brand-group/);
  assert.match(css, /\.ck-header-kicker/);
  assert.doesNotMatch(html, /ck-inst-signin-pill|data-auth-cta/);
  assert.doesNotMatch(html, /king[’']s signals/i);
  assert.match(html, /\/#\/\?member=court-kings&amp;view=scorecard/);
  for (const slug of [
    "follow-the-kings-props",
    "do-your-own-research",
    "short-on-time",
    "copy-other-members",
    "ladder-challenge",
  ]) {
    assert.ok(html.includes(`/guide/${slug}`), `install.html links to /guide/${slug}`);
  }
  assert.match(css, /--ck-bg:\s*#06090b/);
  assert.match(css, /--ck-green:\s*#00ff88/);
  assert.match(css, /content-visibility:\s*auto/);
  assert.match(js, /\/api\/public\/signal-records/);
  assert.match(js, /beforeinstallprompt/);
  assert.match(js, /display-mode:\s*standalone/);
  assert.match(js, /IntersectionObserver/);
  assert.doesNotMatch(js, /ck_guest_free_tokens_v1/);
  assert.equal(existsSync(join(ROOT, "site/redblack-landing.html")), false, "old landing page removed");

  const showcaseImages = [
    "site/art/install/approved-shot-charts-baseline.webp",
    "site/art/install/approved-props-baseline.webp",
    "site/art/install/approved-queen-results-baseline.webp",
    "site/art/install/approved-my-progress-baseline.webp",
    "site/art/install/approved-tv-mode-wide.webp",
  ];
  for (const img of showcaseImages) {
    assert.ok(existsSync(join(ROOT, img)), img);
    const size = statSync(join(ROOT, img)).size;
    assert.ok(size > 10_000 && size < 350_000, `${img} size ${size}`);
    const webPath = "/" + img.replace(/^site\//, "");
    assert.ok(html.includes(webPath), `install.html should reference ${webPath}`);
  }

  // Existing dashboard & guest shell never import /install assets
  assert.doesNotMatch(read("site/index.html"), /install\.(css|js)/);
  assert.doesNotMatch(read("site/public-shell.js"), /install\.(css|js)/);
});

test("My Progress neon boxes, member-only tokens, and 3D Neon TV Mode Ladder Court are wired cleanly", () => {
  const progJs = read("site/gemini/progress-coins.js");
  const progCss = read("site/gemini/progress-coins.css");
  const tokenJs = read("site/gemini/token-board.js");
  const publicShell = read("site/public-shell.js");
  const tvJs = read("site/gemini/tv-3d-court.js");
  const tvCss = read("site/gemini/tv-3d-court.css");
  const indexHtml = read("site/index.html");

  for (const jsFile of [
    "site/gemini/progress-coins.js",
    "site/gemini/token-board.js",
    "site/gemini/tv-3d-court.js",
    "site/public-shell.js",
    "site/install.js",
  ]) {
    execFileSync(process.execPath, ["--check", jsFile], { cwd: ROOT });
  }

  // My Progress neon quick-boxes: Shot Charts and 3D TV Mode were taken out (owner, 28 Dec 2026)
  assert.match(progJs, /ck-prog3d-extras/);
  assert.doesNotMatch(progJs, /Shot Charts/);
  assert.match(progJs, /Queen Alt/);
  assert.doesNotMatch(progJs, /3D TV Mode/);
  assert.match(progJs, /"King Props"/); // in place of Free Tokens (owner, 28 Dec 2026)
  assert.match(progJs, /is-hit[\s\S]*is-miss/);
  assert.match(progCss, /\.is-hit \{ color: #4dffa0; \}[\s\S]*\.is-miss \{ color: #ff6b6b; \}/);
  assert.doesNotMatch(progJs, /ladder\/tokens|prog-box-free-tokens/);
  assert.match(progCss, /\.ck-prog3d-extras/);
  assert.match(progCss, /grid-column:\s*auto\s*!important/);

  // No automatic guest token carry-over
  assert.doesNotMatch(tokenJs, /ck_guest_free_tokens_v1/);
  assert.doesNotMatch(publicShell, /ck_guest_free_tokens_v1/);

  // 3D Neon TV Mode & 3D Ladder Challenge Court View (with Swoosh + Coin alerts)
  assert.match(tvJs, /tv3d-ladder-court/);
  assert.match(tvJs, /triggerStatSwoop/);
  assert.match(tvJs, /swoosh/i);
  assert.match(tvJs, /coin/i);
  assert.match(tvCss, /ck-tv-neon-3d/);
  assert.match(indexHtml, /\/gemini\/tv-3d-court\.css/);
  assert.match(indexHtml, /\/gemini\/tv-3d-court\.js/);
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

test("live /, /install, /install/qr.svg, and /m PWA start_url routes work for both guests and signed-in members", async (t) => {
  const s = await startTestServer();
  t.after(s.stop);

  // 1. Guest gets the King & Queen black-and-green landing page at both / and /install
  for (const path of ["/", "/install"]) {
    const guestInstall = await fetch(s.origin + path, { redirect: "manual" });
    assert.equal(guestInstall.status, 200, path);
    assert.match(guestInstall.headers.get("content-type") || "", /text\/html/);
    const guestHtml = await guestInstall.text();
    assert.match(guestHtml, /Every Court<\/span>[\s\S]*Has A King<\/span>/);
  }

  const qrRes = await fetch(s.origin + "/install/qr.svg");
  assert.equal(qrRes.status, 200);
  assert.match(qrRes.headers.get("content-type") || "", /image\/svg\+xml/);
  const qrSvg = await qrRes.text();
  assert.match(qrSvg, /<svg[\s>]/);
  assert.match(qrSvg, /#00ff88/i);

  const recRes = await fetch(s.origin + "/api/public/signal-records");
  assert.equal(recRes.status, 200);
  const recJson = await recRes.json();
  assert.equal(recJson.guest, true);
  assert.equal(typeof recJson.king?.decided, "number");
  assert.equal(typeof recJson.queen?.decided, "number");

  for (const slug of [
    "follow-the-kings-props",
    "do-your-own-research",
    "short-on-time",
    "copy-other-members",
    "ladder-challenge",
  ]) {
    const gRes = await fetch(s.origin + `/guide/${slug}`, { redirect: "manual" });
    assert.equal(gRes.status, 200, `/guide/${slug}`);
    assert.match(gRes.headers.get("content-type") || "", /text\/html/, `/guide/${slug}`);
  }

  // 2. Guest hitting /m (manifest start_url) redirects cleanly to /sign-in
  const guestM = await fetch(s.origin + "/m", { redirect: "manual" });
  assert.equal(guestM.status, 302);
  assert.equal(guestM.headers.get("location"), "/sign-in");

  // 3. Signed-in member can STILL open /install directly while / redirects to /dashboard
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

  const memberRoot = await fetch(s.origin + "/", { headers: { cookie }, redirect: "manual" });
  assert.equal(memberRoot.status, 302);
  assert.equal(memberRoot.headers.get("location"), "/dashboard");

  const memberInstall = await fetch(s.origin + "/install", {
    headers: { cookie },
    redirect: "manual",
  });
  assert.equal(memberInstall.status, 200);

  // 4. Signed-in member launching /m receives the dashboard HTML shell
  const memberM = await fetch(s.origin + "/m", {
    headers: { cookie },
    redirect: "manual",
  });
  assert.equal(memberM.status, 200);
});

test("landing pitch video has a fixed box, starts muted inline, and is served in byte ranges for iPhone", async (t) => {
  const html = read("site/install.html");
  const css = read("site/install.css");
  const tag = html.match(/<video[\s\S]*?>/)[0];
  assert.match(tag, /\bmuted\b[\s\S]*\bplaysinline\b/);
  assert.match(css, /\.ck-pitch-video \{[^}]*aspect-ratio: 9 \/ 16/);
  assert.match(css, /\.ck-pitch-video video \{[^}]*object-fit: cover/);
  assert.match(tag, /\/art\/install\/the-tracking-game\.[0-9a-f]{12}\.mp4/);
  const src = tag.match(/src="([^"]+\.mp4)"/)[1];
  const size = statSync(join(ROOT, "site", src)).size;
  assert.ok(size < 5_000_000, `video size ${size}`);

  const s = await startTestServer();
  t.after(s.stop);
  const get = (range) => fetch(s.origin + src, { headers: range ? { range } : {} });
  const probe = await get("bytes=0-1");
  assert.equal(probe.status, 206);
  assert.equal(probe.headers.get("content-range"), `bytes 0-1/${size}`);
  assert.equal((await probe.arrayBuffer()).byteLength, 2);
  const tail = await get("bytes=-10");
  assert.equal(tail.status, 206);
  assert.equal((await tail.arrayBuffer()).byteLength, 10);
  assert.equal((await get(`bytes=${size}-`)).status, 416);
  const whole = await get();
  assert.equal(whole.status, 200);
  assert.equal(whole.headers.get("accept-ranges"), "bytes");
  assert.equal((await whole.arrayBuffer()).byteLength, size);
  assert.match((await fetch(s.origin + "/art/install/landing-pitch.vtt")).headers.get("content-type"), /text\/vtt/);
});
