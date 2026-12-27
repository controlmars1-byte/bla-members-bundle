// Members-only gate for Tiffany AI bets, leaderboard and copy-bets.
// Run: node --test tests/members-only-bets.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { createHmac, randomBytes } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-auth-gate-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const WEBHOOK_SECRET = "ws_test_court_kingz_auth_gate_secret";
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  WHOP_WEBHOOK_SECRET: WEBHOOK_SECRET,
  ADMIN_EMAILS: "owner@example.com",
  BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json",
};
const freePort = () => new Promise((res) => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });

async function startServer(extra = {}) {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: work,
    env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, ...extra },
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
  const cookieOf = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, cookieOf, stop };
}

test("guests can look at the Leaderboard and Ladder; Bot stays locked", async () => {
  const s = await startServer();
  try {
    for (const [path, script] of [["/leaderboard", /leaderboard\.js/], ["/challenge-center", /challenge-ladder\.js/]]) {
      const html = await (await fetch(s.origin + path)).text();
      assert.doesNotMatch(html, /data-testid="members-only"/, path);
      assert.match(html, script, path);
    }
    for (const path of ["/bot"]) {
      const r = await fetch(s.origin + path);
      const html = await r.text();
      assert.equal(r.status, 200, path);
      assert.match(html, /data-testid="members-only"/, path);
      assert.match(html, /Join to see/, path);
      assert.match(html, /href="\/signup"/, path);
      assert.doesNotMatch(html, /bot\.js|leaderboard\.js|challenge-center\.js/, path);
    }
  } finally { await s.stop(); }
});

test("guest API responses carry finished Ladder results only, never an open Tiffany AI bet", async () => {
  const s = await startServer();
  try {
    const hub = await (await fetch(s.origin + "/api/bot-hub")).json();
    assert.equal(hub.locked, true);
    for (const k of ["pendingPicks", "lastThreeProps", "tiffanyAiPicks"]) assert.deepEqual(hub.tiffany[k], [], k);
    for (const k of ["resultedBets", "betHistory", "days"]) for (const row of hub.tiffany[k]) {
      assert.deepEqual(Object.keys(row).sort(), ["date", "day", "game", "legs", "outcome", "result"], k);
      assert.match(row.result, /^(HIT|MISS)$/, k);
      for (const leg of row.legs) assert.deepEqual(Object.keys(leg).sort(), ["game", "line", "market", "player"]);
    }
    assert.doesNotMatch(JSON.stringify(hub), /"(stake|odds|balance|units|bookmaker|level|rolloverBalance)[A-Za-z]*":|PENDING/);
    assert.equal(hub.tiffany.pendingBet, null);
    assert.equal(hub.tiffany.twoLegParlay, null);
    const off = await (await fetch(s.origin + "/api/ladder/official")).json();
    assert.equal(off.guest, true);
    assert.equal(off.locked, false);
    assert.ok(Number.isInteger(off.level) && off.level >= 1, "guest ladder receives active level for orange court and playable ball");
    assert.doesNotMatch(JSON.stringify(off), /"(stake|balance|units|rolloverBalance)[A-Za-z]*":/);
    assert.equal((await fetch(s.origin + "/api/public/follow-card?id=tiffany_ai")).status, 401);
  } finally { await s.stop(); }
});
