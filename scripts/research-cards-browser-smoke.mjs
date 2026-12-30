// Synthetic research cards on an isolated server, using the actual member UI.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { chromium } from "playwright";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const work = mkdtempSync(join(tmpdir(), "ck-research-browser-"));
const password = "research-browser-only";
const hash = () => { const salt = randomBytes(16); return `pbkdf2-sha256$100000$${salt.toString("base64url")}$${pbkdf2Sync(password, salt, 100000, 32, "sha256").toString("base64url")}`; };
const source = readFileSync(join(ROOT, "server.mjs"), "utf8"), anchor = '    roles: ["member"],\n    iat: nowSec,';
assert.equal(source.split(anchor).length, 2);
writeFileSync(join(work, "server.mjs"), source.replace(anchor, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const port = await new Promise(resolvePort => { const server = createServer(); server.listen(0, "127.0.0.1", () => { const port = server.address().port; server.close(() => resolvePort(port)); }); });
const origin = `http://127.0.0.1:${port}`, tipAEDT = new Date(Date.now() + 3600000).toISOString();
const card = (id, player, values = {}) => ({ id, player, game: "EXA @ EXH", market: "Points", line: "Over 19.5", tip: "EXAMPLE upcoming game", tipAEDT, odds: null, verificationNote: "EXAMPLE stats awaiting verification", ...values });
const shotInputs={sourceId:"fixture-basketball",metric:"court_zone_fg_v1",player:"EXAMPLE Rates",game:"EXA @ EXH",lastFive:{games:5,zones:{rim:{made:10,attempted:10}}},headToHead:{games:2,zones:{rim:{made:10,attempted:10},paint:{made:2,attempted:10},midRange:{made:5,attempted:10},aboveArc:{made:8,attempted:10}}}};
const batch = { batchId: "example-browser", rows: [
  card("example-rates", "EXAMPLE Rates", { l5: 100, l10: 80, l20: 75, exactSplits: { l5: { hit: 5, of: 5 }, l10: { hit: 8, of: 10 } }, seasonPct: 68.5, matchupGrade: "B+", shotChartInputs:shotInputs }),
  card("example-h2h", "EXAMPLE H2H", { l5: 80, l10: 70, l20: 60, h2h: 100, h2hSample: 1, exactSplits: { h2h: { hit: 1, of: 1 } }, matchupGrade: "A-" }),
  card("example-pending", "EXAMPLE Pending", { l5: 80, h2h: 100, h2hSample: 2, exactSplits: { l5: { hit: 6, of: 5 }, l10: { hit: 8, of: 11 } }, seasonPct: 101, matchupGrade: "Unknown" }),
  card("example-no-data", "EXAMPLE No data", {market:"Assists",shotChartInputs:{...shotInputs,player:"EXAMPLE No data"}}),
  card("example-low-grade", "EXAMPLE Low grade", {matchupGrade:"D+"}),
  card("example-expired", "EXAMPLE Expired", { tipAEDT: new Date(Date.now() - 3600000).toISOString() })
] };
const seed = { career: { startDate: "2026-01-01", startBankroll: 100, bets: [] }, kv: {} };
const child = spawn(process.execPath, ["server.mjs"], { cwd: work, env: {
  PATH: process.env.PATH || "", NODE_ENV: "test", PORT: String(port), SITE_ORIGIN: origin,
  SESSION_SECRET: randomBytes(48).toString("base64url"), DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  TEST_MEMBER_USER: "member@example.com", TEST_MEMBER_PASSWORD_HASH: hash(), TEST_MEMBER_USER_2: "boss@example.com", TEST_MEMBER_PASSWORD_HASH_2: hash(),
  BLA_AI_WATCHING_CARDS: JSON.stringify(batch), BLA_MEMBER_SHOT_SOURCE_ID:"fixture-basketball", BLA_DATA_DIR: work, BLA_BLT_NO_TIMER: "1"
}, stdio: ["ignore", "pipe", "pipe"] });
let output = "";
const ready = new Promise((resolveReady, reject) => { const timer = setTimeout(() => reject(new Error("server did not start: " + output)), 15000); const read = data => { output += String(data); if (output.includes("members server up")) { clearTimeout(timer); resolveReady(); } }; child.stdout.on("data", read); child.stderr.on("data", read); child.once("exit", code => { clearTimeout(timer); reject(new Error("server exited " + code + ": " + output)); }); });
const artifactDir = process.env.ARTIFACT_DIR ? resolve(process.env.ARTIFACT_DIR) : null;
if (artifactDir) mkdirSync(artifactDir, { recursive: true });
let browser;
try {
  await ready;
  browser = await chromium.launch({ headless: true, executablePath: process.env.PILOT_CHROMIUM_PATH || undefined });
  for (const profile of [
    { name: "desktop", viewport: { width: 1440, height: 1000 }, isMobile: false, hasTouch: false },
    { name: "phone", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
  ]) {
    for (const admin of [false, true]) {
      const context = await browser.newContext({ viewport: profile.viewport, isMobile: profile.isMobile, hasTouch: profile.hasTouch, reducedMotion: "reduce" });
      const errors = [], page = await context.newPage();
      page.setDefaultTimeout(12000); page.on("pageerror", error => errors.push(error.message));
      await context.route(url => url.origin !== origin, route => {
        const url = new URL(route.request().url());
        if (url.hostname === "www.googletagmanager.com") return route.fulfill({ contentType: "text/javascript", body: "", headers: { "access-control-allow-origin": "*" } });
        return route.fulfill({ json: url.hostname === "open.er-api.com" ? { result: "success", rates: { USD: 1, AUD: 1.5 } } : { events: [], boxscore: { players: [], teams: [] } }, headers: { "access-control-allow-origin": "*" } });
      });
      await context.route(origin + "/api/nba*", route => route.fulfill({ json: { scoreboard: { games: [] }, game: null } }));
      try {
        const response = await context.request.post(origin + "/api/auth/test-login", { headers: { origin }, data: { username: admin ? "boss@example.com" : "member@example.com", password } });
        assert.equal(response.status(), 200);
        await page.goto(origin + "/dashboard", { waitUntil: "domcontentloaded" });
        if (profile.isMobile) {
          await page.locator(".mb-tabbar").getByRole("button", { name: "Settings", exact: true }).click();
        } else {
          await page.locator('#ck-public-nav nav:not(.ck-nav-drawer) a[data-ck-member-settings-tab]:visible, .mb-side button:visible').filter({ hasText: /^Settings$/i }).first().click();
        }
        await page.getByTestId("settings-bot-ai-tabs").getByRole("tab", { name: "AI Watching", exact: true }).click();
        const area = page.locator('[data-box="live-alerts"]');
        const demo = area.getByTestId("rt-shot-chart-demo");
        assert.equal(await demo.locator("summary").innerText(), "Sample shot chart · Demo only");
        assert.equal(await demo.evaluate(el => el.open), false);
        await demo.locator("summary").click();
        assert.doesNotMatch(await demo.innerText(), /Demo values are rounded|field-goal percentages or a forecast/);
        const demoKey = demo.getByTestId("rt-shot-chart-demo-key");
        for (const pattern of [/Higher scores mean a stronger matchup in that zone/, /Green · Strong edge: 60\+ and up/, /40–59\+/, /under 40\+/]) {
          assert.match(await demoKey.innerText(), pattern);
        }
        assert.match(await demo.innerText(), /80\+/);
        assert.doesNotMatch(await demo.innerText(), /\d%/);
        assert.match(await demo.getByTestId("rt-shot-chart-last5").innerText(), /\+$/);
        assert.equal(await area.getByTestId("rt-card").getByTestId("rt-shot-chart-demo").count(), 0);
        await demo.locator("summary").click();
        const group = area.getByTestId("aw-game").filter({ hasText: "EXA @ EXH" });
        await group.locator(":scope > summary").click();
        const cards = group.getByTestId("rt-card");
        await cards.first().waitFor();
        assert.equal(await cards.count(), 5);
        assert.equal(await area.getByText("EXAMPLE Expired", { exact: true }).count(), 0);
        assert.equal(await area.getByTestId("live-alerts-empty").count(), 0, "no contradictory empty alert beside available cards");
        const rates = cards.filter({ has: page.getByRole("heading", { name: "EXAMPLE Rates", exact: true }) });
        assert.match(await rates.getAttribute("class"), /^rt-card is-watching$/);
        for (const selector of [".rt-h", ".rt-sub", ".rt-prop", ".rt-chips"]) assert.ok(await rates.locator(selector).count() > 0, "same original card structure: " + selector);
        const chart=rates.getByTestId("rt-shot-chart");
        assert.equal(await chart.count(),1);
        assert.equal(await chart.locator("summary").innerText(),"Shot chart · Head-to-Head");
        assert.equal(await cards.getByTestId("rt-shot-chart").count(),1);
        await chart.locator("summary").click();
        assert.equal(await chart.getByTestId("rt-shot-chart-last5").innerText(),"Last 5 at the rim: 90+");
        assert.match(await chart.innerText(),/80\+/);
        assert.match(await chart.innerText(),/90\+/);
        assert.doesNotMatch(await chart.innerText(),/%|100\+|Paint|Mid-range|20\+|50\+/i);
        assert.doesNotMatch(await chart.innerText(),/How to read it|Demo only/);
        const chips = await rates.locator(".rt-chip").allTextContents();
        assert.deepEqual(chips, ["L55/5", "L108/10", "2026–2768.5%", "MatchupB"]);
        assert.doesNotMatch(await rates.innerText(), /\bL20\b|20\/20/);
        assert.equal(await rates.getByText("Pending verification", { exact: true }).count(), 0);
        assert.equal(await rates.locator(".rt-reason").count(), 0, "imported verification prose stays off member cards");
        assert.doesNotMatch(await rates.innerText(), /EXAMPLE stats awaiting verification/);
        const h2h = cards.filter({ has: page.getByRole("heading", { name: "EXAMPLE H2H", exact: true }) });
        assert.ok((await h2h.locator(".rt-chip").allTextContents()).includes("H2H100%"));
        assert.equal(await rates.getByTestId("rt-matchup-grade").getAttribute("class"), "rt-chip rt-matchup-b");
        assert.equal(await h2h.getByTestId("rt-matchup-grade").innerText().then(t => t.replace(/\s+/g, "")), "MatchupA");
        assert.equal(await h2h.getByTestId("rt-matchup-grade").getAttribute("class"), "rt-chip rt-matchup-a");
        const lower = cards.filter({ has: page.getByRole("heading", { name: "EXAMPLE Low grade", exact: true }) }).getByTestId("rt-matchup-grade");
        assert.equal((await lower.innerText()).replace(/\s+/g,""), "MatchupC");
        assert.equal(await lower.getAttribute("data-tone"), "red");
        const pending = cards.filter({ has: page.getByRole("heading", { name: "EXAMPLE Pending", exact: true }) });
        assert.deepEqual(await pending.locator(".rt-chip").allTextContents(), ["L580%", "H2H100%"], "legacy percentage fallback does not invent 4/5 or a H2H denominator");
        const noStats = cards.filter({ has: page.getByRole("heading", { name: "EXAMPLE No data", exact: true }) });
        assert.equal(await noStats.locator(".rt-chip").count(), 0, "no empty stat boxes or invented data");
        assert.equal(await rates.getByTestId("rt-stat-season").getAttribute("data-tone"), "orange");
        assert.equal(await rates.getByTestId("rt-stat-h2h").count(), 0);
        assert.equal(await h2h.getByTestId("rt-stat-l10").getAttribute("data-tone"), "green", "7/10 or 70% is green for L10");
        assert.equal(await pending.getByText("Pending verification", { exact: true }).count(), 0);
        assert.equal(await pending.locator("[data-testid=rt-verdict]").count(), 0, "imported research does not acquire a replacement approval badge");
        assert.equal(await rates.getByRole("button", { name: "Add odds", exact: true }).count(), admin ? 1 : 0);
        if (admin) {
          await rates.getByRole("button", { name: "Add odds", exact: true }).click();
          await rates.getByLabel("Decimal odds", { exact: true }).fill("1.91");
          await rates.getByLabel("Bookmaker", { exact: true }).fill("EXAMPLE Book");
          await rates.getByRole("button", { name: "Save odds", exact: true }).click();
          await rates.getByRole("button", { name: "Edit odds", exact: true }).waitFor();
          assert.ok((await rates.locator(".rt-chip").allTextContents()).includes("EXAMPLE Book1.91"));
          const saved = await context.request.get(origin + "/api/research");
          assert.equal((await saved.json()).research.testerCards.find(c => c.id === "example-rates").odds, 1.91);
          await rates.getByRole("button", { name: "Edit odds", exact: true }).click();
          await rates.getByLabel("Decimal odds", { exact: true }).fill("");
          await rates.getByRole("button", { name: "Save odds", exact: true }).click();
          await rates.getByRole("button", { name: "Add odds", exact: true }).waitFor();
          assert.deepEqual(await rates.locator(".rt-chip").allTextContents(), ["L55/5", "L108/10", "2026–2768.5%", "MatchupB"]);
        }
        const size = await page.evaluate(() => ({ width: innerWidth, body: document.body.scrollWidth, root: document.documentElement.scrollWidth }));
        assert.ok(size.body <= size.width + 1 && size.root <= size.width + 1, "no horizontal overflow: " + JSON.stringify(size));
        assert.equal(await page.locator(".ck-shell,.ck-new-nav").count(), 0, "original shared member shell");
        assert.deepEqual(errors, [], "no uncaught browser errors");
        if (artifactDir) await page.screenshot({ path: join(artifactDir, `research-${profile.name}-${admin ? "admin" : "member"}.png`), fullPage: true });
        console.log(`Research cards PASS: ${profile.name}, ${admin ? "admin" : "member"}, original card layout, percentage chips, optional H2H, blank odds, ${admin ? "save/clear price verified" : "no edit control"}.`);
      } finally { await context.close(); }
    }
  }
} finally {
  if (browser) await browser.close();
  child.kill("SIGTERM");
}
