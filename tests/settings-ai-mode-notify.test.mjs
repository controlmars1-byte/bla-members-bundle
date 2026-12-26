// Settings AI Mode persists tiffany-picks opt-in and pings published Tiffany_ai picks with slip details.
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { createServer } from "node:net";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PW = "local-test-only";
const b64u = (b) => Buffer.from(b).toString("base64url");
const hash = (pw) => { const salt = randomBytes(16); return `pbkdf2-sha256$100000$${b64u(salt)}$${b64u(pbkdf2Sync(pw, salt, 100000, 32, "sha256"))}`; };
const postedAt = new Date(Date.now() + 36e5).toISOString();
const seed = {
  career: { startDate: "2026-12-01", startBankroll: 100, bets: [] },
  kv: {
    "tiffany/unit-value-pro": {
      publishToMembers: true,
      postedAt,
      status: "PENDING",
      player: "Verified Tiffany pick",
      market: "Points",
      line: "14+",
      odds: 1.58,
      pick: "Verified Tiffany pick 14+ Points",
    },
  },
};
const work = mkdtempSync(join(tmpdir(), "ck-ai-mode-notify-"));
writeFileSync(join(work, "server.mjs"), readFileSync(join(ROOT, "server.mjs"), "utf8"));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
symlinkSync(join(ROOT, "member-ladder-game.mjs"), join(work, "member-ladder-game.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  TEST_MEMBER_USER: "tester@example.com",
  TEST_MEMBER_PASSWORD_HASH: hash(PW),
  BLA_NBA_SCOREBOARD_URL: "http://127.0.0.1:9/none.json",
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
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("server did not start")), 20000);
    child.stdout.on("data", (d) => { if (String(d).includes("members server up")) { clearTimeout(t); res(); } });
    child.once("exit", (c) => rej(new Error("server exited " + c)));
  });
  const login = async () => {
    const r = await fetch(origin + "/api/auth/test-login", { method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ username: "tester@example.com", password: PW }) });
    assert.equal(r.status, 200);
    return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  };
  const api = async (cookie, path, method = "GET", body) => {
    const r = await fetch(origin + "/api/" + path, { method, headers: { cookie, origin, ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { login, api, stop };
}

test("AI Mode on delivers Tiffany_ai pick pings with details and a slip link; off stops them", async () => {
  const s = await startServer();
  try {
    const me = await s.login();
    const before = (await s.api(me, "notifications")).json;
    assert.equal(before.topicPrefs["tiffany-picks"], false);
    assert.equal(before.items.some((item) => item.kind === "tiffany-picks"), false);

    const on = (await s.api(me, "notifications/prefs", "PUT", { "tiffany-picks": true })).json;
    assert.equal(on.topicPrefs["tiffany-picks"], true);
    const ping = on.items.find((item) => item.kind === "tiffany-picks");
    assert.ok(ping, "opting in after a published pick still needs a later post; seed uses a future postedAt");
    assert.match(ping.title, /Verified Tiffany pick 14\+ Points/);
    assert.match(ping.title, /\/bot/);
    assert.match(ping.summary, /prepare the Play Coins bet slip/);
    assert.equal(ping.link, "/bot");
    assert.equal(ping.pick.pick, "Verified Tiffany pick 14+ Points");
    assert.equal(ping.pick.market, "Points");
    assert.equal(ping.pick.odds, 1.58);

    const again = (await s.api(me, "notifications")).json;
    assert.equal(again.items.filter((item) => item.kind === "tiffany-picks").length, 1);

    const off = (await s.api(me, "notifications/prefs", "PUT", { "tiffany-picks": false })).json;
    assert.equal(off.topicPrefs["tiffany-picks"], false);
    assert.equal(off.items.some((item) => item.kind === "tiffany-picks"), false);
  } finally {
    await s.stop();
  }
});
