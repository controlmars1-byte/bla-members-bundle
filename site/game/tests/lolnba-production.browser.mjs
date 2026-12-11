// Opt-in actual Render entry point smoke, using only isolated loopback and
// generated credentials that are valid solely in this child process.
import assert from "node:assert/strict";
import { createHmac, randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFile } from "node:fs/promises";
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
const root = fileURLToPath(new URL("../../../", import.meta.url));
const child = spawn(process.execPath, ["server.mjs"], { cwd: root, stdio: ["ignore","pipe","pipe"],
  env: { PATH: process.env.PATH, SITE_ORIGIN: origin, PORT: String(port), SESSION_SECRET: secret,
    DATA_SEED: gzipSync(JSON.stringify({kv:{},career:{bets:[]}})).toString("base64"),
    BLA_DATA_DIR: fileURLToPath(new URL("./missing-data-dir", import.meta.url)),
  } });
let output = "";
for (const stream of [child.stdout, child.stderr]) stream.on("data", part => { output += part; });
const sign = (sub, roles = ["member"]) => {
  const payload = Buffer.from(JSON.stringify({sub, roles, username:"PrivateTester",
    email:"private@example.invalid", exp:Math.floor(Date.now()/1000)+120})).toString("base64url");
  return payload + "." + createHmac("sha256", secret).update(payload).digest("base64url");
};
const api = (path, {cookie, token, data} = {}) => fetch(origin + "/game/online/api/" + path, {
  method: data ? "POST" : "GET",
  headers: {...(cookie ? {Cookie:"bl_session="+cookie} : {}), ...(token ? {Authorization:"Bearer "+token} : {}),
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
  assert.equal((await api("join",{cookie:sign("user_QACommunity",["community"]),data:{alias:"Guest"}})).status,401);
  assert.equal((await api("join",{cookie:sign("user_BLATESTER1"),data:{alias:"Tester"}})).status,401);
  assert.equal((await api("join",{cookie:"invalid",data:{alias:"Guest"}})).status,401);
  for (const p of ["pilot-3d.html","pilot.js","serve-pilot.mjs","rooms.js","%70ilot.js"])
    assert.equal((await fetch(origin+"/game/tournament/"+p)).status,404,p);
  assert.equal((await fetch(origin+"/game/tests/lolnba-production.browser.mjs")).status,404);
  assert.equal((await fetch(origin+"/game/tournament/pilot-3d.js")).status,200);
  assert.equal((await fetch(origin+"/api/session")).status,401,"website session endpoint unchanged");
  browser = await chromium.launch({executablePath:process.env.PILOT_CHROMIUM_PATH||undefined,
    headless:true,args:["--use-angle=swiftshader","--enable-unsafe-swiftshader"]});
  for (const mobile of [false,true]) {
    const cookie = sign(mobile?"user_QAMobile02":"user_QADesktop01");
    const context = await browser.newContext({viewport:mobile?{width:390,height:750}:{width:1100,height:830},isMobile:mobile,hasTouch:mobile});
    await context.addCookies([{name:"bl_session",value:cookie,url:origin,httpOnly:true}]);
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
    pages.push({p,cookie,token:await p.evaluate(()=>sessionStorage.getItem("lolnba-member-race-token"))});
  }
  const [desktop,mobile] = pages;
  assert.equal((await api("state",{cookie:mobile.cookie,token:desktop.token})).status,401);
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
}
