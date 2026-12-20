// Sign-in / landing Top 15 Rocket Ladder and Professional Bettors previews.
// Run: node --test tests/signin-leaderboards.test.mjs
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
const work = mkdtempSync(join(tmpdir(), "bla-signin-lb-"));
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
  const cookieOf = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, cookieOf, stop };
}

function accountCard(html) {
  const match = html.match(/<div class="ck-acc-card"[\s\S]*?<\/aside>/);
  assert.ok(match, "account gate card");
  return match[0];
}

test("sign-in and landing keep Whop CTA and place Top 15 live boards under it", async () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const js = readFileSync(join(ROOT, "site/landing.js"), "utf8");
  const accounts = readFileSync(join(ROOT, "site/foundations/accounts.js"), "utf8");
  const preview = readFileSync(join(ROOT, "site/gemini/ck-leaderboard-preview.js"), "utf8");
  const card = accountCard(html);

  assert.match(card, /Sign in with Whop/);
  assert.match(card, /href="\/auth\/whop"/);
  assert.match(card, /data-signin-leaderboards/);
  assert.match(card, /Rocket Ladder/);
  assert.match(card, /Professional Bettors/);
  assert.match(card, /Top 15 Leaderboards/);
  assert.match(card, /id="signin-rocket-lb"/);
  assert.match(card, /id="signin-pro-lb"/);
  assert.ok(card.indexOf("Sign in with Whop") < card.indexOf("data-signin-leaderboards"));
  assert.match(html, /Top 15 Leaderboards/);
  assert.match(html, /Compact view shows the Top 15/);
  assert.doesNotMatch(html, /Top 5 Leaderboards/);
  assert.match(html, /id="tiffany-completed-legs"/);
  assert.match(html, /Walker Kessler · Yes · Double-double/);
  assert.match(html, /Victor Wembanyama · 8\+ · Made two-pointers/);
  assert.match(js, /\/api\/public\/leaderboards/);
  assert.match(js, /preview\.liveOnly/);
  assert.match(js, /limit: 15/);
  assert.match(js, /slice\(0, 15\)/);
  assert.doesNotMatch(js, /ROCKET_DEMO|PRO_DEMO|LegendLane_10|VegaClosing/);
  assert.match(preview, /function liveOnly/);
  assert.match(accounts, /data-signin-leaderboards/);
  assert.match(accounts, /Sign in with Whop/);

  const s = await startServer();
  try {
    for (const path of ["/", "/sign-in"]) {
      const res = await fetch(s.origin + path);
      const body = await res.text();
      assert.equal(res.status, 200, path);
      assert.match(body, /Sign in with Whop/, path);
      assert.match(body, /data-signin-leaderboards/, path);
      assert.match(body, /id="signin-rocket-lb"/, path);
      assert.match(body, /id="signin-pro-lb"/, path);
      assert.match(body, /foundations\/accounts\.js/, path);
      assert.match(body, /landing\.js/, path);
    }
    const signin = await fetch(s.origin + "/sign-in");
    assert.match(await signin.text(), /ck-auth-focus/);

    const guestBoards = await fetch(s.origin + "/api/public/leaderboards");
    assert.equal(guestBoards.status, 200);
    const guestJson = await guestBoards.json();
    assert.ok(Array.isArray(guestJson.ladderLeaders));
    assert.ok(Array.isArray(guestJson.progress));
    assert.equal(guestJson.ladderLeaders[0].displayName, "AI Tiffany");

    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "board@example.com", displayName: "Board King", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);
    const start = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 2 }),
    });
    assert.equal(start.status, 200);
    const pick = await fetch(s.origin + "/api/props/picks", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ player: "EXAMPLE Guard", market: "PTS", side: "over", line: 20.5, stakeMode: "units", stakeValue: 1, odds: 2 }),
    });
    assert.equal(pick.status, 201);
    const saved = await pick.json();
    const settled = await fetch(s.origin + "/api/props/picks/settle", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ id: saved.pick.id, result: "WON" }),
    });
    assert.equal(settled.status, 200);

    const live = await (await fetch(s.origin + "/api/public/leaderboards")).json();
    assert.ok(live.ladderLeaders.some((row) => row.displayName === "Board King"));
    assert.ok(live.progress.some((row) => row.displayName === "Board King" && row.units === 1));
    assert.equal(live.progress.find((row) => row.displayName === "Board King").email, undefined);
  } finally {
    await s.stop();
  }
});
