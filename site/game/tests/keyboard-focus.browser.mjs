import { chromium } from "playwright";
import http from "node:http"; import { readFile } from "node:fs/promises"; import path from "node:path";
// Manual/CI-optional check: node site/game/tests/keyboard-focus.browser.mjs [siteRoot]
const root = process.argv[2] ?? new URL("../../", import.meta.url).pathname; const port = 8000 + Math.floor(Math.random()*900);
const types = {".html":"text/html",".js":"text/javascript",".mjs":"text/javascript",".css":"text/css",".json":"application/json",".glb":"model/gltf-binary",".png":"image/png"};
const srv = http.createServer(async (q,r)=>{ try{ let u=decodeURIComponent(new URL(q.url,"http://x").pathname); if(u.endsWith("/")) u+="index.html"; const b=await readFile(path.join(root,u)); r.writeHead(200,{"content-type":types[path.extname(u)]||"application/octet-stream"}); r.end(b);}catch{r.writeHead(404);r.end();} }).listen(port);
const threeDir = (process.env.LOLNBA_THREE_DIR ?? new URL("../../../node_modules/three", import.meta.url).pathname).replace(/\/?$/, "/");
const b = await chromium.launch({ args:["--use-gl=swiftshader","--enable-unsafe-swiftshader"] });
const p = await b.newPage();
await p.route(/cdn\.jsdelivr\.net\/npm\/three@0\.170\.0\/(.*)/, async route => { const rel = route.request().url().split("three@0.170.0/")[1]; route.fulfill({ body: await readFile(threeDir+rel), contentType:"text/javascript" }); });
const errs=[]; p.on("pageerror",e=>errs.push(String(e)));
const out = {};
await p.goto("http://127.0.0.1:"+port+"/game/index.html"); await p.waitForFunction(()=>window.__LOLNBA,null,{timeout:30000});
const has = async s => (await p.locator(s).count())>0;
const phase = () => p.evaluate(()=>document.querySelector("#status").textContent);
if (await has("#local-race-mode")) {
  await p.focus("#local-race-mode"); const before = await p.inputValue("#local-race-mode");
  await p.keyboard.press("ArrowDown"); out.modeArrowDown = before+" -> "+await p.inputValue("#local-race-mode");
  await p.selectOption("#local-race-mode","solo");
}
if (await has("#ghost-practice")) {
  const g = p.locator("#ghost-practice"); if (await g.isEnabled()) { await g.focus(); const b0=await g.isChecked(); await p.keyboard.press("Space"); out.ghostSpaceToggles = b0 !== await g.isChecked(); if (b0 !== await g.isChecked()) await p.keyboard.press("Space"); }
}
if (await has("#local-race-mode")) await p.selectOption("#local-race-mode","bots");
await p.focus("#btn-start"); await p.keyboard.press("Space"); await p.waitForTimeout(400);
out.startViaSpace = await p.evaluate(()=>document.querySelector("#overlay")?.classList.contains("hidden") ?? document.querySelector(".overlay").classList.contains("hidden"));
if (!out.startViaSpace) { await p.focus("#btn-start"); await p.keyboard.press("Enter"); await p.waitForTimeout(400); out.startViaEnter = await p.evaluate(()=>document.querySelector(".overlay").classList.contains("hidden")); }
out.activeAfterStart = await p.evaluate(()=>document.activeElement?.id || document.activeElement?.tagName);
await p.waitForTimeout(3600);
const snap = () => p.evaluate(()=>{ const L=window.__LOLNBA; const d=Object.getOwnPropertyDescriptors(L); const k=Object.keys(d).find(n=>d[n].get && n!=="localBots"); const s=k?L[k]:{}; return {x:s.x, y:s.y, vy:s.vy, airborne:s.airborne, onGround:s.onGround, key:k}; });
const s0 = await snap(); await p.keyboard.down("ArrowLeft"); await p.waitForTimeout(700); await p.keyboard.up("ArrowLeft"); const s1 = await snap();
await p.keyboard.down(" "); await p.waitForTimeout(350); const s2 = await snap(); await p.keyboard.up(" ");
out.inRace = { s0, s1, s2 };
out.status = await phase(); out.errors = errs.slice(0,3);
console.log(JSON.stringify(out));
const fail = [];
if (out.modeArrowDown && out.modeArrowDown.endsWith("bots")) fail.push("arrow keys did not change the Race mode select");
if (out.ghostSpaceToggles === false) fail.push("Space did not toggle the Ghost Practice checkbox");
if (!out.startViaSpace) fail.push("Space did not activate START");
if (!(out.inRace.s1.x !== out.inRace.s0.x)) fail.push("arrow steering did not move the kart");
if (!(out.inRace.s2.y > 0)) fail.push("Space did not jump in-race");
if (errs.length) fail.push("page errors");
if (fail.length) { console.error(fail.join("\n")); process.exitCode = 1; }
await b.close(); srv.close();
