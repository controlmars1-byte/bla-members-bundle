// Opt-in actual Render entry point smoke, using only isolated loopback and
// generated credentials that are valid solely in this child process.
import assert from "node:assert/strict";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import net from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { chromium } from "playwright";

const reservation = net.createServer();
await new Promise(resolve => reservation.listen(0, "127.0.0.1", resolve));
const port = reservation.address().port;
await new Promise(resolve => reservation.close(resolve));
const origin = "http://127.0.0.1:" + port;
const secret = randomBytes(32).toString("base64url");
const disk = await mkdtemp(join(tmpdir(), "ck-local-race-members-"));
const pass = randomBytes(24).toString("base64url");
const salt = randomBytes(16);
const hash = ["pbkdf2-sha256", 100000, salt.toString("base64url"),
  pbkdf2Sync(pass, salt, 100000, 32, "sha256").toString("base64url")].join("$");
const count = process.env.RACE_SESSIONS === "3" ? 3 : 4;
const racerEmails = Array.from({length:count}, (_,i)=>"member-race-"+i+"@example.com");
const deniedAccounts = [{ email:"community-reader@example.com", role:"community" }, { email:"demo-racer@example.com", role:"member" }];
const root = fileURLToPath(new URL("../../../", import.meta.url));
const child = spawn(process.execPath, ["server.mjs"], { cwd: root, stdio: ["ignore","pipe","pipe"],
  env: { PATH: process.env.PATH, SITE_ORIGIN: origin, PORT: String(port), SESSION_SECRET: secret,
    DATA_SEED: gzipSync(JSON.stringify({kv:{},career:{bets:[]}})).toString("base64"),
    NODE_ENV:"test", BLA_DATA_DIR:disk,
    WHOP_TEST_PAID_EMAILS:racerEmails.join(","),
    TEST_COMMUNITY_USER:deniedAccounts[0].email, TEST_COMMUNITY_PASSWORD_HASH:hash,
    TEST_MEMBER_USER:deniedAccounts[1].email, TEST_MEMBER_PASSWORD_HASH:hash,
  } });
let output = "";
for (const stream of [child.stdout, child.stderr]) stream.on("data", part => { output += part; });
const vendor = process.env.PILOT_THREE_MODULE
  ? await readFile(process.env.PILOT_THREE_MODULE,"utf8") : null;
