// Street /sign-in Top 15 Ladder Challenge and Professional Bettors previews.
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

test("street sign-in keeps Whop CTA and places Top 15 live boards under the sign-in section", async () => {
  const html = readFileSync(join(ROOT, "site/sign-in.html"), "utf8");
  const js = readFileSync(join(ROOT, "site/sign-in-leaderboards.js"), "utf8");
  const css = readFileSync(join(ROOT, "site/sign-in.css"), "utf8");
  const landing = readFileSync(join(ROOT, "site/redblack-landing.html"), "utf8");

  assert.match(html, /Sign in with Whop/);
  assert.match(html, /href="\/auth\/whop"/);
  assert.match(html, /data-testid="account-whop"/);
  assert.match(html, /data-signin-leaderboards/);
  assert.match(html, /Ladder Challenge/);
  assert.doesNotMatch(html, /Rocket Ladder/);
  assert.match(html, /Professional Bettors/);
  assert.match(html, /Top 15 Leaderboards/);
  assert.match(html, /id="signin-rocket-lb"/);
  assert.match(html, /id="signin-pro-lb"/);
  assert.match(html, /sign-in-leaderboards\.js/);
  assert.ok(html.indexOf("Sign in with Whop") < html.indexOf("data-signin-leaderboards"));
  assert.match(html, /data-testid="email-login"/);
  assert.match(html, /Forgot password\?/);
  assert.match(css, /\.si-boards/);
  assert.match(css, /overflow-x:\s*hidden/);
  assert.match(js, /\/api\/public\/leaderboards/);
  assert.match(js, /LIMIT = 15/);
  assert.match(js, /slice\(0, LIMIT\)/);
  assert.doesNotMatch(js, /ROCKET_DEMO|PRO_DEMO|LegendLane_10|VegaClosing/);
  assert.match(landing, /Already a member\? <a href="\/sign-in">Sign in<\/a>/);
  assert.match(landing, /id="ck-live-top20"/);

  const s = await startServer();
  try {
    const signin = await fetch(s.origin + "/sign-in");
    const body = await signin.text();
    assert.equal(signin.status, 200);
    assert.match(body, /Sign in with Whop/);
    assert.match(body, /data-signin-leaderboards/);
    assert.match(body, /id="signin-rocket-lb"/);
    assert.match(body, /id="signin-pro-lb"/);
    assert.equal((await fetch(s.origin + "/sign-in-leaderboards.js")).status, 200);
    assert.equal((await fetch(s.origin + "/sign-in.css")).status, 200);

    const home = await fetch(s.origin + "/");
    const homeHtml = await home.text();
    assert.equal(home.status, 200);
    assert.match(homeHtml, /href="\/sign-in"/);
    assert.match(homeHtml, /id="ck-live-top20"/);
    assert.doesNotMatch(homeHtml, /Sign in with Whop/);

    const guestBoards = await fetch(s.origin + "/api/public/leaderboards");
    assert.equal(guestBoards.status, 200);
    const guestJson = await guestBoards.json();
    assert.equal(guestJson.guest, true);
    assert.ok(Array.isArray(guestJson.ladderLeaders));
    assert.ok(Array.isArray(guestJson.progress));
    assert.equal(JSON.stringify(guestJson).includes("@"), false);

    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "board@example.com", displayName: "Board King", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);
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
    const row = live.progress.find((entry) => entry.displayName === "Board King");
    assert.ok(row);
    assert.equal(row.email, undefined);
    assert.equal(row.id, undefined);
    assert.equal(row.guest, true);
  } finally {
    await s.stop();
  }
});
