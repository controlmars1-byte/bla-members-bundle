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
const work = mkdtempSync(join(tmpdir(), "bla-gemini-"));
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

test("personal ladder accepts 1% or 2% of bankroll and publishes current level to rankings", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "ladder@example.com", displayName: "Ladder King", password: "correct-horse", avatar: { kind: "preset", id: "trophy" } }),
    });
    assert.equal(created.status, 201);
    const cookie = s.cookieOf(created);
    const session = await (await fetch(s.origin + "/api/session", { headers: { cookie } })).json();
    assert.equal(session.name, "Ladder King");
    assert.equal(session.avatar.id, "trophy");

    const bad = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 3 }),
    });
    assert.equal(bad.status, 400);

    const start = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 2 }),
    });
    assert.equal(start.status, 200);
    const started = await start.json();
    assert.equal(started.stakePct, 2);
    assert.equal(started.startingStake, 10);
    assert.equal(started.bankroll, 500);

    let boards = await (await fetch(s.origin + "/api/public/leaderboards")).json();
    assert.equal(boards.ladder.length, 0);

    for (let i = 0; i < 9; i++) {
      const climb = await fetch(s.origin + "/api/ladder/personal", {
        method: "POST",
        headers: { cookie, origin: s.origin, "content-type": "application/json" },
        body: JSON.stringify({ action: "record", result: "WON", odds: 1.5 }),
      });
      assert.equal(climb.status, 200);
    }
    const done = await (await fetch(s.origin + "/api/ladder/personal", { headers: { cookie } })).json();
    assert.equal(done.level, 10);
    assert.equal(done.streak, 9);

    boards = await (await fetch(s.origin + "/api/public/leaderboards", { headers: { cookie } })).json();
    assert.equal(boards.ladder.length, 1);
    assert.equal(boards.ladder[0].displayName, "Ladder King");
    assert.equal(boards.ladder[0].level, 10);
    assert.equal(boards.ladder[0].avatar.id, "trophy");

    const renamed = await fetch(s.origin + "/api/account/profile", {
      method: "PUT",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ displayName: "Court Ace", avatar: { kind: "preset", id: "crown" } }),
    });
    assert.equal(renamed.status, 200);
    boards = await (await fetch(s.origin + "/api/public/leaderboards", { headers: { cookie } })).json();
    assert.equal(boards.ladder[0].displayName, "Court Ace");
    const guest = await (await fetch(s.origin + "/api/public/leaderboards")).json();
    assert.doesNotMatch(JSON.stringify(guest), /"(id|level|coins|avatar)":/, "guests never get account details or live levels");
  } finally {
    await s.stop();
  }
});

test("props picks stake in units and drive Live NBA Leaderboard units", async () => {
  const s = await startServer();
  try {
    const created = await fetch(s.origin + "/api/auth/signup", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ email: "props@example.com", displayName: "Props King", password: "correct-horse" }),
    });
    const cookie = s.cookieOf(created);
    const saved = await fetch(s.origin + "/api/props/picks", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ player: "EXAMPLE Guard", market: "PTS", side: "over", line: 20.5, stakeMode: "units", stakeValue: 1, odds: 2 }),
    });
    assert.equal(saved.status, 201);
    const pick = (await saved.json()).pick;
    const settled = await fetch(s.origin + "/api/props/picks/settle", {
      method: "POST",
      headers: { cookie, origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ id: pick.id, result: "WON" }),
    });
    assert.equal(settled.status, 200);
    const boards = await (await fetch(s.origin + "/api/public/leaderboards")).json();
    const row = boards.progress.find((r) => r.displayName === "Props King");
    assert.ok(row);
    assert.equal(row.units, 1);
    assert.equal(row.record, "1-0");
  } finally {
    await s.stop();
  }
});

test("guest cannot start a personal bankroll ladder", async () => {
  const s = await startServer();
  try {
    const res = await fetch(s.origin + "/api/ladder/personal", {
      method: "POST",
      headers: { origin: s.origin, "content-type": "application/json" },
      body: JSON.stringify({ action: "start", stakePct: 1 }),
    });
    assert.equal(res.status, 401);
  } finally {
    await s.stop();
  }
});
