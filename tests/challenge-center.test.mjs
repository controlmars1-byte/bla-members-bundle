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

test("challenge center source keeps the 3D lobby, ladder canvas, and public nav", () => {
  const html = readFileSync(join(ROOT, "site/challenge-center.html"), "utf8");
  assert.match(html, /id="ladder-canvas"/);
  assert.match(html, /data-ck-lobby-3d/);
  assert.match(html, /3D Challenge Lobby/);
  assert.match(html, /NBA Ladder Challenge 10 Levels/);
  assert.match(html, />Home</);
  assert.match(html, /href="\/dashboard#\/\?member=court-kings"/);
  assert.match(html, />Challenge Center</);
  assert.match(html, /href="\/leaderboard"/);
  assert.match(html, /Sign In/);
  assert.doesNotMatch(html, />Settings</);
  assert.doesNotMatch(html, /3D CLIMB/);
  assert.match(html, /\/brand\/ck-logo\.png/);
});

test("logged-out visitors can open the 3D ladder and public leaderboard tab", async () => {
  const s = await startServer();
  try {
    const res = await fetch(s.origin + "/challenge-center");
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(html, /id="ladder-canvas"/);
    assert.match(html, /data-ck-lobby-3d/);
    assert.match(html, /3D Challenge Lobby/);
    const board = await fetch(s.origin + "/api/public/challenge");
    assert.equal(board.status, 200);
    const json = await board.json();
    assert.equal("aiWatching" in json, false);
    assert.equal(json.leaderboards.some((row) => /AI Watching/i.test(row.name || "")), false);
  } finally {
    await s.stop();
  }
});
