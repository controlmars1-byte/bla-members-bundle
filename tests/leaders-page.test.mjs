// Dedicated Leaders /leaderboard route and Gemini Live NBA Leaderboard board.
// Run: node --test tests/leaders-page.test.mjs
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
const work = mkdtempSync(join(tmpdir(), "bla-leaders-"));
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

test("Leaders route serves the app shell and Gemini NBA leaderboard assets", async () => {
  const s = await startServer();
  try {
    const leaders = await fetch(s.origin + "/leaders", { redirect: "manual" });
    assert.equal(leaders.status, 302);
    assert.equal(leaders.headers.get("location"), "/leaderboard");

    const res = await fetch(s.origin + "/leaderboard");
    const html = await res.text();
    assert.equal(res.status, 200);
    assert.match(html, /Live NBA Leaderboard/);
    assert.match(html, /10-Level Ladder Rankings/);
    assert.match(html, /ck-leaders-board\.js/);
    assert.match(html, /ck-leaders-board\.css/);
    assert.match(html, /\/brand\/ck-logo\.png/);
    assert.match(html, /href="\/dashboard#\/\?member=court-kings"/);
    assert.doesNotMatch(html, /public-shell\.js/);

    const js = await fetch(s.origin + "/ck-leaders-board.js");
    const jsText = await js.text();
    assert.equal(js.status, 200);
    assert.match(jsText, /Live NBA Leaderboard/);
    assert.match(jsText, /10-Level Ladder Rankings/);

    const css = await fetch(s.origin + "/ck-leaders-board.css");
    assert.equal(css.status, 200);
    assert.match(await css.text(), /ck-nba-leaders/);
  } finally {
    await s.stop();
  }
});
