// Opt-in Chromium test: node site/game/tests/pilot-3d.browser.mjs
// The browser must have Playwright's Chromium or PILOT_CHROMIUM_PATH.
// For an offline run set PILOT_THREE_MODULE to a trusted local Three 0.170.0 ES module.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright";
import {startPilotServer} from "../tournament/serve-pilot.mjs";
import {playtestPickupSites} from "../tournament/pilot.js";
import {FINISH_Z} from "../shared/course.js";
const vendor=process.env.PILOT_THREE_MODULE?await readFile(process.env.PILOT_THREE_MODULE,"utf8"):null;
const pickup=playtestPickupSites(FINISH_Z).crates[0];
const browser=await chromium.launch({executablePath:process.env.PILOT_CHROMIUM_PATH||undefined,
  args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"],headless:true});
try{
 for(const mobile of [false,true]){
  let time=0;
  const server=await startPilotServer({now:()=>time,autoTick:false,minionsEnabled:true,disconnectMs:100_000,
    spawnAt:m=>({x:pickup.x,z:pickup.z+(m.seat===0?-.6:5),vz:30})});
  const errors=[];
  const view=await browser.newContext({viewport:mobile?{width:390,height:750}:{width:1100,height:830},isMobile:mobile,hasTouch:mobile});
  try{
    if(vendor)await view.route("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",r=>r.fulfill({status:200,contentType:"text/javascript",body:vendor}));
    const page=await view.newPage();
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.addInitScript(()=>document.addEventListener("lolnba-pilot-state",e=>{window.qa=e.detail;}));
    await page.goto(server.origin+"/3d");
    await page.waitForFunction(()=>document.querySelector("#three-status").textContent.includes("authoritative"),{},{timeout:8000});
    await page.fill("#alias","Desktopmobile"+Number(mobile));await page.click("#join button");
    try{await page.waitForFunction(()=>window.qa?.room?.lockAt,{},{timeout:3500});}
    catch(e){console.log("join diagnostics",JSON.stringify({errors,details:await page.locator("#error").textContent(),status:await page.locator("#status").textContent(),qa:await page.evaluate(()=>window.qa)}));throw e;}
    const login2=await fetch(server.origin+"/api/join",{method:"POST",headers:{Origin:server.origin,"Content-Type":"application/json"},body:JSON.stringify({alias:"Second"})});
    const two=await login2.json();assert.equal(login2.status,201);
    time=await page.evaluate(()=>window.qa.room.lockAt);
    await page.waitForFunction(()=>window.qa?.room?.phase==="race");
    time+=90;await page.waitForFunction(()=>window.qa?.room?.tick>=5);
    const crates=await page.evaluate(()=>({held:window.qa.room.hasRocket,r:window.qa.room.racers.filter(x=>!x.minion),all:window.qa.room.racers.length,left:window.qa.room.crates.length}));
    assert.equal(crates.held,true,JSON.stringify(crates));assert.equal(crates.left,9);
    assert.equal(await page.locator("#court3d").isVisible(),true);
    assert.equal(await page.locator("#court").isVisible(),false);
    assert.match(await page.textContent("#rack-summary"),/Ready: rocket/);
    assert.deepEqual(await page.evaluate(()=>window.qa.room.racers.find(r=>r.id===window.qa.self.id).armed),["rocket"]);
    const canvas=page.locator("#court3d"); await canvas.scrollIntoViewIfNeeded(); const geom=await canvas.boundingBox();
    if(mobile){
      const startSeq=await page.evaluate(()=>window.qa.self.lastInputSeq);
      await canvas.evaluate(cv=>{
        cv.setPointerCapture=()=>{};
        for(const [id,dy] of [[96,0],[97,52]]){
          const ev=(type,y)=>new PointerEvent(type,{pointerType:"touch",pointerId:id,bubbles:true,cancelable:true,clientX:30,clientY:y});
          cv.dispatchEvent(ev("pointerdown",20));cv.dispatchEvent(ev("pointermove",20+dy));cv.dispatchEvent(ev("pointercancel",20+dy));
        }
      });
      await page.waitForTimeout(250);
      assert.equal(await page.evaluate(()=>window.qa.self.lastInputSeq),startSeq,"cancel is not Jump/Dive");
      await canvas.evaluate(cv=>{
        const ev=(type,id)=>new PointerEvent(type,{pointerType:"touch",pointerId:id,bubbles:true,cancelable:true,clientX:cv.getBoundingClientRect().left+25,clientY:cv.getBoundingClientRect().top+30});
        // Browser synthetic pointer events cannot acquire pointer capture;
        // mobile device emulation still exercises the actual UI event handlers.
        cv.setPointerCapture=()=>{};
        const st=document.querySelector('[data-control="left"]'); st.setPointerCapture=()=>{};
        st.dispatchEvent(ev("pointerdown",90));
        for(const id of [91,92]){cv.dispatchEvent(ev("pointerdown",id));cv.dispatchEvent(ev("pointerup",id));}
        st.dispatchEvent(ev("pointerup",90));
      });
    } else {
      await page.keyboard.down("ArrowDown");
      await page.mouse.dblclick(geom.x+geom.width*.56,geom.y+geom.height*.55);
      await page.keyboard.up("ArrowDown");
    }
    try{await page.waitForFunction(()=>window.qa?.room?.rockets?.length===1,{},{timeout:4500});}
    catch(e){console.log("shoot diagnostics",JSON.stringify({mobile,errors,detail:await page.locator("#error").textContent(),view:await page.evaluate(()=>({has:window.qa?.room?.hasRocket,phase:window.qa?.room?.phase,rockets:window.qa?.room?.rockets}))}));throw e;}
    const hud=await page.evaluate(()=>({held:window.qa.room.hasRocket,rockets:window.qa.room.rockets}));
    assert.equal(hud.held,false);
    assert.deepEqual(await page.evaluate(()=>window.qa.room.racers.find(r=>r.id===window.qa.self.id).armed),[]);assert.equal(hud.rockets.length,1);
    const mirror=await fetch(server.origin+"/api/state",{headers:{Authorization:"Bearer "+two.token}}).then(r=>r.json());
    assert.deepEqual(mirror.room.rockets,hud.rockets);
    assert.deepEqual(errors,[]);
    console.log((mobile?"mobile viewport + simulated two-finger input":"desktop")+" WebGL canvas loaded; collected and fired leader rocket; second HTTP viewer saw same projectile, no page errors.");
  }finally{await view.close();await server.close();}
 }
}finally{await browser.close();}
