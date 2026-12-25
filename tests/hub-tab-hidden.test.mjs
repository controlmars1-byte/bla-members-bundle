// Hub tab is hidden from member and public nav until the Hub view is fixed.
// The /hub route and forums view stay in place.
// Run: node --test tests/hub-tab-hidden.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const bundle = readFileSync(join(ROOT, "site/assets/index-e710ec1d32.js"), "utf8");
const navJs = readFileSync(join(ROOT, "site/gemini/ck-nav.js"), "utf8");
const shell = readFileSync(join(ROOT, "site/public-shell.js"), "utf8");
const html = readFileSync(join(ROOT, "site/index.html"), "utf8");

test("Hub tab is hidden behind a restore flag while the Hub view stays wired", () => {
  assert.match(bundle, /const BLA_HUB_TAB_VISIBLE=!1/);
  assert.match(bundle, /\(BLA_HUB_TAB_VISIBLE\|\|c!=="forums"\)/);
  assert.match(bundle, /BLA_HUB_TAB_VISIBLE&&c==="forums"/);
  assert.match(bundle, /case"forums":return a\.jsx\(blaForums,\{\}\)/);
  assert.match(bundle, /if\(B==="forums"\)return\{id:B,title:"Hub",hidden:!1,synthetic:!0\}/);
  assert.match(bundle, /forums:"Hub"/);
  assert.match(navJs, /const CK_HUB_TAB_VISIBLE = false/);
  assert.match(navJs, /item\.href !== "\/hub"/);
  assert.match(shell, /const CK_HUB_TAB_VISIBLE = false/);
  assert.match(shell, /"\/hub": "#\/\?member=forums"/);
  assert.match(html, /hub-tab-hidden-1/);
  for (const page of [
    "site/landing.html",
    "site/challenge-center.html",
    "site/leaderboard.html",
    "site/bot.html",
    "site/profile.html",
    "site/settings.html",
    "site/info.html",
  ]) {
    const src = readFileSync(join(ROOT, page), "utf8");
    assert.match(src, /href="\/hub"[^>]*hidden[^>]*data-ck-hub-tab/, page);
  }
});

const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-hub-tab-hidden-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_TEST_PAID_EMAILS: "*@example.com",
};
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

async function startServer() {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: work,
    env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (d) => { output += String(d); });
  child.stderr.on("data", (d) => { output += String(d); });
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("server did not start: " + output)), 20000);
    child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } });
    child.once("exit", (c) => rej(new Error("server exited " + c + ": " + output)));
  });
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, stop };
}

test("direct /hub still serves the Hub page after the tab is hidden", async () => {
  const s = await startServer();
  try {
    const hub = await fetch(s.origin + "/hub", { redirect: "manual" });
    assert.equal(hub.status, 200);
    const hubHtml = await hub.text();
    assert.match(hubHtml, /\/assets\/index-e710ec1d32\.js/);
    assert.match(hubHtml, /public-shell\.js/);
    const landing = await (await fetch(s.origin + "/signup")).text();
    assert.match(landing, /href="\/hub"[^>]*hidden/);
    assert.match(landing, /href="\/challenge-center"/);
    assert.match(landing, /href="\/leaderboard"/);
    assert.match(landing, /href="\/bot"/);
  } finally {
    await s.stop();
  }
});
