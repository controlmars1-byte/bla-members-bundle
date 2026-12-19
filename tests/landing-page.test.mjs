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
  assert.match(html, /Tiffany AI finds the 2-leg parlays\. Your AI preps the slips\./);
  assert.match(html, /♛ EVERY GAME HAS A KING · MEET TIFFANY AI/);
  assert.match(html, /href="\/login"/);
  assert.match(html, /href="\/signup"/);
  assert.match(html, /Get Started Free/);
  assert.match(html, /Join Free/);
  assert.match(html, /id="how-it-works"/);
  assert.match(html, /id="features"/);
  assert.match(html, /id="pricing"/);
  assert.match(html, /id="faq"/);
  assert.match(html, /Free Membership/);
  assert.match(html, /\$0/);
  assert.match(html, /Free to Join/);
  assert.match(html, /Tiffany AI Tips/);
  assert.match(html, /\$9\.99/);
  assert.match(html, /Unlock Tiffany AI — \$9\.99\/mo/);
  assert.doesNotMatch(html, /A\$79/);
  assert.doesNotMatch(html, /A\$549/);
  assert.doesNotMatch(html, /79\.00/);
  assert.doesNotMatch(html, /549\.00/);
  assert.doesNotMatch(html, /Season Pass/);
  assert.match(html, /top-prop results/);
  assert.match(html, /18\+ only\. Court Kingz is a research and entertainment platform, not a bookmaker/);
  assert.doesNotMatch(html, /whop/i);
  assert.doesNotMatch(html, /places bets automatically/i);
  assert.doesNotMatch(html, /win rate/i);
}

test("landing page is served at / and /landing for signed-out visitors", async () => {
  const s = await startServer();
  try {
    const home = await fetch(s.origin + "/");
    const homeHtml = await home.text();
    assert.equal(home.status, 200);
    assertLanding(homeHtml);
    assert.doesNotMatch(homeHtml, /foundations\/accounts\.js/);

    const landing = await fetch(s.origin + "/landing");
    const landingHtml = await landing.text();
    assert.equal(landing.status, 200);
    assertLanding(landingHtml);

    const login = await fetch(s.origin + "/login");
    const loginHtml = await login.text();
    assert.equal(login.status, 200);
    assert.match(loginHtml, /foundations\/accounts\.js/);

    const signup = await fetch(s.origin + "/signup");
    const signupHtml = await signup.text();
    assert.equal(signup.status, 200);
    assert.match(signupHtml, /foundations\/accounts\.js/);

    const css = await fetch(s.origin + "/landing.css");
    assert.equal(css.status, 200);
    const js = await fetch(s.origin + "/landing.js");
    assert.equal(js.status, 200);
  } finally {
    await s.stop();
  }
});

test("authenticated members keep the dashboard at / and can still open /landing", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "landing@example.com", displayName: "Landing", password: "correct-horse" }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);

    const dash = await fetch(s.origin + "/", { headers: { cookie } });
    const dashHtml = await dash.text();
    assert.equal(dash.status, 200);
    assert.match(dashHtml, /foundations\/accounts\.js/);
    assert.match(dashHtml, /\/assets\/index-[A-Za-z0-9_-]+\.js/);
    assert.doesNotMatch(dashHtml, /Tiffany AI finds the 2-leg parlays/);

    const preview = await fetch(s.origin + "/landing", { headers: { cookie } });
    const previewHtml = await preview.text();
    assert.equal(preview.status, 200);
    assertLanding(previewHtml);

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

test("landing source files keep the approved public copy", () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  assertLanding(html);
  assert.match(html, /See How It Works/);
  assert.match(html, /Already a member\? Sign In/);
  assert.match(html, /Is Court Kingz free\?/);
  assert.match(html, /What does Tiffany AI Tips cost\?/);
  assert.match(html, /COURT KINGZ ♛ · Every Game Has A King/);
  assert.match(html, /Gambling Help 1800 858 858/);
  const accounts = readFileSync(join(ROOT, "site/foundations/accounts.js"), "utf8");
  assert.match(accounts, /location\.assign\("\/"\)/);
});
