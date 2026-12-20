// AI Bet Prep prompt is members-only for guests and unchanged for signed-in members.
// Run: node --test tests/ai-prompt-members-only.test.mjs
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
const work = mkdtempSync(join(tmpdir(), "bla-ai-prompt-gate-"));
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

const PROMPT_MARKERS = [
  /id="ai-bet-prompt"/,
  /data-copy-prompt/,
  /Copy Prompt/,
  /Logout recovery: if I press Log Out/,
  /You are my COURT KINGZ AI bet-prep assistant/,
  /Never place, submit, or confirm a bet for me/,
];

function assertPromptHidden(html, label) {
  for (const marker of PROMPT_MARKERS) {
    assert.doesNotMatch(html, marker, label + " leaked " + marker);
  }
  assert.match(html, /data-ai-prompt-lock/, label);
  assert.match(html, /Members only/, label);
  assert.match(html, /Register or sign in to unlock the AI bet-prep prompt/, label);
}

function assertPromptVisible(html, label) {
  for (const marker of PROMPT_MARKERS) {
    assert.match(html, marker, label + " missing " + marker);
  }
  assert.doesNotMatch(html, /data-ai-prompt-lock/, label);
  assert.match(html, /Paste into Grok, ChatGPT, Dot, or Claude/, label);
}

function assertUntouchedLandingChrome(html, label) {
  assert.match(html, /id="ai-bet-prep"/, label);
  assert.match(html, /Pay \$9\.99\/mo/, label);
  assert.match(html, />\s*Register\s*</, label);
  assert.match(html, /id="membership"/, label);
  assert.match(html, /Join <span class="text-gold-gradient">COURT KINGZ<\/span> membership/, label);
  assert.match(html, /href="\/sign-in"/, label);
}

test("source landing page still contains the exact member prompt card", () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const js = readFileSync(join(ROOT, "site/landing.js"), "utf8");
  const bot = readFileSync(join(ROOT, "site/bot.html"), "utf8");
  assertPromptVisible(html, "landing source");
  assertUntouchedLandingChrome(html, "landing source");
  assert.match(js, /\/api\/session/);
  assert.match(js, /data-ai-prompt-lock/);
  assert.doesNotMatch(bot, /ai-bet-prompt|data-copy-prompt|Paste into Grok/);
  assert.match(bot, /AI Tiffany/);
});

test("guests cannot see or copy the AI bet-prep prompt; members get the original card", async () => {
  const s = await startServer();
  try {
    for (const path of ["/", "/home", "/landing", "/landing.html", "/sign-in", "/signup"]) {
      const res = await fetch(s.origin + path);
      const html = await res.text();
      assert.equal(res.status, 200, path);
      assertPromptHidden(html, "guest " + path);
      if (path === "/" || path === "/home" || path === "/landing" || path === "/landing.html") {
        assertUntouchedLandingChrome(html, "guest " + path);
      }
      assert.match(String(res.headers.get("cache-control") || ""), /private/);
      assert.match(String(res.headers.get("vary") || ""), /Cookie/i);
    }

    const bot = await fetch(s.origin + "/bot");
    const botHtml = await bot.text();
    assert.equal(bot.status, 200);
    assert.match(botHtml, /AI Tiffany/);
    assert.doesNotMatch(botHtml, /ai-bet-prompt|data-copy-prompt|data-ai-prompt-lock/);

    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "prompt-member@example.com", displayName: "Prompt Member", password: "correct-horse" }),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const cookie = s.cookieOf(created);
    const session = await fetch(s.origin + "/api/session", { headers: { cookie } });
    assert.equal(session.status, 200);

    for (const path of ["/", "/home", "/landing", "/landing.html"]) {
      const res = await fetch(s.origin + path, { headers: { cookie } });
      const html = await res.text();
      assert.equal(res.status, 200, "member " + path);
      assertPromptVisible(html, "member " + path);
      assertUntouchedLandingChrome(html, "member " + path);
    }

    const memberBot = await fetch(s.origin + "/bot", { headers: { cookie } });
    const memberBotHtml = await memberBot.text();
    assert.equal(memberBot.status, 200);
    assert.match(memberBotHtml, /AI Tiffany/);
    assert.doesNotMatch(memberBotHtml, /ai-bet-prompt|data-copy-prompt|data-ai-prompt-lock/);
  } finally {
    await s.stop();
  }
});
