// Actual bundled local route, two signed-out Chromium profiles.
const assert=require("node:assert/strict"),net=require("node:net"),path=require("node:path");
const {spawn}=require("node:child_process"),{once}=require("node:events");
const {readFile}=require("node:fs/promises"),delay=require("node:timers/promises").setTimeout;
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const s=net.createServer();await new Promise(r=>s.listen(0,"127.0.0.1",r));
 const port=s.address().port;await new Promise(r=>s.close(r));
 const origin="http://127.0.0.1:"+port;
 const child=spawn(process.execPath,["server.mjs"],{cwd:path.resolve(__dirname,"../../.."),
   env:{PATH:process.env.PATH,PORT:String(port),SITE_ORIGIN:origin},stdio:["ignore","pipe","pipe"]});
 const vendor=process.env.PILOT_THREE_MODULE?await readFile(process.env.PILOT_THREE_MODULE,"utf8"):null;
 let log="",browser;
 for(const io of [child.stdout,child.stderr])io.on("data",chunk=>log+=chunk);
 try{
  for(let i=0;i<80&&!log.includes("members server up");i++)await delay(100);
  assert.match(log,/members server up/);
  browser=await chromium.launch({headless:true,executablePath:process.env.PILOT_CHROMIUM_PATH||undefined,
    args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  const entries=[], errors=[];
  for(const touch of [false,true]){
    const ctx=await browser.newContext({viewport:touch?{width:390,height:750}:{width:1130,height:760},isMobile:touch,hasTouch:touch});
    if(vendor)await ctx.route("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
      route=>route.fulfill({status:200,body:vendor,contentType:"text/javascript"}));
    await ctx.addInitScript(()=>{
      document.addEventListener("lolnba-pilot-state",e=>window.qaGuest=e.detail);
      const raf=requestAnimationFrame.bind(window);
      window.requestAnimationFrame=cb=>setTimeout(()=>raf(cb),110);
    });
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));
    const click=el=>touch?el.tap():el.click();
    assert.equal((await page.goto(origin+"/game/index.html")).status(),200);
    await click(page.getByRole("link",{name:"FREE CASUAL RACE"}));
    await page.waitForURL(origin+"/game/guest");
    assert.match(await page.locator("h1").innerText(),/FREE CASUAL RACE/);
    assert.deepEqual(await ctx.cookies(),[]);
    await page.waitForFunction(()=>document.querySelector("#three-status").textContent.includes("authoritative"));
    await click(page.getByRole("button",{name:"Join free casual race"}));
    await page.waitForFunction(()=>window.qaGuest?.room?.phase==="lobby");
    const tile=page.locator("#guest-avatar-tiles button").nth(touch?2:1);
    await click(tile);
    await page.waitForFunction(i=>document.querySelectorAll("#guest-avatar-tiles button")[i]?.getAttribute("aria-pressed")==="true",touch?2:1);
    entries.push({page,touch,token:await page.evaluate(()=>sessionStorage.getItem("lolnba-guest-race-token"))});
    const cookies=await ctx.cookies();
    assert.equal(cookies.length,1);
    assert.equal(cookies[0].name,"lolnba_guest_seat");
    assert.equal(cookies[0].path,"/game/guest/api/");
    assert.equal(cookies[0].httpOnly,true);
  }
  assert.notEqual(entries[0].token,entries[1].token);
  const rooms=[];
  for(const {page,touch,token} of entries){
    await page.waitForFunction(()=>window.qaGuest?.room?.phase==="race"&&window.qaGuest.room.tick>=4,undefined,{timeout:22000});
    assert.equal(await page.locator("#court3d").isVisible(),true);
    const v=await page.evaluate(()=>window.qaGuest);
    rooms.push(v.room.id);
    assert.equal(v.room.roster.length,2);
    assert.equal(v.room.racers.filter(p=>p.minion).length,12);
    assert.equal(v.room.racers.filter(p=>p.aiRacer).length,16);
    if(touch)await page.locator('[data-control="jump"]').tap();
    else await page.keyboard.press("Space");
    await page.waitForFunction(()=>window.qaGuest.self.lastInputSeq>0);
    assert.equal(await page.evaluate(async token=>(await fetch("/game/online/api/state",{headers:{Authorization:"Bearer "+token}})).status,token),401);
  }
  assert.equal(rooms[0],rooms[1]);
  assert.deepEqual(errors,[]);
  console.log("actual game route: desktop and touch signed-out profiles joined the same 3D guest race (2 guests, 16 ordinary AI, 12 Minions), chose avatars and sent inputs; member route denied their tokens");
 }finally{
  await browser?.close();
  if(child.exitCode===null){child.kill();await once(child,"exit");}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
