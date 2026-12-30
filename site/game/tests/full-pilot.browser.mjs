
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { startPilotServer } from "../tournament/serve-pilot.mjs";
import { runFullPilotRace } from "./full-pilot-driver.mjs";
import { onlinePilotFixture } from "./online-pilot-fixture.mjs";

// Browser check for the full race, not a renderer benchmark. The normal spawn
// and physics are unchanged. Only server wall clock and QA frame frequency are
// accelerated / sampled. Desktop drives through the real item firing UI once.
let ms=0;
const productionRoute=process.env.LOLNBA_FULL_ONLINE==="1";
const server=productionRoute ? await onlinePilotFixture(()=>ms)
  : await startPilotServer({now:()=>ms,autoTick:false,minionsEnabled:true});
const api=productionRoute?"/game/online/api/":"/api/";
const tokenKey=productionRoute?"lolnba-member-race-token":"lolnba-local-pilot-token";
const seat=index=>index===0?"one":"two";
const vendor=process.env.PILOT_THREE_MODULE?await readFile(process.env.PILOT_THREE_MODULE,"utf8"):null;
const contexts=[], screens=[], errors=[];
let browser;
const poll={polling:50,timeout:10_000};
const tokens=[], ids=[], seen=[];
async function op(index,action,raw) {
  // Keep scripted input sequence numbers ahead of the browsers’ reconnect releases.
  if(action==='input')raw={...raw,seq:10_000+2*raw.seq};
  const res=await fetch(server.origin+api+action,{method:raw?"POST":"GET",
    headers:{Authorization:"Bearer "+tokens[index],...(productionRoute?{Cookie:"qa-seat="+seat(index)}:{}),...(raw?{Origin:server.origin,"Content-Type":"application/json"}:{})},
    ...(raw?{body:JSON.stringify(raw)}:{})});
  const body=await res.json();
  assert.equal(res.status,200,action+":"+body.error);
  return body;
}
try {
  browser=await chromium.launch({executablePath:process.env.PILOT_CHROMIUM_PATH||undefined,headless:true,
    args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  for (const mobile of [false,true]){
    const context=await browser.newContext({viewport:mobile?{width:390,height:750}:{width:1100,height:830},isMobile:mobile,hasTouch:mobile});
    contexts.push(context);
    if(vendor)await context.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.170\.0\/build\/three\.module(\.min)?\.js$/,r=>r.fulfill({status:200,contentType:"text/javascript",body:vendor}));
    if(productionRoute)await context.addCookies([{name:"qa-seat",value:seat(Number(mobile)),url:server.origin,httpOnly:true}]);
    const page=await context.newPage();screens.push(page);
    page.on("pageerror",e=>errors.push(e.message));
    await page.addInitScript(()=>{
      document.addEventListener("lolnba-pilot-state",e=>{window.qaView=e.detail;});
      // Render samples at ~10fps, not a frame-rate or performance claim.
      const raf=requestAnimationFrame.bind(window);
      window.requestAnimationFrame=fn=>setTimeout(()=>raf(fn),100);
    });
    await page.goto(server.origin+(productionRoute?"/game/online":"/3d"));
    await page.waitForFunction(()=>document.querySelector("#three-status").textContent.includes("authoritative"),undefined,poll);
    await page.fill("#alias",mobile?"Mobile viewer":"Collector");
    await page.click("#join button");
    await page.waitForFunction(()=>window.qaView?.room?.lockAt,undefined,poll);
    tokens.push(await page.evaluate(key=>sessionStorage.getItem(key),tokenKey));
    ids.push(await page.evaluate(()=>window.qaView.self.id));
  }
  const v=await op(0,"state");
  let rocketViaBrowser=false;
  const trace=await runFullPilotRace({ids,lockAt:v.room.lockAt,setClock:t=>{ms=t;},
    expectedMinions:productionRoute?12:49,expectedAIRacers:productionRoute?16:0,
    read:k=>op(k,"state"),apply:op,
    milestone:async waypoint=>{
      for(const page of screens) {
        await page.waitForFunction(t=>window.qaView?.room?.phase==="race"&&window.qaView?.room?.tick===t,waypoint.tick,poll);
        assert.equal(await page.locator("#court3d").isVisible(),true);
        assert.equal(await page.locator("#court").isVisible(),false);
        if(productionRoute) {
          assert.equal((await page.locator("#roster li").allTextContents()).filter(s=>s.startsWith("AI Racer ")).length,16);
          assert.match(await page.locator("#ai-legend").innerText(),/16 gold AI racers/);
        }
      }
      seen.push(waypoint.district);
    },
    requestShot:async(kind,round)=>{
      if(kind!=="rocket"||rocketViaBrowser)return op(0,kind==="rocket"?"fire-rocket":"fire-item",{round,kind});
      const page=screens[0];
      await page.waitForFunction(()=>document.querySelector("#rack-summary").textContent.includes("Ready: rocket"),undefined,poll);
      const canvas=page.locator("#court3d");await canvas.scrollIntoViewIfNeeded();
      const box=await canvas.boundingBox();
      const reply=page.waitForResponse(r=>r.url().endsWith("/api/fire-rocket"));
      await page.keyboard.down("ArrowDown");
      await page.mouse.dblclick(box.x+box.width*.56,box.y+box.height*.55);
      await page.keyboard.up("ArrowDown");
      const res=await reply;
      assert.equal(res.status(),200);
      const result=await res.json();
      if(result.fired)rocketViaBrowser=true;
      return result;
    }
  });
  assert.equal(rocketViaBrowser,true);
  assert.deepEqual(seen,[1,2,3,4,5,6,7,8,9,10]);
  for(const page of screens){
    await page.waitForFunction(()=>window.qaView?.room?.phase==="complete",undefined,poll);
    assert.equal(await page.locator("#results li").count(),2);
  }
  assert.deepEqual(errors,[]);
  console.log("Full 3D browser QA ("+(productionRoute?"online route":"private route")+"; desktop + phone viewport, scripted controls)",JSON.stringify({...trace,seen}));
} finally {
  for (const context of contexts) await context.close();
  if(browser)await browser.close();
  await server.close();
}
