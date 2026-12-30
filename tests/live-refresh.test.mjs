// Live version + SSE refresh for Court Kingz pages.
// Run: node --test tests/live-refresh.test.mjs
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
import vm from "node:vm";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-live-refresh-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  BLA_LADDER_NO_TIMER: "1",
  BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json",
  BLA_LIVE_HEARTBEAT_MS: "250",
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
  const stop = () => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("server did not shut down")), 8000);
    child.once("exit", () => { clearTimeout(t); res(); });
    child.kill("SIGTERM");
  });
  return { origin, stop };
}

async function readSse(origin, signal) {
  const res = await fetch(origin + "/api/live-events", {
    headers: { accept: "text/event-stream" },
    signal,
  });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") || "", /text\/event-stream/);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  const nextEvent = async (want) => {
    const started = Date.now();
    while (Date.now() - started < 8000) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      if (buf.includes(want)) return buf;
    }
    throw new Error("timed out waiting for SSE " + want + " in: " + buf);
  };
  return { res, reader, nextEvent };
}

test("live pages publish the shared refresh module", () => {
  const live = readFileSync(join(ROOT, "site/gemini/ck-live-refresh.js"), "utf8");
  assert.match(live, /\/api\/live-events/);
  assert.match(live, /\/api\/live-version/);
  assert.match(live, /visibilityState === ['"]visible['"]/);
  assert.match(live, /15000/);
  assert.match(live, /visibilitychange/);
  assert.match(readFileSync(join(ROOT, "site/index.html"), "utf8"), /ck-live-refresh\.js/);
  assert.match(readFileSync(join(ROOT, "site/index.html"), "utf8"), /gemini\/dashboard\.js/);
  assert.match(readFileSync(join(ROOT, "site/bot.html"), "utf8"), /ck-live-refresh\.js/);
  assert.match(readFileSync(join(ROOT, "site/challenge-center.html"), "utf8"), /challenge-center\.js/);
  assert.match(readFileSync(join(ROOT, "site/leaderboard.html"), "utf8"), /ck-live-refresh\.js/);
  assert.match(readFileSync(join(ROOT, "site/profile.html"), "utf8"), /ck-live-refresh\.js/);
  assert.match(readFileSync(join(ROOT, "site/gemini/bot.js"), "utf8"), /CKLiveRefresh/);
  assert.match(readFileSync(join(ROOT, "site/gemini/leaderboard.js"), "utf8"), /CKLiveRefresh/);
  assert.match(readFileSync(join(ROOT, "site/gemini/profile.js"), "utf8"), /CKLiveRefresh/);
  assert.match(readFileSync(join(ROOT, "site/gemini/dashboard.js"), "utf8"), /CKLiveRefresh/);
  assert.match(readFileSync(join(ROOT, "site/gemini/challenge-center.js"), "utf8"), /CKLiveRefresh/);
});

test("client refresh hook skips busy inputs and restores scroll", async () => {
  const src = readFileSync(join(ROOT, "site/gemini/ck-live-refresh.js"), "utf8");
  const calls = [];
  const listeners = {};
  const input = { tagName: "INPUT", type: "text", id: "single-player" };
  const document = {
    visibilityState: "visible",
    readyState: "complete",
    activeElement: null,
    body: {},
    documentElement: {},
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    querySelectorAll() { return []; },
  };
  const window = {
    scrollX: 0,
    scrollY: 240,
    scrollTo(x, y) { this.scrollX = x; this.scrollY = y; calls.push(["scroll", x, y]); },
    addEventListener(type, fn) { (listeners[type] ||= []).push(fn); },
    EventSource: undefined,
    getComputedStyle() { return { display: "block", visibility: "visible" }; },
    CKLiveRefresh: null,
  };
  const context = {
    window,
    document,
    location: { hash: "#ai-tiffany", pathname: "/bot", search: "" },
    history: { replaceState() {} },
    fetch: async () => ({
      ok: true,
      status: 200,
      headers: { get: () => 'W/"ck-live-1"' },
      json: async () => ({ version: 1, etag: 'W/"ck-live-1"' }),
    }),
    setInterval,
    clearInterval,
    setTimeout,
    clearTimeout,
    EventSource: undefined,
  };
  context.global = window;
  vm.runInNewContext(src, context);
  assert.equal(typeof window.CKLiveRefresh.register, "function");
  let refreshed = 0;
  window.CKLiveRefresh.register(async () => { refreshed += 1; window.scrollY = 0; });
  document.activeElement = input;
  await window.CKLiveRefresh.refresh();
  assert.equal(refreshed, 0, "active text input is not clobbered");
  document.activeElement = null;
  await window.CKLiveRefresh.refresh();
  assert.equal(refreshed, 1);
  assert.equal(window.scrollY, 240);
  // Reported 25 Dec 2026: scrolling while a refresh loads must never be undone when it finishes.
  for (const type of ["wheel", "touchmove", "keydown", "pointerdown"]) {
    window.scrollY = 0;
    window.CKLiveRefresh.register(async () => { window.scrollY = 900; for (const fn of listeners[type]) fn({ type }); });
    await window.CKLiveRefresh.refresh();
    assert.equal(window.scrollY, 900, type + ": keeps the place the person scrolled to");
  }
  assert.doesNotMatch(readFileSync(join(ROOT, "site/court-kings/board.js"), "utf8").split("function onLiveRefresh()")[1].split("\n  }\n")[0], /scrollTo/);
  assert.equal(window.CKLiveRefresh.pollMs, 15000);
  assert.equal(window.CKLiveRefresh.busy(), false);
  window.CKLiveRefresh.stop();
});

test("live-version etag and SSE change events follow bot and pick writes", async () => {
  const s = await startServer();
  const abort = new AbortController();
  try {
    const first = await fetch(s.origin + "/api/live-version");
    assert.equal(first.status, 200);
    const body = await first.json();
    assert.equal(body.ok, true);
    assert.equal(typeof body.version, "number");
    const etag = first.headers.get("etag");
    assert.ok(etag);
    const cached = await fetch(s.origin + "/api/live-version", { headers: { "if-none-match": etag } });
    assert.equal(cached.status, 304);

    const sse = await readSse(s.origin, abort.signal);
    await sse.nextEvent("event: hello");

    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "live-refresh@example.com", displayName: "LiveRefresh", password: "correct-horse", maxStakePct: 2 }),
    });
    assert.equal(created.status, 201, JSON.stringify(await created.clone().json().catch(() => ({}))));
    const cookie = created.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

    const afterSignup = await fetch(s.origin + "/api/live-version");
    const signupBody = await afterSignup.json();
    assert.ok(signupBody.version > body.version);

    const saved = await fetch(s.origin + "/api/bot-hub", {
      method: "POST",
      headers: { origin: s.origin, cookie, "content-type": "application/json" },
      body: JSON.stringify({ ladderPath: "personal", unitMode: "single", ladderPct: 1, stakePct: 1 }),
    });
    assert.equal(saved.status, 200, JSON.stringify(await saved.clone().json().catch(() => ({}))));
    await sse.nextEvent("event: change");

    const pick = await fetch(s.origin + "/api/props/picks", {
      method: "POST",
      headers: { origin: s.origin, cookie, "content-type": "application/json" },
      body: JSON.stringify({ player: "Jayson Tatum", market: "Points", side: "over", line: 26.5, stakeMode: "units", stakeValue: 1 }),
    });
    assert.ok([200, 201].includes(pick.status), JSON.stringify(await pick.clone().json().catch(() => ({}))));
    const afterPick = await (await fetch(s.origin + "/api/live-version")).json();
    assert.ok(afterPick.version > signupBody.version);

    abort.abort();
    try { await sse.reader.cancel(); } catch {}
  } finally {
    abort.abort();
    await s.stop();
  }
});

test("SSE heartbeat stays writable and close does not block shutdown", async () => {
  const s = await startServer();
  const abort = new AbortController();
  try {
    const sse = await readSse(s.origin, abort.signal);
    const hello = await sse.nextEvent("event: hello");
    assert.match(hello, /"version":/);
    const ping = await sse.nextEvent(": ping");
    assert.match(ping, /: ping/);
    abort.abort();
    try { await sse.reader.cancel(); } catch {}
  } finally {
    abort.abort();
    await s.stop();
  }
});
