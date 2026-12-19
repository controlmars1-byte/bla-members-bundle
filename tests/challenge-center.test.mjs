// Gemini NBA Ladder Challenge Center page, public leaderboard tab, and 3D arena.
// Run: node --test tests/challenge-center.test.mjs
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
const work = mkdtempSync(join(tmpdir(), "bla-challenge-"));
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

test("challenge center source keeps the Gemini ladder, leaderboard tab, and public nav", () => {
  const html = readFileSync(join(ROOT, "site/challenge-center.html"), "utf8");
  const js = readFileSync(join(ROOT, "site/challenge-center.js"), "utf8");
  const css = readFileSync(join(ROOT, "site/challenge-center.css"), "utf8");
  assert.match(html, /id="ladder-canvas"/);
  assert.match(html, /Ladder Status/);
  assert.match(html, /Live NBA Leaderboard/);
  assert.match(html, /10-Level Ladder Rankings/);
  assert.match(html, /data-cc-tab="leaderboard"/);
  const leaderboardStart = html.indexOf('id="panel-leaderboard"');
  const leaderboardPanel = leaderboardStart >= 0 ? html.slice(leaderboardStart) : "";
  assert.ok(leaderboardPanel, "Leaderboard tab panel is present");
  assert.match(leaderboardPanel, /Live NBA Leaderboard/);
  assert.match(leaderboardPanel, /10-Level Ladder Rankings/);
  assert.match(leaderboardPanel, /id="leaderboard-body"/);
  assert.match(leaderboardPanel, /id="ladder-canvas"/);
  assert.ok(
    leaderboardPanel.indexOf("10-Level Ladder Rankings") < leaderboardPanel.indexOf('id="ladder-canvas"'),
    "3D climb sits under the Leaderboard rankings table",
  );
  assert.match(js, /leaderboard-arena-slot/);
  assert.match(html, />HOME</);
  assert.match(html, /href="\/dashboard#\/\?member=court-kings"/);
  assert.match(html, />CHALLENGE CENTER</);
  assert.match(html, />THE HUB</);
  assert.match(html, /SIGN IN →/);
  assert.doesNotMatch(html, />SETTINGS</);
  assert.doesNotMatch(html, /3D CLIMB/);
  assert.match(html, /LEVEL 1 • ROOKIE/);
  assert.match(html, /\/brand\/ck-logo\.png/);
  assert.match(js, /three/);
  assert.match(js, /LEVEL \$\{currentLevel\} • \$\{tier\.name\.toUpperCase\(\)\}/);
  assert.match(js, /\/api\/public\/challenge/);
  assert.match(css, /#08100d/);
  assert.match(css, /#34d399/);
  assert.match(css, /#f5b942/);
});

test("logged-out visitors can open the 3D ladder and public leaderboard tab", async () => {
  const s = await startServer();
  try {
    const res = await fetch(s.origin + "/challenge-center");
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(html, /id="ladder-canvas"/);
    assert.match(html, /Live NBA Leaderboard/);
    assert.match(html, /10-Level Ladder Rankings/);
    assert.match(html, /id="leaderboard-arena-slot"/);
    const board = await fetch(s.origin + "/api/public/challenge");
    assert.equal(board.status, 200);
    const json = await board.json();
    assert.equal("aiWatching" in json, false);
    assert.equal(json.leaderboards.some((row) => /AI Watching/i.test(row.name || "")), false);
    const three = await fetch(s.origin + "/vendor/three.module.js");
    assert.equal(three.status, 200);
    const pageJs = await fetch(s.origin + "/challenge-center.js");
    assert.equal(pageJs.status, 200);
  } finally {
    await s.stop();
  }
});
