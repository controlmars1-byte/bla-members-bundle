// Nobody sees a Home tab in the menu (owner, 26 Dec 2026). The logo still leads home.
// Run: node --test tests/member-home-nav.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync, existsSync, mkdirSync } from "node:fs";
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
  await cdp.send("Target.activateTarget", { targetId });
  const deadline = Date.now() + 15000;
  while (Date.now() < deadline) {
    const ready = await cdp.send("Runtime.evaluate", {
      expression: `document.readyState === "complete" && !!document.querySelector("[data-ck-nav-drawer]")`,
      returnByValue: true,
    }, sessionId).catch((err) => {
      if (/navigated or closed|context was destroyed|Cannot find context/i.test(err.message)) return null;
      throw err;
    });
    if (ready?.result?.value) break;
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

async function navState(cdp, sessionId, signedIn) {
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
    }, sessionId).catch((err) => {
      if (/navigated or closed|context was destroyed|Cannot find context/i.test(err.message)) return null;
      throw err;
    });
    if (!result) {
      await new Promise((r) => setTimeout(r, 120));
      continue;
    }
    last = result.result?.value;
    if (last?.ready && (last.desktop.length || last.drawer.length)) {
      if (!last.desktopHome && !last.drawerHome) return last;
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  return last;
}

function assertMemberTabs(state, page) {
  assert.equal(state?.desktopHome, false, page + " desktop Home hidden: " + JSON.stringify(state));
  assert.equal(state?.drawerHome, false, page + " drawer Home hidden: " + JSON.stringify(state));
  const joined = [...(state.desktop || []), ...(state.drawer || [])].join(" | ");
  assert.match(joined, /props/i, page);
  assert.match(joined, /challenge center/i, page);
  assert.match(joined, /leaderboard/i, page);
  assert.match(joined, /bot/i, page);
  assert.doesNotMatch(joined, /hub/i, page);
  assert.equal(state.brandHome, true, page + " brand still links home");
}


test("nav source has no Home tab for members or guests", () => {
  const navJs = readFileSync(join(ROOT, "site/gemini/ck-nav.js"), "utf8");
  const shell = readFileSync(join(ROOT, "site/public-shell.js"), "utf8");
  assert.match(navJs, /\/api\/session/);
  assert.match(navJs, /CKProfile\.loadSession/);
  assert.doesNotMatch(navJs, /label: "Home"/);
  assert.match(readFileSync(join(ROOT, "site/gemini/ck-emerald.css"), "utf8"), /\nheader nav \[data-ck-home-tab\],\nheader nav a\[data-nav="home"\] \{ display: none !important; \}/);
  assert.match(navJs, /setHomeLinkVisible/);
  assert.match(navJs, /const CK_HUB_TAB_VISIBLE = false/);
  assert.match(navJs, /syncHubTabs/);
  assert.doesNotMatch(shell, />HOME</);
  assert.match(shell, /const CK_HUB_TAB_VISIBLE = false/);
  for (const page of [
    "site/landing.html",
    "site/challenge-center.html",
    "site/leaderboard.html",
    "site/bot.html",
    "site/profile.html",
    "site/settings.html",
    "site/info.html",
  ]) {
    const html = readFileSync(join(ROOT, page), "utf8");
    assert.match(html, /data-ck-home-tab[^>]*>Home</, page);
  }
  const landing = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  assert.match(landing, /<footer[\s\S]*<a href="\/" class="hover:text-emerald-300 transition">Home<\/a>/);
});

test("neither members nor guests see a Home tab", async () => {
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

    const guestSignup = await fetch(s.origin + "/signup");
    assert.equal(guestSignup.status, 200);
    assert.match(await guestSignup.text(), /data-testid="home-join-cta"/);
    const memberPages = ["/", "/challenge-center", "/leaderboard", "/bot", "/dashboard", "/profile", "/settings", "/info"];

    await withChrome(async (cdp) => {
      for (const path of memberPages) {
        const page = await openPage(cdp, s.origin + path, cookie);
        const desktop = await navState(cdp, page.sessionId, true);
        assertMemberTabs(desktop, "member desktop " + path);
        await setViewport(cdp, page.sessionId, 390, 844, true);
        const mobile = await navState(cdp, page.sessionId, true);
        assertMemberTabs(mobile, "member mobile " + path);
        await cdp.send("Target.closeTarget", { targetId: page.targetId });
      }
      for (const path of ["/challenge-center", "/leaderboard", "/props", "/signup"]) {
        const page = await openPage(cdp, s.origin + path, "");
        assertMemberTabs(await navState(cdp, page.sessionId, false), "guest desktop " + path);
        await setViewport(cdp, page.sessionId, 390, 844, true);
        assertMemberTabs(await navState(cdp, page.sessionId, false), "guest mobile " + path);
        await cdp.send("Target.closeTarget", { targetId: page.targetId });
      }
    });
  } finally {
    await s.stop();
  }
});

