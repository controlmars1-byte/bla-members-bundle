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
const racerEmails = ["desktop-racer@example.com", "mobile-racer@example.com"];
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
const api = (path, {cookie, token, data} = {}) => fetch(origin + "/game/online/api/" + path, {
  method: data ? "POST" : "GET",
  headers: {...(cookie ? {Cookie:cookie} : {}), ...(token ? {Authorization:"Bearer "+token} : {}),
    ...(data ? {Origin:origin,"Content-Type":"application/json"} : {})},
  ...(data ? {body:JSON.stringify(data)} : {}),
});
const vendor = process.env.PILOT_THREE_MODULE
  ? await readFile(process.env.PILOT_THREE_MODULE,"utf8") : null;
let browser;
const failures = [];
const pages = [];
try {
  for (let i = 0; i < 80 && !output.includes("members server up"); i++) await delay(125);
  assert.match(output,/members server up/);
  assert.equal((await api("join",{data:{alias:"Guest"}})).status,401);
  for (const {email,role} of deniedAccounts) {
    const login = await fetch(origin+"/api/auth/test-login", {method:"POST", headers:{origin,"Content-Type":"application/json"},
      body:JSON.stringify({username:email,password:pass})});
    assert.equal(login.status,200);
    const cookie = login.headers.getSetCookie().map(c=>c.split(";")[0]).join("; ");
    const session = await fetch(origin+"/api/session",{headers:{cookie}});
    assert.equal(session.status,200);assert.deepEqual((await session.json()).roles,[role]);
    assert.equal((await api("join",{cookie,data:{alias:"Cannot join"}})).status,401,role+" fixture cannot occupy a race seat");
  }
  assert.equal((await api("join",{cookie:"bl_session=invalid",data:{alias:"Guest"}})).status,401);
  for (const p of ["pilot-3d.html","pilot.js","serve-pilot.mjs","rooms.js","%70ilot.js"])
    assert.equal((await fetch(origin+"/game/tournament/"+p)).status,404,p);
  assert.equal((await fetch(origin+"/game/tests/lolnba-production.browser.mjs")).status,404);
  assert.equal((await fetch(origin+"/game/tournament/pilot-3d.js")).status,200);
  assert.equal((await fetch(origin+"/api/session")).status,401,"website session endpoint unchanged");
  browser = await chromium.launch({executablePath:process.env.PILOT_CHROMIUM_PATH||undefined,
    headless:true,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  for (const mobile of [false,true]) {
    const context = await browser.newContext({viewport:mobile?{width:390,height:750}:{width:1100,height:830},isMobile:mobile,hasTouch:mobile});
    // Use the real member sign-up/session path against isolated disk and two
    // exact test-only entitlements. No production Whop credentials or members.
    const member = await context.request.post(origin+"/api/auth/signup",{headers:{origin},data:{
      email:racerEmails[mobile?1:0], displayName:mobile?"QA Mobile":"QA Desktop",password:pass}});
    assert.equal(member.status(),201);
    const session = await context.request.get(origin+"/api/session");
    assert.equal(session.status(),200);assert.ok((await session.json()).roles.includes("member"));
    if(vendor) await context.route("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js",
      r=>r.fulfill({status:200,contentType:"text/javascript",body:vendor}));
    const p = await context.newPage();
    p.on("pageerror",error=>failures.push(error.message));
    await p.addInitScript(() => {
      document.addEventListener("lolnba-pilot-state",event=>{window.raceQA=event.detail;});
      const raf = requestAnimationFrame.bind(window);
      window.requestAnimationFrame = fn => setTimeout(()=>raf(fn),100);
    });
    await p.goto(origin+"/game/index.html");
    await p.waitForFunction(()=>document.querySelector("#ghost-practice")?.disabled===true);
    assert.equal(await p.locator("#local-race-mode").inputValue(),"bots");
    assert.equal(await p.locator("#local-bot-count").inputValue(),"5");
    assert.match(await p.locator("#btn-start").innerText(),/START BOT RACE/);
    if (!mobile) {
      await p.getByRole("link",{name:"KINGZ CITY MENU"}).click();
      await p.getByRole("link",{name:/Ghost Practice/}).click();
      await p.waitForURL(/index.html#game-settings/);
      const ghost = p.locator('#ghost-practice');
      assert.equal(await ghost.count(),1);
      assert.equal(await p.locator("#local-race-mode").inputValue(),"solo");
      assert.equal(await ghost.isEnabled(),true);
      await ghost.check();
      assert.equal(await ghost.isChecked(),true);
      assert.match(await p.locator("#ghost-practice-hint").innerText(), /Finish a run to save|Local ghost ready/);
      await p.goto(origin+"/game/shot-clock.html");
      await p.getByRole("button",{name:"Start drill"}).click();
      assert.equal(await p.getByRole("button",{name:"Launch"}).isEnabled(),true);
      await p.getByRole("link",{name:/Back to Streetball City/}).click();
    }
    await p.getByRole("link",{name:"ONLINE RACE"}).click();
    await p.waitForURL(origin+"/game/online");
    await p.waitForFunction(()=>document.querySelector("#three-status")?.textContent.includes("authoritative"));
    await p.locator('#population-settings').waitFor();
    assert.equal(await p.locator('#population-field').inputValue(), '30');
    if (!mobile) {
      await p.locator('#population-field').fill('100');
      assert.equal(await p.locator('#population-minions').inputValue(), '40');
      assert.equal(await p.locator('#population-members').inputValue(), '60');
    }
    await p.locator("#alias").fill(mobile?"Mobile racer":"Desktop racer");
    await p.getByRole("button",{name:"Join online race"}).click();
    await p.waitForFunction(()=>window.raceQA?.room?.lockAt);
    await p.locator('#population-summary').waitFor();
    assert.equal(await p.locator('#population-total-count').innerText(), '100');
    assert.equal(await p.locator('#population-minion-count').innerText(), '40');
    assert.match(await p.locator('#population-ratio').innerText(), /40 of 100 racers are Minions \(40%\)/);
    assert.match(await p.locator('#population-host').innerText(), mobile ? /Desktop racer.*Lobby host/ : /You are the lobby host/);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true, 'population controls fit the viewport');
    assert.doesNotMatch(await p.locator("#roster").innerText(),/PrivateTester|private@example/);
    pages.push({p,request:context.request,token:await p.evaluate(()=>sessionStorage.getItem("lolnba-member-race-token"))});
  }
  const [desktop,mobile] = pages;
  assert.equal((await mobile.request.get(origin+"/game/online/api/state",{headers:{Authorization:"Bearer "+desktop.token}})).status(),401);
  assert.equal((await api("state",{token:desktop.token})).status,401);
  for (const {p} of pages) {
    await p.waitForFunction(()=>window.raceQA?.room?.phase==="race"&&window.raceQA?.room?.tick>=5,undefined,{timeout:22_000});
    assert.equal(await p.locator("#court3d").isVisible(),true);
    assert.equal(await p.locator("#court").isVisible(),false);
    const result=await p.evaluate(()=>({id:window.raceQA.room.id,
      ai:window.raceQA.room.racers.filter(k=>k.aiRacer).map(k=>k.alias),
      bots:window.raceQA.room.racers.filter(k=>k.minion).length,real:window.raceQA.room.roster.length}));
    assert.equal(result.real,2); assert.equal(result.ai.length,58);
    assert.equal(result.bots,40);
    assert.equal(await p.locator('#population-member-count').innerText(), '2 / 60 places');
    assert.equal(await p.locator('#population-ai-count').innerText(), '58');
    assert.match(result.ai[0],/^AI Racer /);
    if (p === desktop.p) await p.keyboard.press("Space");
    else await p.locator('[data-control="jump"]').tap();
    await p.waitForFunction(()=>window.raceQA?.self?.lastInputSeq>0);
  }
  assert.equal(await desktop.p.evaluate(()=>window.raceQA.room.id),await mobile.p.evaluate(()=>window.raceQA.room.id));
  assert.deepEqual(failures,[]);
  console.log("Render game route: solo/Ghost/Shot Clock navigation; membership guard and private files; host population preferences; desktop and touch 3D joined same live race; 2 members, 58 AI racers, 40 Minions in a 100-character field; both controls sent input.");
} finally {
  await browser?.close();
  if (child.exitCode === null) {child.kill();await once(child,"exit");}
  await rm(disk,{recursive:true,force:true});
}
