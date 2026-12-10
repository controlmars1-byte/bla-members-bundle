// Opt-in guest fullscreen check via the actual bundled local app.
const assert=require("node:assert/strict"),net=require("node:net"),path=require("node:path");
const {spawn}=require("node:child_process"),{once}=require("node:events");
const {readFile}=require("node:fs/promises"),delay=require("node:timers/promises").setTimeout;
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const socket=net.createServer();await new Promise(r=>socket.listen(0,"127.0.0.1",r));
 const port=socket.address().port;await new Promise(r=>socket.close(r));
 const origin="http://127.0.0.1:"+port;
 const child=spawn(process.execPath,["server.mjs"],{cwd:path.resolve(__dirname,"../../.."),
   env:{PATH:process.env.PATH,PORT:String(port),SITE_ORIGIN:origin},stdio:["ignore","pipe","pipe"]});
 let log="",browser;
 const vendor=process.env.PILOT_THREE_MODULE?await readFile(process.env.PILOT_THREE_MODULE,"utf8"):null;
 for(const stream of [child.stdout,child.stderr])stream.on("data",chunk=>log+=chunk);
 const near=(n,w)=>Math.abs(n-w)<=2;
 async function surface(page,id,viewport){
   const box=await page.locator(id).boundingBox();
   assert.ok(box&&near(box.x,0)&&near(box.y,0)&&near(box.width,viewport.width)&&near(box.height,viewport.height),JSON.stringify(box));
 }
 try{
   for(let i=0;i<80&&!log.includes("members server up");i++)await delay(100);
   assert.match(log,/members server up/);
   browser=await chromium.launch({headless:true,executablePath:process.env.PILOT_CHROMIUM_PATH||undefined,
     args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
   const entries=[],errors=[];
   for(const kind of ["desktop","touch","fallback"]){
      const mobile=kind==="touch",fallback=kind==="fallback";
      const viewport=mobile?{width:390,height:760}:{width:1130,height:750};
      const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:mobile?"reduce":"no-preference"});
      if(vendor||fallback)await ctx.route("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
        route=>fallback?route.abort():route.fulfill({status:200,body:vendor,contentType:"text/javascript"}));
      await ctx.addInitScript(()=>{
        window.qaGuestCues=[];
        addEventListener("DOMContentLoaded",()=>{
          const observer=new MutationObserver(()=>{
             const cue=document.querySelector("#guest-countdown");
             if(cue&&!cue.hidden&&cue.textContent&&window.qaGuestCues.at(-1)!==cue.textContent)window.qaGuestCues.push(cue.textContent);
          });
          observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["hidden"],characterData:true});
        });
        document.addEventListener("lolnba-pilot-state",e=>window.qaGuest=e.detail);
        const raf=requestAnimationFrame.bind(window);
        window.requestAnimationFrame=fn=>setTimeout(()=>raf(fn),110);
      });
      const page=await ctx.newPage();page.on("pageerror",error=>errors.push(error.message));
      const click=element=>mobile?element.tap():element.click();
      assert.equal((await page.goto(origin+"/game/index.html")).status(),200);
      await click(page.getByRole("link",{name:"FREE CASUAL RACE"}));
      await page.waitForURL(origin+"/game/guest");
      await page.waitForFunction(f=>document.querySelector("main")?.dataset.guestRenderer===(f?"2d":"3d"),fallback);
      await surface(page,fallback?"#court":"#court3d",viewport);
      assert.equal(await page.locator("#guest-sheet").isVisible(),true);
      assert.match(await page.getByRole("heading",{level:1}).innerText(),/Free Casual Race/i);
      const start=page.getByRole("button",{name:"Join free casual race"});
      assert.match(await start.innerText(),/START RUN/);
      assert.equal(await page.getByRole("link",{name:"Exit guest race to solo play"}).isVisible(),true);
      if(fallback)assert.match(await page.locator("#three-status").innerText(),/same race is shown in 2D/);
      await click(start);
      await page.waitForFunction(()=>document.querySelector("main")?.dataset.guestPhase==="lobby");
      assert.equal(await page.getByRole("heading",{name:"Pick your head"}).isVisible(),true);
      assert.match(await page.locator("#guest-lobby-clock").innerText(),/Race starts in/);
      assert.match(await page.locator("#guest-avatar-note").innerText(),/starts automatically/);
      assert.equal(await page.getByText("Guests",{exact:true}).isVisible(),true);
      assert.match(await page.locator("#guest-field-note").innerText(),/Guests fill open AI Racer places/);
      assert.equal(await page.locator("#population-room-note").isVisible(),false);
      await page.locator("#avatar").selectOption({index:fallback?3:mobile?2:1});
      entries.push({page,mobile,fallback,viewport});
   }
   const roomIds=[];
   for(const {page,mobile,fallback,viewport} of entries){
      await page.waitForFunction(()=>document.querySelector("main")?.dataset.guestPhase==="race"&&window.qaGuest?.room?.tick>12,undefined,{timeout:21000});
      await surface(page,fallback?"#court":"#court3d",viewport);
      assert.equal(await page.locator("#guest-sheet").isVisible(),false);
      assert.equal(await page.locator("#roster").isVisible(),false);
      assert.equal(await page.getByRole("link",{name:"Exit guest race to solo play"}).isVisible(),true);
      assert.notEqual(await page.locator("#guest-timer").innerText(),"00:00.00");
      const cue=await page.evaluate(()=>window.qaGuestCues);
      assert.ok(cue.includes("GO!")&&cue.some(c=>["3","2","1"].includes(c)),JSON.stringify(cue));
      const view=await page.evaluate(()=>window.qaGuest);
      roomIds.push(view.room.id);
      assert.equal(view.room.roster.length,3);
      assert.equal(view.room.racers.filter(r=>r.minion).length,12);
      assert.equal(view.room.racers.filter(r=>r.aiRacer).length,15);
      if(mobile){
        const left=await page.locator('[data-control="left"]').boundingBox();
        const jump=await page.locator('[data-control="jump"]').boundingBox();
        assert.ok(left.x<30&&jump.x>viewport.width*.57&&left.height>=44&&jump.height>=44);
        await page.locator('[data-control="jump"]').tap();
      }else await page.keyboard.press("Space");
      await page.waitForFunction(()=>window.qaGuest.self.lastInputSeq>0);
   }
   assert.equal(new Set(roomIds).size,1);
   assert.deepEqual(errors,[]);
   for(const {page} of entries){
      await page.getByRole("link",{name:"Exit guest race to solo play"}).click();
      await page.waitForURL(origin+"/game/index.html");
   }
   console.log("actual route: desktop/touch full viewport before and after start; avatar lobby then visible countdown / GO, fast HUD and ergonomic touch; 3D/2D same signed-out authoritative race and working exit");
 }finally{
   await browser?.close();
   if(child.exitCode===null){child.kill();await once(child,"exit");}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