test("Neon chrome theme works in real Settings redirect, desktop/mobile rail and restores Props art", async () => {
 const s = await startServer();
 try {
  const created=await fetch(s.origin+"/api/auth/signup",{method:"POST",headers:{origin:s.origin,"content-type":"application/json"},body:JSON.stringify({email:"theme-nav@example.com",displayName:"Theme QA",password:"correct-horse"})});
  assert.equal(created.status,201);
  const cookie=s.cookieOf(created);
  await withChrome(async cdp=>{
   const {sessionId,targetId}=await openPage(cdp,s.origin+"/settings",cookie);
   const evalJS=async expression=>{
    const result=await cdp.send("Runtime.evaluate",{expression,returnByValue:true},sessionId);
    if(result.exceptionDetails)throw new Error("Browser expression failed: "+expression+" "+JSON.stringify(result.exceptionDetails));
    return result.result?.value;
   };
   const waitFor=async expression=>{
    for(let i=0;i<100;i++){
     // /settings redirects into the dashboard: an evaluate that lands mid-navigation is retried.
     const result=await evalJS(expression).catch(error=>{if(/navigated or closed|context was destroyed|Cannot find context/i.test(error.message))return false;throw error;});
     if(result)return result;await new Promise(r=>setTimeout(r,100));}
    const state=await evalJS('(()=>({url:location.href,theme:document.documentElement.getAttribute("data-ck-ui-theme"),choices:[...document.querySelectorAll("[data-ck-ui-choice]")].map(b=>({theme:b.dataset.ckUiChoice,visible:!!b.getClientRects().length,pressed:b.getAttribute("aria-pressed")})),logos:[...document.querySelectorAll("header img[data-ck-ui-logo]")].map(i=>({src:i.getAttribute("src"),complete:i.complete,w:i.naturalWidth}))}))()');
    assert.fail("Timed out: "+expression+" state="+JSON.stringify(state));
   };
   const chooseTheme=async theme=>{
    const selector=JSON.stringify('[data-ck-ui-choice="'+theme+'"]');
    const visible='Array.from(document.querySelectorAll('+selector+')).find(b=>b.getClientRects().length>0&&!b.closest("[hidden]"))';
    await waitFor('!!('+visible+')');
    assert.equal(await evalJS('(()=>{const b='+visible+';if(!b)return false;b.click();return true})()'),true);
    await waitFor('document.documentElement.getAttribute("data-ck-ui-theme")==='+JSON.stringify(theme));
   };
   await waitFor('!!document.querySelector("[data-ck-ui-choice=red-black]")');
   assert.match(await evalJS('location.hash'),/member=settings/);
   const existing=await evalJS('["settings-my-coins","settings-ai-mode","settings-change-password","settings-tv-pairing"].every(x=>!!document.querySelector("[data-testid="+x+"]"))');
   assert.equal(existing,true,"real settings cards retained");
   const legacy=await evalJS('document.documentElement.getAttribute("data-theme")');
   const themes=["red-black","black-white","green-black"];
   for(const theme of themes){
    await chooseTheme(theme);
    assert.equal(await evalJS('document.documentElement.getAttribute("data-ck-ui-theme")'),theme);
    assert.equal(await evalJS('localStorage.getItem("ck_ui_theme")'),theme);
    const color=theme==="green-black"?"green":"red";
    await waitFor('Array.from(document.querySelectorAll("header img[data-ck-ui-logo]")).some(i=>i.complete&&i.naturalWidth===384&&i.getAttribute("src").endsWith("/ck-logo-'+color+'-2k.webp"))');
    assert.equal(await evalJS('document.documentElement.getAttribute("data-theme")'),legacy);
   }
   await chooseTheme("red-black");
   await cdp.send("Page.reload",{},sessionId);
   // Chrome can background a reloaded target. Settings mounts on an animation frame.
   await cdp.send("Target.activateTarget",{targetId});
   await waitFor('document.visibilityState==="visible"');
   await waitFor('document.readyState==="complete"&&document.documentElement.getAttribute("data-ck-ui-theme")==="red-black"');
   const shots=join(ROOT,"artifacts","foundations");mkdirSync(shots,{recursive:true});
   const snap=async name=>{const {data}=await cdp.send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false},sessionId);writeFileSync(join(shots,name+".png"),Buffer.from(data,"base64"));};
   for(const width of [1440,1024,901,900,390,320]){
    await setViewport(cdp,sessionId,width,900,width<768);
    await waitFor('!!document.querySelector("[data-ck-nav-toggle]")');
    if(width===1440||width===390){ // screenshots for every theme on desktop and phone
      for(const theme of ["green-black","black-white","red-black"]){
        await chooseTheme(theme);
        const color=theme==="green-black"?"green":"red";
        await waitFor('Array.from(document.querySelectorAll("header img[data-ck-ui-logo]")).some(i=>i.complete&&i.naturalWidth===384&&i.getAttribute("src").endsWith("/ck-logo-'+color+'-2k.webp"))');
        await snap("neon-settings-"+theme+"-"+width);
      }
    }
    if(width>900){
      for(const theme of ["green-black","black-white","red-black"]){
        await chooseTheme(theme);
        assert.equal(await evalJS('(()=>{const b=document.querySelector("[data-ck-nav-toggle]");return !b.getClientRects().length||getComputedStyle(b).visibility==="hidden"})()'),true,theme+": menu button stays hidden at "+width);
      }
      continue;
    }
    const toggle=await evalJS('(()=>{const b=document.querySelector("[data-ck-nav-toggle]"),r=b.getBoundingClientRect(),s=getComputedStyle(b);return {x:r.x+r.width/2,y:r.y+r.height/2,visible:s.visibility,pointer:s.pointerEvents,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest("[data-ck-nav-toggle]")===b}})()');
    assert.equal(toggle.visible,"visible");assert.notEqual(toggle.pointer,"none");assert.equal(toggle.hit,true);
    await cdp.send("Input.dispatchMouseEvent",{type:"mousePressed",x:toggle.x,y:toggle.y,button:"left",clickCount:1},sessionId);
    await cdp.send("Input.dispatchMouseEvent",{type:"mouseReleased",x:toggle.x,y:toggle.y,button:"left",clickCount:1},sessionId);
    await waitFor('!!document.querySelector("[data-ck-nav-drawer].is-open")');
    await waitFor('!!document.querySelector(".ck-nav-drawer.is-open .ck-nav-rail-brand .ck-brand-spin3d.is-drawer canvas")'); // the spinning crest since #722
    const menu=await evalJS('(()=>{const d=document.querySelector("[data-ck-nav-drawer].is-open");return {inert:d.inert,w:d.getBoundingClientRect().width,visibility:getComputedStyle(d).visibility,pointer:getComputedStyle(d).pointerEvents,focused:d.contains(document.activeElement),links:[...d.querySelectorAll("a")].map(a=>a.getAttribute("href"))}})()');
    assert.equal(menu.inert,false);assert.equal(menu.focused,true);assert.equal(menu.visibility,"visible");assert.notEqual(menu.pointer,"none");
    assert.ok(menu.w<=Math.min(width-16,320)+1);assert.ok(menu.links.includes("/dashboard#/?member=court-kings&view=scorecard"));
    const scrim=await evalJS('(()=>{const d=document.querySelector("[data-ck-rail-scrim]"),r=d.getBoundingClientRect(),vw=document.documentElement.clientWidth,vh=document.documentElement.clientHeight,x=vw-8,y=vh/2,rail=document.querySelector("[data-ck-nav-drawer].is-open").getBoundingClientRect();return {w:r.width,h:r.height,vw,vh,innerWidth,innerHeight,railRight:rail.right,x,y,hit:document.elementFromPoint(x,y)===d,modal:!!d.closest("dialog[open]"),stack:document.elementsFromPoint(x,y).slice(0,6).map(e=>({tag:e.tagName,id:e.id,classes:String(e.className),z:getComputedStyle(e).zIndex,pointer:getComputedStyle(e).pointerEvents}))}})()');
    await snap("neon-menu-"+width);
    assert.ok(scrim.w>=scrim.vw-1&&scrim.h>=scrim.vh-1,"scrim spans viewport: "+JSON.stringify(scrim));
    assert.ok(scrim.x>scrim.railRight && scrim.x<scrim.vw,"scrim click must target content viewport outside the rail: "+JSON.stringify(scrim));
    assert.equal(scrim.modal,true,"native modal top layer");
    assert.equal(scrim.hit,true,"outside rail is clickable scrim at "+width+": "+JSON.stringify(scrim));
    assert.ok(menu.links.includes("/settings")&&!menu.links.includes("/profile"),"Profile is a tab inside Settings, not a menu link");
    assert.equal(await evalJS('document.querySelector(\'.ck-nav-drawer.is-open a[href="/settings"]\').dataset.gfx'),"nav-settings");
    if(width===390){
      await cdp.send("Input.dispatchMouseEvent",{type:"mousePressed",x:scrim.x,y:scrim.y,button:"left",clickCount:1},sessionId);
      await cdp.send("Input.dispatchMouseEvent",{type:"mouseReleased",x:scrim.x,y:scrim.y,button:"left",clickCount:1},sessionId);
    }else await evalJS('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
    assert.equal(await evalJS('document.querySelector("[data-ck-nav-drawer]").inert'),true);
    assert.equal(await evalJS('document.activeElement.hasAttribute("data-ck-nav-toggle")'),true);
    assert.equal(await evalJS('document.querySelector("[data-ck-rail-scrim]").hidden'),true);
   }
   await setViewport(cdp,sessionId,1440,900,false);
   await waitFor('!!document.querySelector("[data-main-nav=court-kings]")');
   await evalJS('document.querySelector("[data-main-nav=court-kings]").click()');
   await waitFor('!document.documentElement.hasAttribute("data-ck-settings-route")');
   assert.equal(await evalJS('document.documentElement.getAttribute("data-ck-ui-theme")'),"red-black");
   assert.equal(await evalJS('getComputedStyle(document.querySelector(".app-bg")).backgroundImage.includes("ck-bg-settings-court")'),false);
   await waitFor('!!document.querySelector("[data-main-nav=settings]")');
   await evalJS('document.querySelector("[data-main-nav=settings]").click()');
   await waitFor('!!document.querySelector("section.bla-set[data-testid=settings-hub]")');
   await waitFor('document.documentElement.hasAttribute("data-ck-settings-route")');
   assert.equal(await evalJS('getComputedStyle(document.querySelector(".app-bg")).backgroundImage.includes("ck-bg-settings-court")'),true);
   await cdp.send("Target.closeTarget",{targetId});
   const challenge=await openPage(cdp,s.origin+"/challenge-center",cookie);
   const cEval=async expression=>(await cdp.send("Runtime.evaluate",{expression,returnByValue:true},challenge.sessionId)).result?.value;
   for(const width of [1440,390]){
    await setViewport(cdp,challenge.sessionId,width,900,width<768);
    const state=await cEval('(()=>{const b=document.body,c=document.getElementById("ladder-canvas"),start=document.getElementById("ladder-start");return {art:getComputedStyle(b).backgroundImage,pointer:getComputedStyle(b,"::before").pointerEvents,canvas:document.querySelectorAll("#ladder-canvas").length,canvasWidth:c?.getBoundingClientRect().width,startVisible:!!start&&start.getBoundingClientRect().width>0,top10:!!document.querySelector("[data-lb-preview-title], [data-compact-leaderboard]"),settled:!!document.querySelector(".sa-card.sa-settled"),pending:!!document.querySelector(".sa-card.sa-pending"),copyAi:!!document.querySelector(".ladder-copy-ai")}})()');
    assert.match(state.art,width===390?/ck-bg-settings-court-mobile-2k\.webp/:/ck-bg-settings-court-desktop-2k\.webp/);
    assert.equal(state.pointer,"none");assert.equal(state.canvas,1);assert.ok(state.canvasWidth>0);assert.equal(state.startVisible,true);assert.equal(state.top10,false);assert.equal(state.settled,true);assert.equal(state.pending,true);assert.equal(state.copyAi,true);
    const {data}=await cdp.send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false},challenge.sessionId);writeFileSync(join(shots,"neon-challenge-"+width+".png"),Buffer.from(data,"base64"));
   }
   // Guest theme/menu remains read-only after the #637 route release. Clear only this test profile.
   await cdp.send("Network.clearBrowserCookies",{},challenge.sessionId);
   await cdp.send("Target.closeTarget",{targetId:challenge.targetId});
   const guest=await openPage(cdp,s.origin+"/props#/?member=court-kings","");
   const gEval=async expression=>(await cdp.send("Runtime.evaluate",{expression,returnByValue:true},guest.sessionId)).result?.value;
   for(const width of [900,390]){
    await setViewport(cdp,guest.sessionId,width,844,width<768);
    for(let i=0;i<100;i++){if(await gEval('!!document.querySelector("[data-ck-nav-toggle]")&&document.documentElement.classList.contains("ck-guest")'))break;await new Promise(r=>setTimeout(r,100));}
    await gEval('document.querySelector("[data-ck-nav-toggle]").click()');
    for(let i=0;i<100;i++){if(await gEval('!!document.querySelector("[data-ck-nav-drawer].is-open")&&!!document.querySelector("[data-ck-nav-drawer].is-open a[href^=\\\"/props#\\\"]")'))break;await new Promise(r=>setTimeout(r,100));}
    const links=await gEval('Array.from(document.querySelectorAll("[data-ck-nav-drawer].is-open a")).map(a=>a.getAttribute("href"))');
    assert.ok(links.includes("/props#/?member=court-kings"),"guest Props stays on public route");
    assert.ok(links.includes("/props#/?member=court-kings&view=scorecard"),"guest scorecard stays public route");
    assert.ok(!links.includes("/settings")&&!links.includes("/profile"),"no guest member utility links");
    await gEval('document.dispatchEvent(new KeyboardEvent("keydown",{key:"Escape",bubbles:true}))');
   }
   await cdp.send("Target.closeTarget",{targetId:guest.targetId});

  });
 } finally {await s.stop();}
});
