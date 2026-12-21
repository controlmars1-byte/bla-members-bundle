// Landing primary nav has no Home tab. Other pages hide Home for signed-in members; guests keep it.
// Run: node --test tests/member-home-nav.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-member-home-nav-"));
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
  const cookieOf = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, cookieOf, stop };
}

function chromeBin() {
  if (process.env.CHROME_BIN) {
    assert.ok(existsSync(process.env.CHROME_BIN), "Configured CHROME_BIN is missing");
    return process.env.CHROME_BIN;
  }
  const candidates = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/opt/google/chrome/google-chrome",
    "/opt/google/chrome/chrome",
    "/usr/local/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/local/share/chromium/chrome-linux/chrome",
  ].filter(Boolean);
  return candidates.find((bin) => {
    try { return existsSync(bin); } catch { return false; }
  }) || "";
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 0;
    this.pending = new Map();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (!msg.id || !this.pending.has(msg.id)) return;
      const { resolve, reject } = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.nextId;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    this.ws.send(JSON.stringify(payload));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
}

async function withChrome(fn) {
  const bin = chromeBin();
  assert.ok(bin, "Chrome is required to verify member vs guest Home tabs");
  const profile = mkdtempSync(join(tmpdir(), "bla-home-nav-chrome-"));
  const chrome = spawn(bin, [
    "--headless=new",
    "--disable-gpu",
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--no-default-browser-check",
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "about:blank",
  ], { stdio: ["ignore", "pipe", "pipe"] });
  // "close" is emitted on both normal exit and spawn failure.
  const closed = new Promise(resolve => chrome.once("close", resolve));
  let chromeOut = "";
  let chromeExit = null;
  chrome.stderr.on("data", (d) => { chromeOut += String(d); });
  chrome.stdout.on("data", (d) => { chromeOut += String(d); });
  chrome.once("error", (err) => {
    chromeOut += String(err);
    chromeExit = { code: "spawn", signal: err.message };
  });
  chrome.once("exit", (code, signal) => { chromeExit = { code, signal }; });
  const portFile = join(profile, "DevToolsActivePort");
  try {
    let version;
    const deadline = Date.now() + 30000;
    while (Date.now() < deadline) {
      if (chromeExit) break;
      let port = 0;
      try {
        if (existsSync(portFile)) port = Number(readFileSync(portFile, "utf8").split("\n")[0]);
      } catch {}
      if (port) {
        try {
          const res = await fetch(`http://127.0.0.1:${port}/json/version`);
          if (res.ok) { version = await res.json(); break; }
        } catch {}
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(
      version?.webSocketDebuggerUrl,
      "Chrome debugging endpoint: " + (chromeExit ? JSON.stringify(chromeExit) + " " : "") + chromeOut,
    );
    const ws = new WebSocket(version.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve);
      ws.addEventListener("error", reject);
    });
    const cdp = new Cdp(ws);
    try {
      await fn(cdp);
    } finally {
      ws.close();
    }
  } finally {
    if (chrome.pid && chrome.exitCode === null && chrome.signalCode === null) chrome.kill("SIGTERM");
    await closed;
  }
}

async function openPage(cdp, url, cookieHeader) {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  await cdp.send("Page.enable", {}, sessionId);
  await cdp.send("Runtime.enable", {}, sessionId);
  await cdp.send("Network.enable", {}, sessionId);
  if (cookieHeader) {
    for (const part of cookieHeader.split("; ")) {
      const eq = part.indexOf("=");
      if (eq < 1) continue;
      await cdp.send("Network.setCookie", {
        name: part.slice(0, eq),
        value: part.slice(eq + 1),
        url,
      }, sessionId);
    }
  }
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  }, sessionId);
  await cdp.send("Page.navigate", { url }, sessionId);
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const ready = await cdp.send("Runtime.evaluate", {
      expression: `document.readyState === "complete" && !!document.querySelector("[data-ck-nav-drawer]")`,
      returnByValue: true,
    }, sessionId);
    if (ready.result?.value) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  return { sessionId, targetId };
}

