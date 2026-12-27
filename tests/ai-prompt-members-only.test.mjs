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
}

function assertPromptVisible(html, label) {
  for (const marker of PROMPT_MARKERS) {
    assert.match(html, marker, label + " missing " + marker);
  }
  assert.doesNotMatch(html, /data-ai-prompt-lock/, label);
  assert.match(html, /Paste into Grok, ChatGPT, Dot, or Claude/, label);
  assert.match(html, /data-testid="account-ai-prompt"/, label);
}

function gateGuestHtml(html) {
  const card = /<div class="ck-acc-prompt[^"]*"[^>]*data-testid="account-ai-prompt"[^>]*>[\s\S]*?<textarea id="ai-bet-prompt"[\s\S]*?<\/textarea>\s*<\/div>/;
  const lock = `<div class="ck-acc-prompt mt-4 rounded-2xl bg-slate-950/65 border border-emerald-400/20 p-3" data-ai-prompt-lock>
            <div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">Members only</div>
            <p class="mt-2 text-sm text-slate-200 leading-relaxed">Register or sign in to unlock the AI bet-prep prompt.</p>
          </div>`;
  let next = String(html || "").replace(card, lock);
  next = next.replace(/<button\b[^>]*\bdata-copy-prompt\b[\s\S]*?<\/button>/gi, "");
  next = next.replace(/<textarea\b[^>]*\bid="ai-bet-prompt"[^>]*>[\s\S]*?<\/textarea>/gi, "");
  return next;
}

test("source landing page still contains the exact member prompt card", () => {
  const html = readFileSync(join(ROOT, "site/landing.html"), "utf8");
  const js = readFileSync(join(ROOT, "site/landing.js"), "utf8");
  const server = readFileSync(join(ROOT, "server.mjs"), "utf8");
  const bot = readFileSync(join(ROOT, "site/bot.html"), "utf8");
  assertPromptVisible(html, "landing source");
  assert.match(html, /id="ai-bet-prep"/);
  assert.match(html, /Pay US\$9\.99\/mo/);
  assert.match(html, />\s*Register\s*</);
  assert.match(html, /id="membership"/);
  assert.ok(html.indexOf('data-testid="account-ai-prompt"') > html.indexOf('data-testid="account-whop"'), "prompt sits under Sign in with Whop");
  assert.match(js, /\/api\/session/);
  assert.match(js, /data-ai-prompt-lock/);
  assert.match(js, /Register or sign in to unlock the AI bet-prep prompt/);
  assert.match(server, /gateLandingAiPrompt/);
  assert.match(server, /if \(!keepPrompt\)/);
  assert.doesNotMatch(bot, /ai-bet-prompt|data-copy-prompt|Paste into Grok/);
  assert.match(bot, /AI Tiffany/);

  const guest = gateGuestHtml(html);
  assertPromptHidden(guest, "gated landing source");
  assert.match(guest, /data-ai-prompt-lock/);
  assert.match(guest, /Members only/);
  assert.match(guest, /Register or sign in to unlock the AI bet-prep prompt/);
  assert.match(guest, /Pay US\$9\.99\/mo/);
  assert.match(guest, />\s*Register\s*</);
  assert.match(guest, /id="ai-bet-prep"/);
});

test("guests cannot see or copy the AI bet-prep prompt on public pages", async () => {
  const s = await startServer();
  try {
    for (const path of ["/", "/home", "/landing", "/landing.html", "/sign-in", "/signup"]) {
      const res = await fetch(s.origin + path);
      const html = await res.text();
      assert.equal(res.status, 200, path);
      assertPromptHidden(html, "guest " + path);
    }

    const bot = await fetch(s.origin + "/bot");
    const botHtml = await bot.text();
    assert.equal(bot.status, 200);
    assert.match(botHtml, /data-testid="members-only"/);
    assertPromptHidden(botHtml, "guest /bot");

    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "prompt-member@example.com", displayName: "Prompt Member", password: "correct-horse" }),
    });
    assert.equal(created.status, 201, await created.clone().text());
    const cookie = s.cookieOf(created);
    const session = await fetch(s.origin + "/api/session", { headers: { cookie } });
    assert.equal(session.status, 200);

    for (const path of ["/", "/home", "/landing", "/landing.html", "/sign-in", "/signup"]) {
      const res = await fetch(s.origin + path, { headers: { cookie }, redirect: "manual" });
      assert.equal(res.status, 302, "member " + path);
      assert.equal(res.headers.get("location"), "/dashboard");
      assertPromptHidden(await res.text(), "member redirect " + path);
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
