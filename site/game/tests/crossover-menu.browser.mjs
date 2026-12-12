// Manual check: node site/game/tests/crossover-menu.browser.mjs [siteRoot]
import { chromium, devices } from "playwright";
import http from "node:http"; import { readFile } from "node:fs/promises"; import path from "node:path"; import assert from "node:assert/strict";
const root = process.argv[2] ?? new URL("../../", import.meta.url).pathname; const port = 8000 + Math.floor(Math.random()*900);
const types = {".html":"text/html",".js":"text/javascript",".css":"text/css"};
const srv = http.createServer(async (q,r)=>{ try{ let u=decodeURIComponent(new URL(q.url,"http://x").pathname); if(u.endsWith("/")) u+="index.html"; const b=await readFile(path.join(root,u)); r.writeHead(200,{"content-type":types[path.extname(u)]||"application/octet-stream"}); r.end(b);}catch{r.writeHead(404);r.end();} }).listen(port);
const base = "http://127.0.0.1:" + port; const b = await chromium.launch(); const out = {};
try {
  const p = await b.newPage(); const errs = []; p.on("pageerror", e => errs.push(String(e)));
  await p.goto(base + "/game/kingz-city/index.html");
  await p.locator("#training-crossover").focus(); await p.keyboard.press("Enter");
  await p.waitForURL(/training\/crossover\/index\.html$/);
  await p.locator("#start").focus(); await p.keyboard.press("Enter");
  await p.waitForTimeout(300);
  assert.equal(await p.locator("#left").isDisabled(), false, "drill started from keyboard");
  await p.locator("#crossover-back").focus(); await p.keyboard.press("Enter");
  await p.waitForURL(/kingz-city\/index\.html#training$/);
  assert.deepEqual(errs, []); out.keyboard = "pass";
  const ctx = await b.newContext({ ...devices["Pixel 7"] }); const m = await ctx.newPage();
  await m.goto(base + "/game/kingz-city/index.html");
  await m.locator("#training-crossover").tap(); await m.waitForURL(/crossover\/index\.html$/);
  await m.locator("#crossover-back").tap(); await m.waitForURL(/#training$/); out.touch = "pass";
  console.log(JSON.stringify(out));
} finally { await b.close(); srv.close(); }