let browser;
const failures = [];
const pages = [];
try {
  for (let i = 0; i < 200 && !output.includes("members server up"); i++) await delay(125);
  assert.ok(output.includes("members server up"));
  const game = origin + "/game/index.html";
  assert.equal((await fetch(game,{redirect:"manual"})).status,302);
  for (const path of ["online","guest","online/api/join","guest/api/state","kingz-city/index.html",
      "perf.js","tournament/pilot.js","tournament/pilot-3d.js","tests/retired-http.mjs","%67uest"]) {
    assert.equal((await fetch(origin+"/game/"+path,{redirect:"manual"})).status,404,path);
  }
  for (const {email} of deniedAccounts) {
    const login = await fetch(origin+"/api/auth/test-login", {method:"POST", headers:{origin,"Content-Type":"application/json"},
      body:JSON.stringify({username:email,password:pass})});
    assert.equal(login.status,200);
    const cookie = login.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");
    // Signed in but not a paid member: sent to sign in or shown a notice, never the game itself.
    const page = await fetch(game,{headers:{cookie},redirect:"manual"});
    assert.ok([200,302].includes(page.status));
    assert.ok(!(await page.text()).includes('id="btn-race"'));
  }
  browser = await chromium.launch({executablePath:process.env.PILOT_CHROMIUM_PATH||undefined,
    headless:true,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-background-timer-throttling"]});
  const starts = [], fields = [];
  for (let i=0;i<count;i++) {
    const mobile=i%2===1;
    const context = await browser.newContext({viewport:mobile?{width:390,height:750}:{width:i?880:1180,height:710},isMobile:mobile,hasTouch:mobile});
    const signup=await context.request.post(origin+"/api/auth/signup",{headers:{origin},data:{
      email:racerEmails[i],displayName:"Street Racer "+i,password:pass}});
    assert.equal(signup.status(),201);
    const session=await context.request.get(origin+"/api/session");
    assert.equal(session.status(),200);
    assert.ok((await session.json()).roles.includes("member"));
    if (vendor) await context.route(/^https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.170\.0\/build\/three\.module(\.min)?\.js$/,
      r=>r.fulfill({status:200,contentType:"text/javascript",body:vendor}));
    const p=await context.newPage();
    p.setDefaultTimeout(60000);
    p.on("pageerror",error=>{ failures.push(error.message); console.error(error.message.slice(0,150)); });
    fields.push(0);
    p.on("websocket",ws=>ws.on("framereceived",({payload})=>{
      const m=JSON.parse(payload);
      if (m.t==="start") starts[i]=m;
      if (m.t==="field") fields[i]++;
      if (/@example\.com|bl_session|ck_account|"uid"/.test(payload)) failures.push("private data leaked");
    }));
    if (i===1) await p.addInitScript(()=>{
      const schedule=requestAnimationFrame.bind(window);
      window.requestAnimationFrame=fn=>setTimeout(()=>schedule(fn),60);
    });
    // A lobby that has been checked stops drawing until all four are ready. Otherwise each one makes the next slower to open.
    await p.addInitScript(()=>{
      const schedule = window.requestAnimationFrame, waiting = [];
      let hold = false;
      window.requestAnimationFrame = fn => hold ? waiting.push(fn) : schedule.call(window,fn);
      window.holdPicture = on => { hold = on; if (!on) for (const fn of waiting.splice(0)) schedule.call(window,fn); };
    });
    await p.addInitScript(()=>{
      const samples = window.raceFrames = {full:[],light:[]};
      requestAnimationFrame(function measure(at) {
        if (window.__LOLNBA?.state.phase==="running")
          samples[document.querySelector("#app").dataset.graphics].push(at);
        requestAnimationFrame(measure);
      });
    });
    const resp=await p.goto(game,{waitUntil:"domcontentloaded",timeout:60000});
    assert.equal(resp.status(),200);
    assert.match(resp.headers()["cache-control"],/no-store/);
    await p.waitForFunction(()=>!document.querySelector("#btn-race").disabled,undefined,{timeout:60000,polling:100}).catch(async e=>{
      throw new Error("Member entry failed "+JSON.stringify([failures,await p.locator("#queue").innerText(),e.message]));
    });
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    assert.equal(await p.locator("#btn-perf,a[href='./online'],a[href='./guest']").count(),0);
    await p.selectOption("#quality","light");
    assert.equal(await p.locator("#app").getAttribute("data-graphics"),"light");
    if (i===1) await p.selectOption("#quality","auto");
    await p.evaluate(()=>window.holdPicture(true));
    pages.push(p);
    console.log("Member lobby ready",i+1);
  }
  for (const p of pages) await p.evaluate(()=>window.holdPicture(false));
  const [a,b]=pages;
  console.log("Hoops toggle");
  await a.locator("#btn-hoops").click();
  await a.locator("#hoops .sa-ball").waitFor({state:"visible",timeout:10000});
  console.log("Hoops toggle");
  await a.locator("#btn-hoops").click();
  console.log("Chat toggle");
  await a.locator("#game-chat summary").click();
  await a.locator("#game-chat input").fill("Good game");
  await a.locator("#game-chat form button").click();
  await b.locator("#messages").getByText(/Good game/).waitFor({state:"attached"});
  console.log("Chat toggle");
  await a.locator("#game-chat summary").click();
  console.log("Poker opens for a member and asks for 100 tokens");
  await b.locator("#lobby-poker").click();
  await b.locator(".pk").getByText(/You need 100 tokens/).waitFor({timeout:15000});
  if (process.env.SHOT_DIR) await b.screenshot({path:join(process.env.SHOT_DIR,"rel-poker.png")});
  await b.keyboard.press("Escape");
  await b.locator(".pk").waitFor({state:"hidden"});
  if (process.env.SHOT_DIR) await b.screenshot({path:join(process.env.SHOT_DIR,"rel-lobby.png")});
  console.log("Join race");
  await Promise.all(pages.map(p=>p.locator("#btn-race").click()));
  await Promise.all(pages.map(p=>p.waitForFunction(()=>window.__LOLNBA?.state.phase==="running" &&
    window.__LOLNBA.state.z>0,undefined,{timeout:65000,polling:100})));
  assert.equal(starts.filter(Boolean).length,count);
  assert.equal(new Set(starts.map(m=>m.seat)).size,count);
  assert.equal(new Set(starts.map(m=>m.raceId)).size,1);
  assert.equal(starts[0].roster.length,count);
  // The lobby has to be out of the way while racing, on a wide screen as well as on a phone.
  for (const p of pages) assert.equal(await p.locator("#overlay").isVisible(),false);
  console.log("Jump");
  await b.waitForFunction(()=>document.querySelector("#app>#game-chat summary")?.textContent==="Race chat",
    undefined,{polling:100});
  await a.keyboard.press("Space");
  await b.touchscreen.tap(195,380);
  await b.waitForFunction(()=>document.querySelector("#app").dataset.graphics==="light",undefined,{timeout:45000,polling:100});
  await b.waitForFunction(()=>window.raceFrames.light.length>=4,undefined,{timeout:45000,polling:100});
  const measuredFPS=await b.evaluate(()=>Object.fromEntries(Object.entries(window.raceFrames).map(([k,a])=>
    [k,a.length<2 ? null : Math.round(10000*(a.length-1)/(a.at(-1)-a[0]))/10])));
  assert.ok(measuredFPS.light>0);
  assert.ok(fields.every(x=>x>2));
  assert.deepEqual(failures,[]);
  if (process.env.SHOT_DIR) await b.screenshot({path:join(process.env.SHOT_DIR,"rel-race.png")});
  console.log("Member field",JSON.stringify({count,fields,measuredFPS,viewport:await b.viewportSize(),
    rttMs:await Promise.all(pages.map(p=>p.getAttribute("#queue","data-rtt"))),
    auto:await b.getAttribute("#app","data-graphics")}));
} finally {
  await browser?.close();
  if (child.exitCode === null) {child.kill();await once(child,"exit");}
  await rm(disk,{recursive:true,force:true});
}
