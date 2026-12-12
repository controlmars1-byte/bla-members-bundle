// Optional real WebGL smoke for BL-16A / GD-04 personal-best splits, outside npm test.
// PLAYWRIGHT_MODULE=/path/to/playwright THREE_VENDOR=/path/to/three-vendor node site/game/tests/split-board.browser.cjs
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const fs = require("node:fs/promises"), path = require("node:path"), http = require("node:http"), assert = require("node:assert/strict");
const game = path.resolve(__dirname, "..");

async function run() {
  const entry = await fs.readFile(path.join(game, "main.js"), "utf8");
  assert.ok(entry.includes("const events = stepPlayer(p, inp, raceTime);"));
  const qa = entry.replace("const events = stepPlayer(p, inp, raceTime);", "const events = stepPlayer(p, qaInputs(), raceTime);")
    .replace("  renderer.render(scene, camera);",
      "  if (++qaFrames <= 3 || (phase === 'finished' && !qaFinishDrawn)) { renderer.render(scene, camera); if (phase === 'finished') qaFinishDrawn = true; }") + `
import { COURSE } from "./shared/course.js";
import { SPLIT_STORAGE } from "./shared/personal-best-splits.js";
const qaSprings=COURSE.filter(o=>o.type==="spring-pads");
const qaSneakers=COURSE.filter(o=>o.type==="sneaker-cannon");
let qaFrames=0, qaFinishDrawn=false;
function qaInputs() {
  const lane=-11.65, spring=qaSprings.find(o=>p.z>=o.z-18&&p.z<o.z+o.gapZ);
  return {x:Math.abs(p.x-lane)<.13?0:Math.sign(lane-p.x),forward:0,
    jump:!!spring&&p.grounded&&p.z>=spring.z-3,
    dive:qaSneakers.some(o=>p.z>=o.z-4&&p.z<o.z+o.length+1)&&p.grounded&&!spring&&p.diveCd<.01&&Math.round(raceTime/SIM.dt)%12===0};
}
window.readSplitSmoke=()=>({phase, z:p.z, finish:p.finishTime, splits:localStorage.getItem(SPLIT_STORAGE),
  standardBest:localStorage.getItem(COURSE_RECORD_KEY), SPLIT_STORAGE});
`;
  const server = http.createServer(async (req, res) => {
    try {
      const rel = new URL(req.url, "http://localhost").pathname.slice(1) || "index.html";
      const file = path.resolve(game, rel);
      if (!file.startsWith(game + path.sep)) throw new Error();
      const body = rel === "main.js" ? qa : await fs.readFile(file);
      res.writeHead(200, { "Content-Type": { ".html":"text/html", ".css":"text/css", ".js":"text/javascript", ".glb":"model/gltf-binary" }[path.extname(file)] || "application/octet-stream" });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise(ok => server.listen(0, "127.0.0.1", ok));
  const browser = await chromium.launch({ headless: true, args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--disable-dev-shm-usage"] });
  try {
    const context = await browser.newContext({ viewport: { width: 1130, height: 750 } });
    if (process.env.THREE_VENDOR) await context.route("https://cdn.jsdelivr.net/npm/three@0.170.0/**", async route => {
      const sub = route.request().url().split("@0.170.0/")[1];
      await route.fulfill({ contentType: "text/javascript", body: await fs.readFile(path.join(process.env.THREE_VENDOR, sub === "build/three.module.js" ? "three.module.js" : sub)) });
    });
    await context.addInitScript(() => {
      let next = [], t;
      window.requestAnimationFrame = fn => next.push(fn);
      window.tickSplitSmoke = n => { t ??= performance.now(); for (let i = 0; i < n; i++) { const cb = next; next = []; t += 1000 / 60; for (const fn of cb) fn(t); } };
    });
    const page = await context.newPage(), errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.goto("http://127.0.0.1:" + server.address().port);
    await page.waitForFunction(() => typeof window.readSplitSmoke === "function");
    const finishRace = () => page.evaluate(() => { for (let i = 0; i < 200 && window.readSplitSmoke().phase !== "finished"; i++) window.tickSplitSmoke(60); return window.readSplitSmoke(); });
    const rows = () => page.locator("#results .split-row").evaluateAll(els => els.map(e => e.textContent));
    const hasMode = await page.locator("#local-race-mode").count();
    const out = {};

    // 1. First Solo time trial saves a reference.
    if (hasMode) await page.selectOption("#local-race-mode", "solo");
    await page.locator("#btn-start").click();
    const first = await finishRace();
    assert.equal(first.phase, "finished");
    assert.equal(Number(first.standardBest), first.finish, "Solo best-time record behaves as before");
    assert.match(await page.locator("#results .split-board-head").textContent(), /saved as your reference/);
    assert.equal((await rows()).length, 4);
    const ref = JSON.parse(first.splits);
    assert.equal(ref.times.length, 4); assert.equal(ref.pb, true);
    assert.ok(Math.abs(ref.times[3] - first.finish) < 1e-9);
    out.first = { finish: first.finish, splits: ref.times.map(t => +t.toFixed(2)) };

    // 2. Make the stored reference 0.42 s slower everywhere: the next identical run is green -0.42s.
    await page.evaluate(k => { const v = JSON.parse(localStorage.getItem(k)); v.times = v.times.map(t => t + 0.42); localStorage.setItem(k, JSON.stringify(v)); }, first.SPLIT_STORAGE);
    await page.locator("#btn-start").click();
    let chip = null;
    for (let i = 0; i < 400 && !chip; i++) {
      await page.evaluate(() => window.tickSplitSmoke(15));
      chip = await page.evaluate(() => { const c = document.querySelector("#split-chip"); return c && !c.hidden ? { text: c.textContent, tone: c.dataset.tone } : null; });
    }
    assert.deepEqual(chip, { text: "SPLIT 1 · -0.42s", tone: "ahead" });
    const second = await finishRace();
    const r2 = await rows();
    assert.equal(r2.length, 4);
    assert.ok(r2.every(t => t.endsWith("-0.42s")), r2.join(" | "));
    assert.equal(await page.locator("#results .split-delta[data-tone=ahead]").count(), 4);
    assert.equal(second.standardBest, first.standardBest, "not a new best, Solo record untouched");
    assert.equal(JSON.parse(second.splits).times[0], ref.times[0] + 0.42, "slower-than-reference run doesn't overwrite a reference that isn't beaten as PB");
    out.chip = chip; out.secondRows = r2;

    // 3. Bot Race and Ghost Practice never show or save splits.
    if (hasMode) {
      const before = second.splits;
      await page.selectOption("#local-race-mode", "bots");
      await page.locator("#btn-start").click();
      const bot = await finishRace();
      await page.evaluate(() => { for (let i = 0; i < 400; i++) window.tickSplitSmoke(5); });
      assert.equal(bot.splits, before); assert.equal(bot.standardBest, first.standardBest);
      assert.equal((await rows()).length, 0);
      assert.equal(await page.evaluate(() => document.querySelector("#split-chip").hidden), true);
      out.botRace = "no split rows, storage unchanged";
      await page.selectOption("#local-race-mode", "solo");
    }
    await page.getByRole("checkbox", { name: "Ghost practice" }).check();
    await page.locator("#btn-start").click();
    const ghost = await finishRace();
    assert.equal(ghost.splits, second.splits); assert.equal((await rows()).length, 0);
    out.ghostPractice = "no split rows, storage unchanged";
    assert.deepEqual(errors, []);
    console.log(JSON.stringify(out));
  } finally { await browser.close(); server.close(); }
}
run().catch(e => { console.error(e); process.exitCode = 1; });
