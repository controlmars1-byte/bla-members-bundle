// Opt-in Ticket 1 full finish. The exact bundled server runs on loopback.
// Its child-only IPC clock advances time, never positions or results.
const assert=require("node:assert/strict"),net=require("node:net"),path=require("node:path");
const {fork}=require("node:child_process"),{once}=require("node:events");
const {readFile}=require("node:fs/promises"),delay=require("node:timers/promises").setTimeout;
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const {runFullPilotRace}=await import("./full-pilot-driver.mjs");
 const socket=net.createServer();await new Promise(r=>socket.listen(0,"127.0.0.1",r));
 const port=socket.address().port;await new Promise(r=>socket.close(r));
 const origin="http://127.0.0.1:"+port;
 const qaPreload=`
  import { performance } from "node:perf_hooks";
  let clock=0;const epoch=Date.now();
  Object.defineProperty(performance,"now",{value:()=>clock});
  Date.now=()=>epoch+clock;
  process.on("message",({qaClock}={})=>{
    if(Number.isSafeInteger(qaClock)&&qaClock>=clock){clock=qaClock;process.send({qaClock});}
  });
 `;
 const child=fork(path.join(__dirname,"../../../server.mjs"),[],{
   execArgv:["--import","data:text/javascript,"+encodeURIComponent(qaPreload)],
   cwd:path.resolve(__dirname,"../../.."),env:{PATH:process.env.PATH,PORT:String(port),SITE_ORIGIN:origin},
   stdio:["ignore","pipe","pipe","ipc"]});
 const vendor=process.env.PILOT_THREE_MODULE?await readFile(process.env.PILOT_THREE_MODULE,"utf8"):null;
 let log="",browser,clockAck=Promise.resolve();
 const setClock=clock=>{
   clockAck=once(child,"message").then(([m])=>assert.equal(m.qaClock,clock));
   child.send({qaClock:clock});
 };
 for(const s of [child.stdout,child.stderr])s.on("data",c=>log+=c);
 const entries=[],errors=[];
 try{
   for(let i=0;i<100&&!log.includes("members server up");i++)await delay(70);
   assert.match(log,/members server up/);
   browser=await chromium.launch({headless:true,executablePath:process.env.PILOT_CHROMIUM_PATH||undefined,
     args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
   for(const fallback of [false,true]){
     const ctx=await browser.newContext({viewport:fallback?{width:390,height:844}:{width:1440,height:900},
       isMobile:fallback,hasTouch:fallback,reducedMotion:fallback?"reduce":"no-preference"});
     if(vendor||fallback)await ctx.route("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
       r=>fallback?r.abort():r.fulfill({status:200,contentType:"text/javascript",body:vendor}));
     await ctx.addInitScript(()=>{
       document.addEventListener("lolnba-pilot-state",e=>window.qaGuestFinish=e.detail);
       const raf=requestAnimationFrame.bind(window);
       window.requestAnimationFrame=fn=>setTimeout(()=>raf(fn),180);
     });
     const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));
     assert.equal((await page.goto(origin+"/game/guest")).status(),200);
     await page.waitForFunction(f=>document.querySelector("main").dataset.guestRenderer===(f?"2d":"3d"),fallback);
     const start=page.getByRole("button",{name:"Join free casual race"});
     if(fallback)await start.tap();else await start.click();
     await page.waitForFunction(()=>window.qaGuestFinish?.room?.phase==="lobby");
     assert.equal(await page.locator("#guest-connection").innerText(),"Joined");
     if(fallback)assert.match(await page.locator("#guest-fallback").innerText(),/Continuing in 2D/);
     const [cookie]=await ctx.cookies();
     const token=await page.evaluate(()=>sessionStorage.getItem("lolnba-guest-race-token"));
     const id=await page.evaluate(()=>window.qaGuestFinish.self.id);
     entries.push({page,cookie:cookie.name+"="+cookie.value,token,id,fallback});
   }
   const op=async(index,action,raw)=>{
     await clockAck;
     const {cookie,token}=entries[index];
     if(action==="input")raw={...raw,seq:10000+2*raw.seq};
     const response=await fetch(origin+"/game/guest/api/"+action,{method:raw?"POST":"GET",
       headers:{Cookie:cookie,Authorization:"Bearer "+token,...(raw?{Origin:origin,"Content-Type":"application/json"}:{})},
       ...(raw?{body:JSON.stringify(raw)}:{})});
     const body=await response.json();
     assert.equal(response.status,200,action+": "+body.error);
     return body;
   };
   const first=await op(0,"state");
   const coverage=[];
   const trace=await runFullPilotRace({ids:entries.map(e=>e.id),lockAt:first.room.lockAt,setClock,
     read:i=>op(i,"state"),apply:op,expectedMinions:12,expectedAIRacers:16,
     milestone:async({tick,district})=>{
       if(district===1||district===10){
         for(const entry of entries){
           const {page,fallback}=entry;
           await page.waitForFunction(t=>window.qaGuestFinish?.room?.tick===t&&window.qaGuestFinish.room.phase==="race",tick);
           assert.equal(await page.locator(fallback?"#court":"#court3d").isVisible(),true);
           if(district===1&&fallback){
             // Reload the same guest at tick zero: this is not a new local start.
             await page.reload();
             await page.waitForFunction(()=>window.qaGuestFinish?.room?.phase==="race"&&window.qaGuestFinish.room.tick===0);
             assert.equal(await page.locator("#guest-countdown").isVisible(),false,
               "reconnecting to an already-started room must not show GO");
           }
         }
       }
       coverage.push(district);
     }});
   assert.deepEqual(coverage,[1,2,3,4,5,6,7,8,9,10]);
   for(const {page,fallback} of entries){
     await page.waitForFunction(()=>document.querySelector("main").dataset.guestPhase==="complete");
     assert.equal(await page.locator("#results li").count(),2);
     assert.equal(await page.getByRole("button",{name:"RACE AGAIN"}).isVisible(),true);
     assert.equal(await page.locator("#guest-result-actions").getByRole("link",{name:"EXIT"}).isVisible(),true);
     if(process.env.CK_TICKET_SCREEN_DIR)await page.screenshot({path:path.join(process.env.CK_TICKET_SCREEN_DIR,"after-"+(fallback?"390-fallback":"1440")+"-results.png")});
   }
   const page=entries[0].page;
   const queuedResponse=page.waitForResponse(r=>r.url().endsWith("/game/guest/api/queue"));
   await page.getByRole("button",{name:"RACE AGAIN"}).click();
   const reused=await queuedResponse;
   assert.equal(reused.status(),200);
   const renewed=await reused.json();
   assert.ok(renewed.self.queued||renewed.room?.id!==first.room.id);
   await entries[1].page.locator("#guest-result-actions").getByRole("link",{name:"EXIT"}).click();
   await entries[1].page.waitForURL(origin+"/game/index.html");
   assert.deepEqual(errors,[]);
   console.log("signed-out 3D + forced 2D: actual guest routes, ten districts, two verified full finishes, earned laser/turtle/rocket, Race Again accepted, Exit works",JSON.stringify({finishTicks:trace.finishTicks,coverage}));
 }finally{
   await browser?.close();
   if(child.exitCode===null){child.kill();await once(child,"exit");}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
