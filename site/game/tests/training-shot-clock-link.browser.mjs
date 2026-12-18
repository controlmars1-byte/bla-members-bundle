// Manual check: node site/game/tests/training-shot-clock-link.browser.mjs [siteRoot]
import { chromium, devices } from "playwright";
import http from "node:http"; import { readFile } from "node:fs/promises"; import path from "node:path"; import assert from "node:assert/strict";
const root = process.argv[2] ?? new URL("../../", import.meta.url).pathname; const port = 8000 + Math.floor(Math.random()*900);
const types = {".html":"text/html",".js":"text/javascript",".css":"text/css"};
const srv = http.createServer(async (q,r)=>{ try{ let u=decodeURIComponent(new URL(q.url,"http://x").pathname); if(u.endsWith("/")) u+="index.html"; const b=await readFile(path.join(root,u)); r.writeHead(200,{"content-type":types[path.extname(u)]||"application/octet-stream"}); r.end(b);}catch{r.writeHead(404);r.end();} }).listen(port);
const base = "http://127.0.0.1:" + port;
const b = await chromium.launch(); const results = {};
try {
  // Keyboard on desktop
  const p = await b.newPage(); const errs = []; p.on("pageerror", e => errs.push(String(e)));
  await p.goto(base + "/game/kingz-city/index.html");
  await p.locator("#training-shot-clock").focus(); await p.keyboard.press("Enter");
  await p.waitForURL(/shot-clock\.html\?from=training/);
  assert.equal(await p.locator("#shot-clock-back").innerText(), "← Back to Training Facility");
  await p.locator("#shot-clock-back").focus(); await p.keyboard.press("Enter");
  await p.waitForURL(/kingz-city\/index\.html#training$/);
  results.keyboard = "pass";
  // Direct entry keeps the original link
  await p.goto(base + "/game/shot-clock.html");
  assert.equal(await p.locator("#shot-clock-back").innerText(), "← Back to Streetball City");
  assert.match(await p.locator("#shot-clock-back").getAttribute("href"), /^\.\/index\.html$/);
  results.directEntry = "pass";
  assert.deepEqual(errs, []);
  // Touch on a phone profile
  const ctx = await b.newContext({ ...devices["Pixel 7"] }); const m = await ctx.newPage();
  await m.goto(base + "/game/kingz-city/index.html");
  await m.locator("#training-shot-clock").tap(); await m.waitForURL(/shot-clock\.html\?from=training/);
  await m.locator("#shot-clock-back").tap(); await m.waitForURL(/#training$/);
  results.touch = "pass";
  console.log(JSON.stringify(results));
} finally { await b.close(); srv.close(); }
