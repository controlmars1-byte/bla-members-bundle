// Optional real WebGL smoke, outside npm test. Use Playwright from your QA checkout.
// PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_BIN=/path/to/chromium node tests/ghost-practice.browser.cjs
// THREE_VENDOR may point to a cached Three 0.170.0 checkout when CDN access is blocked.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("node:fs/promises");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const game = path.resolve(__dirname, "..");

async function run() {
  const entry = await fs.readFile(path.join(game, "main.js"), "utf8");
  assert.ok(entry.includes("const events = stepPlayer(p, inp, raceTime);"));
  const qa = entry.replace("const events = stepPlayer(p, inp, raceTime);",
    "const events = stepPlayer(p, qaInputs(), raceTime);")
    .replace("  renderer.render(scene, camera);",
      "  if (++qaFrames <= 3 || (phase === 'running' && qaFrames % 240 === 0) || (phase === 'finished' && !qaFinishDrawn)) { renderer.render(scene, camera); if (phase === 'finished') qaFinishDrawn = true; }") + `
import { COURSE } from "./shared/course.js";
import { PRACTICE_STORAGE } from "./ghost-practice.js";
const qaSprings=COURSE.filter(o=>o.type==="spring-pads");
const qaSneakers=COURSE.filter(o=>o.type==="sneaker-cannon");
let qaFrames=0, qaFinishDrawn=false;
function qaInputs() {
  const lane=-11.65, spring=qaSprings.find(o=>p.z>=o.z-18&&p.z<o.z+o.gapZ);
  return {x:Math.abs(p.x-lane)<.13?0:Math.sign(lane-p.x),forward:0,
    jump:!!spring&&p.grounded&&p.z>=spring.z-3,
    dive:qaSneakers.some(o=>p.z>=o.z-4&&p.z<o.z+o.length+1)&&p.grounded&&!spring&&p.diveCd<.01&&Math.round(raceTime/SIM.dt)%12===0};
}
window.readGhostSmoke=()=>({sceneGhost:scene.getObjectByName("Personal best ghost")?.visible??false,
  saved:localStorage.getItem(PRACTICE_STORAGE), standardBest:localStorage.getItem(COURSE_RECORD_KEY),
  phase, raceTime, seed:p.padSeed, falls:p.falls, hits:p.hits, finish:p.finishTime, progress:p.z});
`;
  const server=http.createServer(async (req,res)=>{
    try {
      const rel=new URL(req.url,"http://localhost").pathname.slice(1)||"index.html";
      const file=path.resolve(game,rel);
      if (!file.startsWith(game+path.sep)) throw new Error();
      const body=rel==="main.js"?qa:await fs.readFile(file);
      res.writeHead(200,{"Content-Type":{".html":"text/html",".css":"text/css",".js":"text/javascript",".glb":"model/gltf-binary"}[path.extname(file)]||"application/octet-stream"});
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
  let browser;
  try {
    browser=await chromium.launch({
      executablePath:process.env.CHROMIUM_BIN||undefined, headless:true,
      args:["--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-dev-shm-usage"],
    });
    for (const [mode,viewport] of [["desktop",{width:1130,height:750}],["phone-sized",{width:390,height:740}]]) {
      const context=await browser.newContext({viewport,isMobile:mode!=="desktop",hasTouch:mode!=="desktop",
        reducedMotion:mode==="desktop"?"no-preference":"reduce"});
      if (process.env.THREE_VENDOR) await context.route("https://cdn.jsdelivr.net/npm/three@0.170.0/**",async route=>{
        const sub=route.request().url().split("@0.170.0/")[1];
        const file=sub==="build/three.module.js"?"three.module.js":sub;
        await route.fulfill({contentType:"text/javascript",body:await fs.readFile(path.join(process.env.THREE_VENDOR,file))});
      });
      await context.addInitScript(()=>{
        let next=[], t;
        window.requestAnimationFrame=fn=>next.push(fn);
        window.tickGhostSmoke=n=>{
          t??=performance.now();
          for(let i=0;i<n;i++){ const callbacks=next;next=[];t+=1000/60;for(const fn of callbacks)fn(t); }
        };
      });
      const page=await context.newPage(), errors=[];
      page.on("pageerror", e=>errors.push(e.message));
      await page.goto("http://127.0.0.1:"+server.address().port);
      await page.waitForFunction(()=>typeof window.readGhostSmoke==="function");
      const option=page.getByRole("checkbox",{name:"Ghost practice"});
      assert.equal(await option.isChecked(),false);
      await page.locator("#btn-start").click();
      const normal=await page.evaluate(()=>{
        for(let i=0;i<200&&window.readGhostSmoke().phase!=="finished";i++)window.tickGhostSmoke(60);
        return window.readGhostSmoke();
      });
      assert.deepEqual([normal.phase,normal.hits,normal.falls,normal.progress],["finished",0,0,3840]);
      assert.equal(normal.saved,null);
      assert.equal(normal.sceneGhost,false);
      assert.equal(Number(normal.standardBest),normal.finish);
      assert.match(await page.locator("#ov-kicker").textContent(),/SOLO TIME TRIAL/);
      const toast=page.locator("#ghost-saved-toast"), status=page.locator("#ghost-saved-status");
      assert.equal(await toast.isVisible(),false);
      if (mode==="desktop") await option.check(); else await option.tap();
      assert.equal(await option.isChecked(),true);
      assert.match(await page.locator("#ghost-practice-hint").textContent(),/Finish a run/);
      await page.locator("#btn-start").click();
      const result=await page.evaluate(()=>{
        for(let i=0;i<200&&window.readGhostSmoke().phase!=="finished";i++)window.tickGhostSmoke(60);
        return window.readGhostSmoke();
      });
      assert.deepEqual([result.phase,result.hits,result.falls,result.progress],["finished",0,0,3840]);
      assert.equal(result.standardBest,normal.standardBest);
      assert.notEqual(result.seed,normal.seed);
      assert.match(await page.locator("#ov-kicker").textContent(),/GHOST PRACTICE/);
      assert.equal(JSON.parse(result.saved).key.seed,result.seed);
      assert.match(await page.locator("#ov-title").textContent(),/New best/);
      // Read both boxes in one round trip: the notice is a real 3-second timer and slow
      // software-GL runners can otherwise let it expire between separate locator calls.
      const boxes=await page.evaluate(()=>{const r=e=>{const b=e?.getBoundingClientRect();return b&&b.height?{y:b.y,height:b.height}:null;};
        return {toast:r(document.querySelector("#ghost-saved-toast")),start:r(document.querySelector("#btn-start"))};});
      assert.ok(boxes.toast&&boxes.start,"toast and start control are both laid out");
      assert.ok(boxes.toast.y+boxes.toast.height<=boxes.start.y,"toast must not overlap result controls");
      assert.equal(await toast.textContent(),"New ghost saved");
      assert.equal(await status.textContent(),"New ghost saved");
      assert.equal(await status.getAttribute("role"),"status");
      assert.equal(await toast.evaluate(node=>getComputedStyle(node).animationName),"none");
      await page.reload();
      await page.waitForFunction(()=>typeof window.readGhostSmoke==="function");
      if (mode==="desktop") await option.check(); else await option.tap();
      assert.match(await page.locator("#ghost-practice-hint").textContent(),/Local ghost ready/);
      await page.locator("#btn-start").click();
      const replay=await page.evaluate(()=>{window.tickGhostSmoke(245);return window.readGhostSmoke();});
      assert.equal(replay.phase,"running");
      assert.equal(replay.seed,result.seed);
      assert.equal(replay.sceneGhost,true);
      assert.equal(replay.saved,result.saved);
      const tie=await page.evaluate(()=>{
        for(let i=0;i<200&&window.readGhostSmoke().phase!=="finished";i++)window.tickGhostSmoke(60);
        return window.readGhostSmoke();
      });
      assert.equal(tie.finish,result.finish);
      assert.equal(await toast.isVisible(),false);
      assert.equal(await status.textContent(),"");
      assert.deepEqual(errors,[]);
      console.log(JSON.stringify({mode,normalFinish:normal.finish,finish:result.finish,seed:result.seed,soloRecordPreserved:result.standardBest===normal.standardBest,ghostRendered:replay.sceneGhost,progress:replay.progress,firstToast:true,tieToast:false,errors}));
      await context.close();
    }
  } finally {
    if(browser) await browser.close();
    await new Promise(ok=>server.close(ok));
  }
}
run().catch(e=>{ console.error(e); process.exitCode=1; });
