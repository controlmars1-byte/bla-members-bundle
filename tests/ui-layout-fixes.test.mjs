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

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-ui-fixes-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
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
  assert.match(html, /Click court to trigger bounce/);
  assert.match(html, /x1\.1 → x5\.0/);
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
    "site/settings.html",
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
  assert.match(bundle, /Ya\(st\|\|"g",mobile\)/);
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

test("nav and props observers cannot freeze the dashboard or rebind header clicks", () => {
  const navJs = readFileSync(join(ROOT, "site/gemini/ck-nav.js"), "utf8");
  const picksJs = readFileSync(join(ROOT, "site/gemini/props-picks.js"), "utf8");
  const navCss = readFileSync(join(ROOT, "site/gemini/ck-emerald.css"), "utf8");
  const glass = readFileSync(join(ROOT, "site/theme/ck-emerald-glass.css"), "utf8");

  assert.match(navJs, /if \(header\.dataset\.ckNavBound === "1"\) return;/);
  assert.match(navJs, /header\.dataset\.ckNavBound = "1";/);
  assert.match(navJs, /setTimeout\(\(\) => \{[\s\S]*boot\(\);[\s\S]*\}, 120\)/);
  assert.match(navJs, /obs\.observe\(document\.body \|\| document\.documentElement/);
  assert.doesNotMatch(navJs, /obs\.observe\(document\.documentElement, \{ childList: true, subtree: true \}\)/);
  assert.doesNotMatch(navJs, /drawer\.innerHTML = drawerHtml\(\);\s*return;/);

  assert.match(picksJs, /let painting = false;/);
  assert.match(picksJs, /if \(painting\) return;/);
  assert.match(picksJs, /if \(tally\.textContent !== next\) tally\.textContent = next;/);
  assert.match(picksJs, /setTimeout\(\(\) => \{[\s\S]*paintSlipTallies\(\);[\s\S]*\}, 150\)/);
  assert.match(picksJs, /obs\.observe\(document\.body \|\| document\.documentElement/);
  assert.match(picksJs, /ck-picks-panel/);
  assert.match(picksJs, /data-units-tally/);
  assert.doesNotMatch(picksJs, /obs\.observe\(document\.documentElement, \{ childList: true, subtree: true \}\)/);

  assert.match(navCss, /\.ck-nav-drawer \{ display: none; pointer-events: none; \}/);
  assert.match(navCss, /\.ck-nav-drawer\.is-open \{ display: grid; gap: 6px; pointer-events: auto; \}/);
  assert.match(glass, /backdrop-filter: blur\(8px\)/);
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-card,[\s\S]*backdrop-filter: none/);
  assert.doesNotMatch(glass, /backdrop-filter: blur\(16px\)/);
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
  assert.match(glass, /html\[data-mb-style="g"\] \.cks-filters-dialog \.cks-btn-gold \{[\s\S]*color: #ffffff !important/);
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
    for (const path of ["/", "/dashboard", "/hub", "/sign-in", "/challenge-center", "/leaderboard"]) {
      const res = await fetch(s.origin + path, { redirect: "manual" });
      assert.equal(res.status, 200, path);
    }
    const landing = await (await fetch(s.origin + "/")).text();
    assert.doesNotMatch(landing, /title="Click or hover to bounce the 3D basketball!"/);
    assert.match(landing, /id="hero-canvas"/);
    assert.match(landing, /\/gemini\/ck-nav\.js/);

    const dash = await (await fetch(s.origin + "/dashboard")).text();
    assert.match(dash, /\/challenge-center/);
    assert.match(dash, /Emerald|data-mb-style|npb\.mb\.style/);
    assert.match(dash, /ck-emerald-glass\.css/);

    const challenge = await (await fetch(s.origin + "/challenge-center")).text();
    assert.match(challenge, /ladder-canvas/);
    assert.match(challenge, /NBA .*LADDER.* CHALLENGE|LADDER/);
    assert.match(challenge, /\/gemini\/ck-nav\.js/);

    const settings = await fetch(s.origin + "/settings", { redirect: "manual" });
    assert.equal(settings.status, 302);
  } finally {
    await s.stop();
  }
});
