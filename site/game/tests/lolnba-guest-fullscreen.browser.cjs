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
   for(const kind of ["desktop","touch360","touch390"]){
      const mobile=kind.startsWith("touch"),fallback=false;
      const viewport=kind==="touch360"?{width:360,height:800}:mobile?{width:390,height:844}:{width:1440,height:900};
      const ctx=await browser.newContext({viewport,isMobile:mobile,hasTouch:mobile,reducedMotion:mobile?"reduce":"no-preference"});
      if(vendor||fallback)await ctx.route("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
        route=>fallback?route.abort():route.fulfill({status:200,body:vendor,contentType:"text/javascript"}));
      await ctx.addInitScript(()=>{
        window.qaGuestCues=[];
        addEventListener("DOMContentLoaded",()=>{
          const observer=new MutationObserver(()=>{
             const cue=document.querySelector("#guest-countdown");
             if(cue&&!cue.hidden&&cue.textContent&&window.qaGuestCues.at(-1)?.value!==cue.textContent){
                const box=cue.getBoundingClientRect();
                window.qaGuestCues.push({value:cue.textContent,top:box.top,viewport:innerHeight});
             }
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
      assert.match(await start.innerText(),/PLAY SOLO|START RUN/);
      assert.equal(await page.getByRole("link",{name:"Exit guest race to solo play"}).isVisible(),true);
      assert.doesNotMatch(await page.locator("main").innerText(),/private playtest|not connected/i);
      assert.equal(await page.locator("#guest-connection").isVisible(),false);
      let release;
      const held=new Promise(resolve=>{release=resolve;});
      await page.route("**/game/guest/api/join",async route=>{await held;await route.continue();});
      const response=page.waitForResponse(r=>r.url().endsWith("/game/guest/api/join"));
      await click(start);
      assert.equal(await page.locator("#guest-connection").innerText(),"Connecting…");
      release();
      assert.equal((await response).status(),201);
      await page.waitForFunction(()=>document.querySelector("main")?.dataset.guestPhase==="lobby");
      assert.equal(await page.getByRole("heading",{name:"Pick your head"}).isVisible(),true);
      assert.match(await page.locator("#guest-lobby-clock").innerText(),/Race starts in/);
      assert.match(await page.locator("#guest-avatar-note").innerText(),/starts automatically/);
      assert.equal(await page.locator("#guest-connection").innerText(),"Joined");
      const dims=await page.locator(".guest-card").evaluate(e=>({h:e.clientHeight,scroll:e.scrollHeight}));
      assert.ok(dims.scroll-dims.h<=1,JSON.stringify(dims));
      if(mobile)assert.equal(await page.locator("#guest-avatar-tiles").evaluate(e=>e.scrollWidth>e.clientWidth),true);
      assert.equal(await page.getByText("Guests",{exact:true}).isVisible(),true);
      assert.match(await page.locator("#guest-field-note").innerText(),/Guests fill open AI Racer places/);
      assert.equal(await page.locator("#population-room-note").isVisible(),false);
      const tileIndex=mobile?6:2;
      const tile=page.locator("#guest-avatar-tiles button").nth(tileIndex);
      await click(tile);
      await page.waitForFunction(i=>document.querySelectorAll("#guest-avatar-tiles button")[i]?.getAttribute("aria-pressed")==="true",tileIndex);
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
      const cues=await page.evaluate(()=>window.qaGuestCues);
      assert.ok(cues.some(c=>c.value==="GO!")&&cues.some(c=>["3","2","1"].includes(c.value)),JSON.stringify(cues));
      assert.ok(cues.every(c=>c.top>=c.viewport*.59),JSON.stringify(cues));
      await page.locator("#guest-controls summary").click();
      assert.equal(await page.locator(".guest-touch-help").isVisible(),mobile);
      assert.equal(await page.locator(".guest-key-help").isVisible(),!mobile);
      await page.locator("#guest-controls summary").click();
      const tick=await page.evaluate(()=>window.qaGuest.room.tick);
      await page.getByRole("button",{name:"Open race menu"}).click();
      assert.equal(await page.getByRole("dialog").isVisible(),true);
      assert.equal(await page.getByRole("dialog").getByRole("link",{name:"EXIT"}).isVisible(),true);
      await page.waitForFunction(n=>window.qaGuest.room.tick>n+4,tick);
      await page.getByRole("button",{name:"RESUME"}).click();
      assert.equal(await page.getByRole("dialog").isVisible(),false);
      assert.equal(await page.evaluate(()=>document.activeElement.id),"court3d","Resume puts focus on the court for the next jump");
      const view=await page.evaluate(()=>window.qaGuest);
      roomIds.push(view.room.id);
      assert.equal(view.room.roster.length,3);
      assert.equal(view.room.racers.filter(r=>r.minion).length,12);
      assert.equal(view.room.racers.filter(r=>r.aiRacer).length,15);
      if(mobile){
        const left=await page.locator('[data-control="left"]').boundingBox();
        const jump=await page.locator('[data-control="jump"]').boundingBox();
        assert.ok(left.x<30&&jump.x>viewport.width*.57&&left.height>=44&&jump.height>=44);
      }
      const inputs=[
        ["left","ArrowLeft",v=>v.x===1],["right","ArrowRight",v=>v.x===-1],
        ["jump","Space",v=>v.jump===true],["dive","Shift",v=>v.dive===true],
      ];
      for(const [control,key,match] of inputs){
        const accepted=page.waitForResponse(r=>{
          if(!r.url().endsWith("/game/guest/api/input"))return false;
          return match(r.request().postDataJSON()||{});
        });
        if(mobile)await page.locator('[data-control="'+control+'"]').tap();
        else await page.keyboard.press(key);
        assert.equal((await accepted).status(),200);
      }
      await page.waitForFunction(()=>window.qaGuest.self.lastInputSeq>0);
   }
   assert.equal(new Set(roomIds).size,1);
   assert.deepEqual(errors,[]);
   for(const {page} of entries){
      await page.getByRole("link",{name:"Exit guest race to solo play"}).click();
      await page.waitForURL(origin+"/game/index.html");
   }
   console.log("actual route: 1440×900, 360×800, 390×844; full viewport, real Connecting/Joined, single-screen horizontal avatars, low countdown, appropriate controls, visual menu leaves server ticking, signed-out Exit");
 }finally{
   await browser?.close();
   if(child.exitCode===null){child.kill();await once(child,"exit");}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
