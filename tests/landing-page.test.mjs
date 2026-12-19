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
  assert.match(html, /RULE THE COURT\./);
  assert.match(html, /EVERY COURT HAS A KING\./);
  assert.doesNotMatch(html, /CLIMB THE LADDER/);
  assert.match(html, /\/brand\/ck-logo\.png/);
  assert.match(html, /href="\/sign-in"/);
  assert.doesNotMatch(html, /href="\/login"/);
  assert.match(html, />HOME</);
  assert.match(html, /href="\/dashboard#\/\?member=court-kings"/);
  assert.match(html, />PROPS</);
  assert.match(html, /href="\/challenge-center"/);
  assert.match(html, />CHALLENGE CENTER</);
  assert.match(html, /href="\/hub"/);
  assert.match(html, />THE HUB</);
  assert.doesNotMatch(html, /href="\/#props"/);
  assert.doesNotMatch(html, /href="\/#challenge-center"/);
  assert.doesNotMatch(html, /href="\/#the-hub"/);
  assert.doesNotMatch(html, /href="\/#settings"/);
  assert.doesNotMatch(html, /data-settings-link/);
  assert.match(html, /SIGN IN →/);
  assert.match(html, /SIGN OUT/);
  assert.match(html, /data-notify/);
  assert.match(html, /data-member-only/);
  assert.match(html, /PLAY NOW/);
  assert.match(html, /id="hero-canvas"/);
  assert.match(html, /Interactive 3D Arena/);
  assert.match(html, /Preview Every/);
  assert.match(html, /Live NBA Leaderboard — Top 5/);
  assert.match(html, /DunkMaster_99/);
  assert.match(html, /Weekly NBA Ladder Bonus/);
  assert.match(html, /\/landing\.css/);
  assert.doesNotMatch(html, />Get Started</);
  assert.doesNotMatch(html, /id="faq"/);
  assert.doesNotMatch(html, /id="how-it-works"/);
  assert.doesNotMatch(html, /Four steps/);
  assert.doesNotMatch(html, /A\$79/);
  assert.doesNotMatch(html, /A\$549/);
  assert.doesNotMatch(html, /Season Pass/);
  assert.doesNotMatch(html, /whop/i);
  assert.doesNotMatch(html, /places bets automatically/i);
  assert.doesNotMatch(html, /win rate/i);
  assert.doesNotMatch(html, /Free Prop Stats, Ladder Challenge leaderboards, and AI Watching levels\./);
  assert.doesNotMatch(html, /Tiffany AI 2-leg parlays unlock at \$9\.99\/mo after you sign in\./);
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
    assert.doesNotMatch(loginHtml, /Your NBA Prop Edge Starts Here/);

    const signup = await fetch(s.origin + "/signup", { redirect: "manual" });
    const signupHtml = await signup.text();
    assert.equal(signup.status, 200);
    assert.match(signupHtml, /foundations\/accounts\.js/);

    const dash = await fetch(s.origin + "/dashboard", { redirect: "manual" });
    assert.equal(dash.status, 200);
    assert.match(await dash.text(), /public-shell\.js/);

    const props = await fetch(s.origin + "/props", { redirect: "manual" });
    assert.equal(props.status, 302);
    assert.equal(props.headers.get("location"), "/dashboard#/?member=court-kings");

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
  assert.match(html, /SIGN IN →/);
  assert.match(html, /PLAY NOW/);
  assert.doesNotMatch(html, /Free Prop Stats, Ladder Challenge leaderboards, and AI Watching levels\./);
  assert.doesNotMatch(html, /Tiffany AI 2-leg parlays unlock at \$9\.99\/mo after you sign in\./);
  assert.match(html, /COURT KINGZ/);
  assert.match(html, /court-kingz.com/);
  assert.match(html, /id="hero-canvas"/);
  assert.match(html, /DunkMaster_99/);
  assert.doesNotMatch(html, /Straight answers/);
  assert.doesNotMatch(html, /ALL FEATURES/);
  const accounts = readFileSync(join(ROOT, "site/foundations/accounts.js"), "utf8");
  assert.match(accounts, /location\.assign\("\/dashboard"\)/);
  assert.match(accounts, /location\.assign\("\/"\)/);
});
