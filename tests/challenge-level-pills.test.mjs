// The 3D Ladder Challenge no longer shows the bottom numbered level pill bar.
// Run: node --test tests/challenge-level-pills.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-challenge-pills-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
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

test("challenge center source removes the bottom level pill strip and keeps climb controls", () => {
  const html = readFileSync(join(ROOT, "site/challenge-center.html"), "utf8");
  assert.doesNotMatch(html, /id="step-pills"/);
  assert.doesNotMatch(html, /class="step-pill/);
  assert.doesNotMatch(html, /Bottom Step Quick Bar/);
  assert.match(html, /#step-pills,\s*\.step-pill \{\s*display: none !important;/);
  assert.match(html, /if \(!stepPillsEl\) return;/);
  assert.match(html, /id="ladder-canvas"/);
  assert.match(html, /CLIMB TO LEVEL 6/);
  assert.match(html, /AUTO-PLAY 1 → 10/);
  assert.match(html, />\s*RESET\s*</);
  assert.doesNotMatch(html, /Move mouse to orbit 3D view/);
  assert.match(html, /id="hud-fps-tier"/);
  assert.match(html, /hudFpsTier/);
  assert.match(html, /Tier 5 • Sixth Man/);
  assert.match(html, /NBA Ladder Challenge 10 Levels/);
  assert.doesNotMatch(html, /NBA Ladder Challenge — 10-Level 3D Climb/);
  assert.match(html, /LEVEL 5 • SIXTH MAN/);
  assert.match(html, /canvas\.addEventListener\('mousemove'/);
});

test("served challenge center page hides the numbered level selector pills", async () => {
  const s = await startServer();
  try {
    const res = await fetch(s.origin + "/challenge-center");
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.doesNotMatch(html, /id="step-pills"/);
    assert.doesNotMatch(html, /1\. Rookie/);
    assert.match(html, /id="btn-climb"/);
    assert.match(html, /id="btn-autoplay"/);
    assert.match(html, /id="btn-reset"/);
    assert.match(html, /id="hud-level-status"/);
    assert.doesNotMatch(html, /Move mouse to orbit 3D view/);
    assert.match(html, /id="hud-fps-tier"/);
    assert.match(html, /Tier 5 • Sixth Man/);
    assert.match(html, /NBA Ladder Challenge 10 Levels/);
    assert.match(html, /id="ladder-canvas"/);
    assert.match(html, /LEVEL 5 • SIXTH MAN/);
  } finally {
    await s.stop();
  }
});
