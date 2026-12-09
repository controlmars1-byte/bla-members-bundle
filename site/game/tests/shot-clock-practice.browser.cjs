// Optional desktop and touch-emulation smoke; not a physical-phone signoff.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("node:fs/promises");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");

async function run() {
  const base = path.resolve(__dirname, "..");
  // Optional exact-app smoke: run against a local instance of the bundled server,
  // not a production hostname. The default still tests the isolated drill.
  const app = process.env.SHOT_CLOCK_APP_ORIGIN ? new URL(process.env.SHOT_CLOCK_APP_ORIGIN) : null;
  if (app) assert.ok((app.protocol === "http:" || app.protocol === "https:") &&
    ["127.0.0.1","localhost","[::1]"].includes(app.hostname) &&
    app.pathname === "/" && !app.username && !app.password && !app.search && !app.hash,
    "SHOT_CLOCK_APP_ORIGIN must be a local loopback origin");
  const server=app ? null : http.createServer(async(req,res)=>{
    try {
      const file=path.resolve(base, "."+new URL(req.url,"http://localhost").pathname);
      if (!file.startsWith(base + path.sep)) throw new Error("Not found");
      const body=await fs.readFile(file);
      res.writeHead(200,{"Content-Type":file.endsWith(".html")?"text/html":"text/javascript"});
      res.end(body);
    } catch { if (!res.headersSent) res.writeHead(404); res.end(); }
  });
  if (server) await new Promise(ok=>server.listen(0,"127.0.0.1",ok));
  const route=app ? new URL("/game/shot-clock.html",app).href : "http://127.0.0.1:"+server.address().port+"/shot-clock.html";
  let browser;
  try {
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_BIN||undefined,
      args:["--disable-dev-shm-usage"]});
    for (const [mode,viewport] of [["desktop",{width:1100,height:750}],["touch",{width:390,height:720}]]) {
      const touch=mode==="touch";
      const context=await browser.newContext({viewport,isMobile:touch,hasTouch:touch});
      await context.addInitScript(()=>{
        let frames=[], now;
        window.requestAnimationFrame = fn => { frames.push(fn); };
        window.stepCourt=n=>{
          now??=performance.now();
          for(let i=0;i<n;i++){ const f=frames;frames=[];now+=1000/60;for (const fn of f) fn(now); }
        };
      });
      const page=await context.newPage(), errors=[];
      page.on("pageerror",e=>errors.push(e.message));
      const response=await page.goto(route);
      assert.equal(response.status(),200);
      const start=page.locator("#start"), launch=page.locator("#shoot"), t=page.locator("#time");
      const step=n=>page.evaluate(n=>window.stepCourt(n),n);
      const client=touch?await context.newCDPSession(page):null;
      const tap=el=>touch?el.tap():el.click();
      const press=async dir=>{
        if (!touch) return page.keyboard.down(dir==="left"?"ArrowLeft":"ArrowRight");
        const {x,y,width,height}=await page.locator("#"+dir).boundingBox();
        await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:x+width/2,y:y+height/2}]});
      };
      const release=dir=>touch?client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]})
        :page.keyboard.up(dir==="left"?"ArrowLeft":"ArrowRight");
      await tap(start);
      await step(3);
      assert.match(await t.textContent(),/^2[34]\./);
      if (touch) await tap(launch); else await page.keyboard.press("Space");
      await step(88);
      assert.equal(await page.locator("#score").textContent(),"1 / 3");
      for (const dir of ["left","right"]) {
        if (touch) await tap(launch); else await page.keyboard.press("Space");
        await press(dir);
        await step(8);
        await release(dir);
        await step(80);
      }
      assert.equal(await page.locator("#score").textContent(),"3 / 3");
      assert.equal(await page.locator("#feedback").textContent(),"Challenge passed!");
      const mixedScore=page.locator("#practice-score");
      const baseScore=await mixedScore.textContent();
      assert.match(baseScore,/Styles 1 \/ 3 · Difficulty 2/);
      await tap(start);
      const style=page.locator("#style");
      const shoot=async()=>{
        if(touch) await tap(launch);
        else { await page.locator("#court").focus(); await page.keyboard.press("Space"); }
      };
      await style.selectOption("bank");
      await shoot();await step(90);
      await style.selectOption("swish");
      await shoot();await step(90);
      await style.selectOption("crossover");
      await shoot();await press("right");await step(17);await release("right");
      await press("left");await step(9);await release("left");
      await step(72);
      assert.equal(await page.locator("#score").textContent(),"3 / 3");
      assert.match(await mixedScore.textContent(),/Styles 3 \/ 3 · Difficulty 6/);
      assert.equal(await page.locator("#feedback").textContent(),"Challenge passed!");
      await tap(start);
      await step(1444);
      assert.equal(await page.locator("#feedback").textContent(),"Shot clock expired. Try again?");
      assert.equal(await t.textContent(),"0.0");
      assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage)),[]);
      assert.deepEqual(errors,[]);
      console.log(mode+": repeated Bank and mixed styles, restart, timeout, no storage writes, zero page errors");
      await context.close();
    }
  } finally {
    if (browser) await browser.close();
    if (server) await new Promise(ok=>server.close(ok));
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