async function setViewport(cdp, sessionId, width, height, mobile) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile,
  }, sessionId);
}

async function navState(cdp, sessionId, signedIn, expectHome) {
  const deadline = Date.now() + 8000;
  let last;
  while (Date.now() < deadline) {
    const result = await cdp.send("Runtime.evaluate", {
      expression: `(() => {
        const visible = (el) => {
          if (!el || el.hidden) return false;
          const style = getComputedStyle(el);
          return style.display !== "none" && style.visibility !== "hidden";
        };
        const isHome = (a) => {
          const label = (a.textContent || "").replace(/\\s+/g, " ").trim();
          return a.getAttribute("data-nav") === "home" || a.hasAttribute("data-ck-home-tab") || /^home$/i.test(label);
        };
        const header = document.querySelector("header.ck-page-nav, header.ck-main-nav, #ck-public-nav");
        const desktop = header ? [...header.querySelectorAll("nav:not([data-ck-nav-drawer]) a")] : [];
        const drawerEl = document.querySelector("[data-ck-nav-drawer]");
        const toggle = document.querySelector("[data-ck-nav-toggle]");
        if (drawerEl && toggle && window.innerWidth <= 900 && !drawerEl.classList.contains("is-open")) toggle.click();
        const drawer = drawerEl ? [...drawerEl.querySelectorAll("a")] : [];
        const labels = (nodes) => nodes.filter(visible).map((a) => (a.textContent || "").replace(/\\s+/g, " ").trim());
        const drawerShown = (a) => !a.hidden && a.style.display !== "none";
        const drawerLabels = drawer.filter(drawerShown).map((a) => (a.textContent || "").replace(/\\s+/g, " ").trim());
        return {
          ready: !!header && !!drawerEl,
          desktopHome: desktop.filter(isHome).some(visible),
          drawerHome: drawer.filter(isHome).some(drawerShown),
          desktop: labels(desktop),
          drawer: drawerLabels,
          brandHome: !!document.querySelector("a.ck-page-brand[href='/'], a.ck-public-brand[href='/'], a.ck-brand-word[href='/']"),
        };
      })()`,
      returnByValue: true,
    }, sessionId);
    last = result.result?.value;
    if (last?.ready && (last.desktop.length || last.drawer.length)) {
      if (expectHome && last.drawerHome) return last;
      if (!expectHome && !last.desktopHome && !last.drawerHome) return last;
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  return last;
}

function assertMemberTabs(state, page) {
  assert.equal(state?.desktopHome, false, page + " desktop Home hidden for members: " + JSON.stringify(state));
  assert.equal(state?.drawerHome, false, page + " drawer Home hidden for members: " + JSON.stringify(state));
  const joined = [...(state.desktop || []), ...(state.drawer || [])].join(" | ");
  assert.match(joined, /props/i, page);
  assert.match(joined, /challenge center/i, page);
  assert.match(joined, /leaderboard/i, page);
  assert.match(joined, /bot/i, page);
  assert.doesNotMatch(joined, /hub/i, page);
  assert.equal(state.brandHome, true, page + " brand still links home");
}

function assertGuestTabs(state, page) {
  assert.equal(state?.drawerHome, true, page + " drawer Home visible for guests: " + JSON.stringify(state));
  if ((state?.desktop || []).length) {
    assert.equal(state?.desktopHome, true, page + " desktop Home visible for guests: " + JSON.stringify(state));
  }
}

function assertLandingTabs(state, page) {
  assert.equal(state?.desktopHome, false, page + " desktop Home hidden on landing: " + JSON.stringify(state));
  assert.equal(state?.drawerHome, false, page + " drawer Home hidden on landing: " + JSON.stringify(state));
  const desktop = (state.desktop || []).filter((label) => !/^(sign in|sign out|register)$/i.test(label));
  const drawer = state.drawer || [];
  if (desktop.length) {
    assert.deepEqual(desktop, ["Props", "Challenge Center", "Leaderboard", "Bot"], page + " desktop landing nav");
  }
  assert.deepEqual(drawer, ["Props", "Challenge Center", "Leaderboard", "Bot"], page + " mobile landing nav");
  assert.equal(state.brandHome, true, page + " brand still links home");
}

test("nav source hides Home for signed-in members and keeps guest Home links", () => {
  const navJs = readFileSync(join(ROOT, "site/gemini/ck-nav.js"), "utf8");
  const shell = readFileSync(join(ROOT, "site/public-shell.js"), "utf8");
  assert.match(navJs, /\/api\/session/);
  assert.match(navJs, /CKProfile\.loadSession/);
  assert.match(navJs, /memberSignedIn \? LINKS\.filter\(\(item\) => item\.label !== "Home"\)/);
  assert.match(navJs, /setHomeLinkVisible/);
  assert.match(navJs, /const CK_HUB_TAB_VISIBLE = false/);
  assert.match(navJs, /syncHubTabs/);
  assert.match(shell, /signedIn \? "" : `<a href="\/" data-nav="home"/);
  assert.match(shell, /const CK_HUB_TAB_VISIBLE = false/);
  for (const page of [
    "site/challenge-center.html",
    "site/leaderboard.html",
    "site/bot.html",
    "site/profile.html",
    "site/settings.html",
  ]) {
    const html = readFileSync(join(ROOT, page), "utf8");
    assert.match(html, /data-ck-home-tab[^>]*>Home</, page);
  }
  const landing = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  assert.doesNotMatch(landing, /<nav[^>]*aria-label="Primary"[\s\S]*data-ck-home-tab[^>]*>Home</);
  assert.match(landing, /<nav[^>]*aria-label="Primary"[\s\S]*?>Props<\/a>[\s\S]*?>Challenge Center<\/a>[\s\S]*?>Leaderboard<\/a>[\s\S]*?>Bot<\/a>/);
  assert.match(landing, /<footer[\s\S]*<a href="\/" class="hover:text-emerald-300 transition">Home<\/a>/);
});

test("landing nav omits Home while other pages hide it only for signed-in members", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "home-nav@example.com", displayName: "Home Nav", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);
    const session = await fetch(s.origin + "/api/session", { headers: { cookie } });
    assert.equal(session.status, 200);

    const guestPages = ["/challenge-center", "/leaderboard", "/bot"];
    const memberPages = ["/", "/challenge-center", "/leaderboard", "/bot", "/dashboard", "/profile", "/settings"];

    await withChrome(async (cdp) => {
      const landing = await openPage(cdp, s.origin + "/");
      const landingDesktop = await navState(cdp, landing.sessionId, false, false);
      assertLandingTabs(landingDesktop, "guest desktop /");
      await setViewport(cdp, landing.sessionId, 390, 844, true);
      const landingMobile = await navState(cdp, landing.sessionId, false, false);
      assertLandingTabs(landingMobile, "guest mobile /");
      await cdp.send("Target.closeTarget", { targetId: landing.targetId });

      for (const path of guestPages) {
        const page = await openPage(cdp, s.origin + path);
        const desktop = await navState(cdp, page.sessionId, false, true);
        assertGuestTabs(desktop, "guest desktop " + path);
        await setViewport(cdp, page.sessionId, 390, 844, true);
        const mobile = await navState(cdp, page.sessionId, false, true);
        assertGuestTabs(mobile, "guest mobile " + path);
        await cdp.send("Target.closeTarget", { targetId: page.targetId });
      }
      for (const path of memberPages) {
        const page = await openPage(cdp, s.origin + path, cookie);
        const desktop = await navState(cdp, page.sessionId, true, false);
        if (path === "/") assertLandingTabs(desktop, "member desktop " + path);
        else assertMemberTabs(desktop, "member desktop " + path);
        await setViewport(cdp, page.sessionId, 390, 844, true);
        const mobile = await navState(cdp, page.sessionId, true, false);
        if (path === "/") assertLandingTabs(mobile, "member mobile " + path);
        else assertMemberTabs(mobile, "member mobile " + path);
        await cdp.send("Target.closeTarget", { targetId: page.targetId });
      }
    });
  } finally {
    await s.stop();
  }
});
