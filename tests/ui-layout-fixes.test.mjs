// Targeted Court Kingz UI/layout fixes: arena overlays, mobile nav, style g, props width, Gemini challenge.
// Run: node --test tests/ui-layout-fixes.test.mjs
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

let ckTestCookieSeq = 0;
async function ckTestCookie(origin) {
  const email = "viewer" + Date.now() + "x" + (ckTestCookieSeq++) + "@example.com";
  const created = await fetch(origin + "/api/auth/signup", {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify({ email, displayName: "Viewer " + ckTestCookieSeq, password: "correct-horse" }),
  });
  return created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
}


const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-ui-fixes-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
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

test("landing arena keeps the 3D canvas and hides overlay labels", async () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  assert.match(html, /id="hero-canvas"/);
  assert.match(html, /id="hero-canvas-shell"/);
  assert.match(html, /triggerHeroBounce/);
  assert.match(html, /hero-bounce-badge/);
  assert.doesNotMatch(html, /title="Click or hover to bounce the 3D basketball!"/);
  assert.match(html, /#hero-canvas-shell > \.pointer-events-none/);
  assert.match(html, /display: none !important/);
  assert.match(html, /Interactive 3D Arena/);
  assert.match(html, /Gold COURT KINGZ crown sitting on the basketball/);
  assert.match(html, /SphereGeometry\(0\.62, 32, 32\)/);
  assert.match(html, /Click court to trigger bounce/);
  assert.match(html, /\$1\.35 min odds/);
  assert.doesNotMatch(html, /x1\.1 → x5\.0/);
  assert.match(html, /READY/);
});

test("mobile hamburger assets are wired on every listed Court Kingz page", async () => {
  const navJs = readFileSync(join(ROOT, "site/gemini/ck-nav.js"), "utf8");
  const navCss = readFileSync(join(ROOT, "site/gemini/ck-emerald.css"), "utf8");
  assert.match(navJs, /☰/);
  assert.match(navJs, /data-ck-nav-toggle/);
  assert.match(navJs, /ck-nav-drawer/);
  assert.match(navCss, /@media \(max-width: 900px\)/);
  assert.match(navCss, /flex-wrap: nowrap/);
  assert.match(navCss, /\.ck-nav-toggle/);

  const pages = [
    "site/landing.html",
    "site/challenge-center.html",
    "site/leaderboard.html",
    "site/bot.html",
    "site/settings.html",
    "site/info.html",
    "site/index.html",
  ];
  for (const page of pages) {
    const html = readFileSync(join(ROOT, page), "utf8");
    assert.match(html, /\/gemini\/ck-nav\.js/, page);
    assert.match(html, /\/gemini\/ck-emerald\.css/, page);
  }
});

test("dashboard accepts Emerald & Gold Glass and defaults to style g", () => {
  const html = readFileSync(join(ROOT, "site/index.html"), "utf8");
  const bundle = readFileSync(join(ROOT, "site/assets/index-e710ec1d32.js"), "utf8");
  assert.match(html, /localStorage\.getItem\('npb\.mb\.style'\) \|\| 'g'/);
  assert.match(html, /\^\[cdfng\]\$/);
  assert.match(bundle, /fu=\[\{id:"g",label:"Emerald & Gold Glass"\},\{id:"f",label:"Arena"\},\{id:"c",label:"Pro"\},\{id:"d",label:"Glass"\},\{id:"n",label:"Neon"\}\]/);
  assert.match(bundle, /catch\{\}return"g"\}function \$w/);
  assert.match(bundle, /function ei\(\)\{[^}]*\$w\("g"\)/, "every member page is fixed to style g");
  assert.doesNotMatch(bundle, /fu=\[\{id:"f",label:"Arena"\},\{id:"c",label:"Pro"\},\{id:"d",label:"Glass"\},\{id:"n",label:"Neon"\}\]/);
});

