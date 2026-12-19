// Public Court Kingz landing page routes, copy, and auth links.
// Run: node --test tests/landing-page.test.mjs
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
const work = mkdtempSync(join(tmpdir(), "bla-landing-"));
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
  const cookieOf = (r) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { origin, cookieOf, stop };
}

function assertLanding(html) {
  assert.match(html, /Tiffany AI finds the (?:<span class="nowrap">)?2-leg(?:<\/span>)? parlays\. Your AI preps the slips\./);
  assert.match(html, /♛ EVERY GAME HAS A KING · MEET TIFFANY AI/);
  assert.match(html, /href="\/sign-in"/);
  assert.doesNotMatch(html, /href="\/login"/);
  assert.match(html, /href="\/signup"/);
  assert.match(html, />Home</);
  assert.match(html, /href="\/#props"/);
  assert.match(html, />Props</);
  assert.match(html, /href="\/#challenge-center"/);
  assert.match(html, />Challenge Center</);
  assert.match(html, /href="\/#the-hub"/);
  assert.match(html, />The Hub</);
  assert.match(html, /href="\/#settings"/);
  assert.match(html, />Settings</);
  assert.match(html, />Sign In</);
  assert.match(html, />Sign Out</);
  assert.match(html, /data-notify/);
  assert.doesNotMatch(html, />Get Started</);
  assert.match(html, /id="props"/);
  assert.match(html, /id="challenge-center"/);
  assert.match(html, /id="the-hub"/);
  assert.match(html, /id="settings"/);
  assert.match(html, /id="pricing"/);
  assert.match(html, /Free Membership/);
  assert.match(html, /\$0/);
  assert.match(html, /Free to Join/);
  assert.match(html, /Tiffany AI Tips/);
  assert.match(html, /\$9\.99/);
  assert.match(html, /Unlock Tiffany AI — \$9\.99\/mo/);
  assert.doesNotMatch(html, /NBA Ladder Challenge<\/a>/);
  assert.doesNotMatch(html, /A\$79/);
  assert.doesNotMatch(html, /A\$549/);
  assert.doesNotMatch(html, /Season Pass/);
  assert.doesNotMatch(html, /whop/i);
  assert.doesNotMatch(html, /places bets automatically/i);
  assert.doesNotMatch(html, /win rate/i);
}

test("landing page is served at /, /home, and /landing for signed-out visitors", async () => {
  const s = await startServer();
  try {
    for (const path of ["/", "/home", "/landing"]) {
      const res = await fetch(s.origin + path);
      const html = await res.text();
      assert.equal(res.status, 200, path);
      assertLanding(html);
      assert.doesNotMatch(html, /foundations\/accounts\.js/);
    }

    const legacy = await fetch(s.origin + "/login", { redirect: "manual" });
    assert.equal(legacy.status, 302);
    assert.equal(legacy.headers.get("location"), "/sign-in");

    const login = await fetch(s.origin + "/sign-in", { redirect: "manual" });
    const loginHtml = await login.text();
    assert.equal(login.status, 200);
    assert.match(loginHtml, /foundations\/accounts\.js/);
    assert.doesNotMatch(loginHtml, /Tiffany AI finds the/);

    const signup = await fetch(s.origin + "/signup", { redirect: "manual" });
    const signupHtml = await signup.text();
    assert.equal(signup.status, 200);
    assert.match(signupHtml, /foundations\/accounts\.js/);

    const dash = await fetch(s.origin + "/dashboard", { redirect: "manual" });
    assert.equal(dash.status, 302);
    assert.equal(dash.headers.get("location"), "/sign-in");

    const css = await fetch(s.origin + "/landing.css");
    assert.equal(css.status, 200);
    const js = await fetch(s.origin + "/landing.js");
    assert.equal(js.status, 200);
  } finally {
    await s.stop();
  }
});

test("authenticated members keep the landing page at / and open the dashboard at /dashboard", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "landing@example.com", displayName: "Landing", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);

    const home = await fetch(s.origin + "/", { headers: { cookie } });
    const homeHtml = await home.text();
    assert.equal(home.status, 200);
    assertLanding(homeHtml);
    assert.match(homeHtml, /data-notify/);
    const notes = await fetch(s.origin + "/api/notifications", { headers: { cookie } });
    assert.equal(notes.status, 200);
    const anonNotes = await fetch(s.origin + "/api/notifications");
    assert.equal(anonNotes.status, 401);

    const dash = await fetch(s.origin + "/dashboard", { headers: { cookie } });
    const dashHtml = await dash.text();
    assert.equal(dash.status, 200);
    assert.match(dashHtml, /foundations\/accounts\.js/);
    assert.match(dashHtml, /\/assets\/index-[A-Za-z0-9_-]+\.js/);

    const app = await fetch(s.origin + "/app", { headers: { cookie } });
    assert.equal(app.status, 200);
    assert.match(await app.text(), /foundations\/accounts\.js/);

    const login = await fetch(s.origin + "/sign-in", { headers: { cookie }, redirect: "manual" });
    assert.equal(login.status, 302);
    assert.equal(login.headers.get("location"), "/dashboard");

    const signup = await fetch(s.origin + "/signup", { headers: { cookie }, redirect: "manual" });
    assert.equal(signup.status, 302);
    assert.equal(signup.headers.get("location"), "/dashboard");

    const session = await fetch(s.origin + "/api/session", { headers: { cookie } });
    assert.equal(session.status, 200);

    const loggedOut = await fetch(s.origin + "/api/auth/logout", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: "{}",
    });
    assert.equal(loggedOut.status, 200);
    const after = await fetch(s.origin + "/");
    assertLanding(await after.text());
  } finally {
    await s.stop();
  }
});

test("login accepts court-kingz.com and the other public site origins", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "origin@example.com", displayName: "Origin", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);

    for (const origin of [
      "https://court-kingz.com",
      "https://www.court-kingz.com",
      "https://bla-members-backup.onrender.com",
    ]) {
      const login = await fetch(s.origin + "/api/auth/login", {
        method: "POST",
        headers: { origin, "content-type": "application/json" },
        body: JSON.stringify({ login: "origin@example.com", password: "correct-horse" }),
      });
      assert.equal(login.status, 200, origin + " " + (await login.clone().text()));
      const logout = await fetch(s.origin + "/api/auth/logout", {
        method: "POST",
        headers: { origin, "content-type": "application/json", cookie: login.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ") },
        body: "{}",
      });
      assert.equal(logout.status, 200, origin);
    }

    const blocked = await fetch(s.origin + "/api/auth/login", {
      method: "POST",
      headers: { origin: "https://evil.example", "content-type": "application/json" },
      body: JSON.stringify({ login: "origin@example.com", password: "correct-horse" }),
    });
    assert.equal(blocked.status, 403);
    assert.equal((await blocked.json()).error, "bad origin");
  } finally {
    await s.stop();
  }
});

test("landing source files keep the approved public copy", () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  assertLanding(html);
  assert.match(html, /See How It Works/);
  assert.match(html, /Already a member\? Sign In/);
  assert.match(html, /Is Court Kingz free\?/);
  assert.match(html, /What does Tiffany AI Tips cost\?/);
  assert.match(html, /rollover challenges/);
  assert.match(html, /COURT KINGZ ♛ · Every Game Has A King/);
  assert.match(html, /Gambling Help 1800 858 858/);
  const accounts = readFileSync(join(ROOT, "site/foundations/accounts.js"), "utf8");
  assert.match(accounts, /location\.assign\("\/dashboard"\)/);
  assert.match(accounts, /location\.assign\("\/"\)/);
});