test("props dashboard CSS uses the full width and blocks horizontal scrolling", () => {
  const glass = readFileSync(join(ROOT, "site/theme/ck-emerald-glass.css"), "utf8");
  const prism = readFileSync(join(ROOT, "site/theme/ck-prism.css"), "utf8");
  assert.match(glass, /table-layout: fixed/);
  assert.match(glass, /overflow-x: hidden/);
  assert.match(glass, /html\.ck-guest \.cks-grid/);
  assert.match(prism, /width: calc\(100% - 16px\)/);
  assert.doesNotMatch(prism, /min\(1180px/);
});

test("Emerald Glass player names and side-panel filters stay crisp white", () => {
  const glass = readFileSync(join(ROOT, "site/theme/ck-emerald-glass.css"), "utf8");
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-player-name,[\s\S]*color: #ffffff !important/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-slip-player,/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-drawer-hero \.cks-player-name,/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-player-name \.cks-q-badge \{[\s\S]*color: #f8c16c !important/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-rail \.cks-nav-btn,/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-rail \.cks-fsec-toggle,/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-rail \.cks-select,/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-filters-dialog \.cks-btn,/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-filters-dialog \.cks-btn-gold,[\s\S]*color: #ffffff !important/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-check-item,/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-check-item span,/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-badge \{[\s\S]*color: #ffffff !important/);
});

test("Props filter rows, count pills, and dark emerald cards stay readable after Prism", () => {
  const html = readFileSync(join(ROOT, "site/index.html"), "utf8");
  const board = readFileSync(join(ROOT, "site/court-kings/board.css"), "utf8");
  const prism = readFileSync(join(ROOT, "site/theme/ck-prism.css"), "utf8");
  const glass = readFileSync(join(ROOT, "site/theme/ck-emerald-glass.css"), "utf8");
  const boardJs = readFileSync(join(ROOT, "site/court-kings/board.js"), "utf8");
  const stylesheetHrefs = [...html.matchAll(/<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"/g)].map((m) => m[1]);

  assert.equal(stylesheetHrefs.at(-1).split("?")[0], "/theme/ck-prism.css");
  assert.match(boardJs, /<span>-28 min \(Under\)<\/span>/);
  assert.match(boardJs, /<span>Hide rising min<\/span>/);
  assert.match(boardJs, /<span>Tough defence<\/span>/);
  assert.match(boardJs, /<span>10\+ games<\/span>/);
  assert.match(boardJs, /<span>Low per-36 \(Bottom 25%\)<\/span>/);
  assert.match(boardJs, /<span class="cks-badge">/);
  assert.match(boardJs, /class="cks-check-item/);
  assert.match(board, /\.cks-check-item \{[\s\S]*color: var\(--cks-text\);/);
  assert.match(board, /\.cks-badge \{[\s\S]*color: var\(--cks-text\);/);

  assert.match(prism, /html:is\(\[data-mb-style="g"\], \[data-mb-style="c"\], \[data-mb-style="f"\], \[data-mb-style="n"\], \[data-mb-style="d"\]\) \.cks-root,/);
  assert.match(prism, /--cks-panel: rgba\(8, 22, 16, 0\.92\) !important;/);
  assert.match(prism, /--cks-card: #0d2219 !important;/);
  assert.match(prism, /\.cks-search-filter-row,/);
  assert.match(prism, /\.cks-game-card,/);
  assert.match(prism, /\.cks-qs-chip,/);
  assert.match(prism, /\.cks-toolbar,/);
  assert.match(prism, /\.cks-bcard,/);
  assert.match(prism, /\.cks-mcard,/);
  assert.match(prism, /\.cks-check-item,/);
  assert.match(prism, /\.cks-check-item span,/);
  assert.match(prism, /\.cks-filters-dialog \.cks-check-item,/);
  assert.match(prism, /\.cks-filters-dialog \.cks-badge,/);
  assert.match(prism, /\.cks-badge \{[\s\S]*color: #ffffff !important;/);
  assert.match(prism, /\.cks-player-name,/);
  assert.match(prism, /\.cks-search::placeholder \{[\s\S]*color: #cbd5e1 !important;/);
  assert.match(prism, /background: rgba\(8, 22, 16, 0\.92\) !important;/);
  assert.match(prism, /html\[data-mb-style="d"\] \.cks-search-filter-row \.cks-btn,/);
  assert.match(prism, /html\[data-mb-style="d"\] \.cks-top-right-tools \.cks-btn,/);
  assert.match(prism, /\.ckx-mode-btn\.is-active \{[\s\S]*background: #0d2219 !important;/);
  assert.match(glass, /--cks-card: #0d2219;/);
  assert.match(glass, /html:is\(\[data-mb-style="c"\], \[data-mb-style="f"\], \[data-mb-style="n"\], \[data-mb-style="d"\]\) :is\(/);
});

test("props-picks MutationObserver is guarded, debounced, and does not observe documentElement raw", () => {
  const src = readFileSync(join(ROOT, "site/gemini/props-picks.js"), "utf8");
  assert.match(src, /let painting = false/);
  assert.match(src, /setTimeout\(\(\) => \{[\s\S]*paintSlipTallies\(\);[\s\S]*\}, 150\)/);
  assert.match(src, /tallyObs\.observe\(\s*document\.body/);
  assert.doesNotMatch(src, /observe\(\s*document\.documentElement,\s*\{\s*childList:\s*true,\s*subtree:\s*true\s*\}/);
  assert.match(src, /ck-picks-panel/);
  assert.match(src, /if \(tally\.textContent !== next\) tally\.textContent = next/);
  assert.match(src, /tallyObs\.disconnect\(\)/);
});

test("Court Kings My Progress sits under the header without a body-level picks spacer", () => {
  const src = readFileSync(join(ROOT, "site/gemini/props-picks.js"), "utf8");
  const css = readFileSync(join(ROOT, "site/public-shell.css"), "utf8");
  assert.doesNotMatch(src, /querySelector\("\.mb-main"\) \|\| document\.body/);
  assert.match(src, /if \(!host\) return;/);
  assert.match(css, /body > #ck-props-picks \{\s*display: none !important;/);
});

test("ck-nav guards duplicate header binding and debounces its observer", () => {
  const navJs = readFileSync(join(ROOT, "site/gemini/ck-nav.js"), "utf8");
  assert.match(navJs, /if \(header\.dataset\.ckNavBound === "1"\) return;/);
  assert.match(navJs, /header\.dataset\.ckNavBound = "1";/);
  const boundAt = navJs.indexOf('header.dataset.ckNavBound = "1"');
  const listenerAt = navJs.indexOf('toggle.addEventListener("click"');
  assert.ok(boundAt >= 0 && listenerAt > boundAt, "ckNavBound must be set before click listeners");
  assert.match(navJs, /setTimeout\(\(\) => \{[\s\S]*boot\(\);[\s\S]*\}, 120\)/);
  assert.match(navJs, /obs\.observe\(\s*document\.body/);
  assert.doesNotMatch(navJs, /observe\(\s*document\.documentElement,\s*\{\s*childList:\s*true,\s*subtree:\s*true\s*\}/);
});

test("Emerald Glass keeps backdrop blur off repeating rows and the filters portal", () => {
  const glass = readFileSync(join(ROOT, "site/theme/ck-emerald-glass.css"), "utf8");
  const emerald = readFileSync(join(ROOT, "site/gemini/ck-emerald.css"), "utf8");
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-topbar,[\s\S]*backdrop-filter: blur\(8px\)/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-root,[\s\S]*html \.cks-filters-portal,[\s\S]*backdrop-filter: none !important/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-card,/);
  assert.doesNotMatch(glass, /backdrop-filter: blur\(16px\)/);
  assert.match(emerald, /\.ck-glass \{[\s\S]*backdrop-filter: blur\(8px\)/);
  assert.doesNotMatch(emerald, /backdrop-filter: blur\(18px\)/);
});

test("closed .ck-nav-drawer cannot intercept clicks", () => {
  const navCss = readFileSync(join(ROOT, "site/gemini/ck-emerald.css"), "utf8");
  const shellCss = readFileSync(join(ROOT, "site/public-shell.css"), "utf8");
  assert.match(navCss, /\.ck-nav-drawer \{[\s\S]*pointer-events:\s*none;[\s\S]*visibility:\s*hidden;/);
  assert.match(navCss, /\.ck-nav-drawer\.is-open \{[\s\S]*pointer-events:\s*auto;[\s\S]*visibility:\s*visible;/);
  assert.match(shellCss, /\.ck-public-nav \.ck-nav-drawer:not\(\.is-open\) \{[\s\S]*pointer-events:\s*none;[\s\S]*visibility:\s*hidden;/);
  assert.match(shellCss, /\.ck-public-nav \.ck-nav-drawer\.is-open \{[\s\S]*pointer-events:\s*auto;[\s\S]*visibility:\s*visible;/);
});

test("dashboard challenge hashes open the Gemini 3D ladder Challenge Center", async () => {
  const html = readFileSync(join(ROOT, "site/index.html"), "utf8");
  const shell = readFileSync(join(ROOT, "site/public-shell.js"), "utf8");
  assert.match(html, /location\.replace\("\/challenge-center"\)/);
  assert.match(html, /member=\(ladder\|challenges\|three-point-made\|one-way-middling\)/);
  assert.match(shell, /location\.replace\("\/challenge-center"\)/);
  assert.match(shell, /location\.assign\("\/challenge-center"\)/);

  const s = await startServer();
  try {
    for (const path of ["/", "/hub", "/sign-in", "/challenge-center", "/leaderboard"]) {
      const res = await fetch(s.origin + path, { redirect: "manual" });
      assert.equal(res.status, 200, path);
    }
    const dashGuest = await fetch(s.origin + "/dashboard", { redirect: "manual" });
    assert.equal(dashGuest.status, 302);
    assert.equal(dashGuest.headers.get("location"), "/sign-in");
    const landing = await (await fetch(s.origin + "/signup")).text();
    assert.doesNotMatch(landing, /title="Click or hover to bounce the 3D basketball!"/);
    assert.match(landing, /data-testid="home-join-cta"/);
    assert.match(landing, /id="membership"/);

    const dash = readFileSync(join(ROOT, "site/index.html"), "utf8");
    assert.match(dash, /\/challenge-center/);
    assert.match(dash, /Emerald|data-mb-style|npb\.mb\.style/);
    assert.match(dash, /ck-emerald-glass\.css/);

    const challenge = await (await fetch(s.origin + "/challenge-center", { headers: { cookie: await ckTestCookie(s.origin) } })).text();
    assert.match(challenge, /ladder-canvas/);
    assert.match(challenge, /Ladder Challenge/);
    assert.match(challenge, /\/gemini\/ck-nav\.js/);

    const settings = await fetch(s.origin + "/settings", { redirect: "manual" });
    assert.equal(settings.status, 302);
  } finally {
    await s.stop();
  }
});

test("props search toolbar puts Filters on the left and centers a half-width search field", () => {
  const boardJs = readFileSync(join(ROOT, "site/court-kings/board.js"), "utf8");
  const boardCss = readFileSync(join(ROOT, "site/court-kings/board.css"), "utf8");
  const row = boardJs.match(/<div class="cks-search-filter-row">[\s\S]*?<\/div>\s*<\/div>/);
  assert.ok(row, "search/filter toolbar");
  assert.ok(row[0].indexOf("ck-top-filters-btn") < row[0].indexOf("cks-search-wrap"), "Filters sits left of search");
  assert.match(boardCss, /\.cks-search-filter-row \{[\s\S]*grid-template-columns: auto minmax\(0, 1fr\);/);
  assert.match(boardCss, /\.cks-search-filter-row \.cks-search-wrap \{[\s\S]*width: min\(50%, calc\(100% - 10\.5rem\)\);/);
  assert.match(boardCss, /\.cks-search-filter-row \.cks-search-wrap \{[\s\S]*left: 50%;/);
});
