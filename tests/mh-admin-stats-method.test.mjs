// Middling Hub admin stats is GET-only. POST/PUT must not return the stats payload.
// Run: node --test tests/mh-admin-stats-method.test.mjs
import { test } from "node:test";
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
const hash = (pw) => {
  const salt = randomBytes(16);
  return `pbkdf2-sha256$100000$${b64u(salt)}$${b64u(pbkdf2Sync(pw, salt, 100000, 32, "sha256"))}`;
};
const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
const work = mkdtempSync(join(tmpdir(), "bla-mh-stats-method-"));
const src = readFileSync(join(ROOT, "server.mjs"), "utf8");
const roleLine = '    roles: ["member"],\n    iat: nowSec,';
assert.equal(src.split(roleLine).length, 2, "test-login role line not found");
writeFileSync(join(work, "server.mjs"), src.replace(roleLine, '    roles: matched.user.startsWith("boss") ? ["admin", "member"] : ["member"],\n    iat: nowSec,'));
symlinkSync(join(ROOT, "site"), join(work, "site"));
symlinkSync(join(ROOT, "lolnba-route.mjs"), join(work, "lolnba-route.mjs"));
const env0 = {
  DATA_SEED: gzipSync(Buffer.from(JSON.stringify(seed))).toString("base64"),
  SESSION_SECRET: randomBytes(36).toString("base64url"),
  TEST_MEMBER_USER: "tester@example.com",
  TEST_MEMBER_PASSWORD_HASH: hash(PW),
  TEST_MEMBER_USER_2: "boss@example.com",
  TEST_MEMBER_PASSWORD_HASH_2: hash(PW),
};
const freePort = () => new Promise((res) => {
  const s = createServer();
  s.listen(0, () => {
    const p = s.address().port;
    s.close(() => res(p));
  });
});

async function startServer() {
  const port = await freePort();
  const origin = `http://localhost:${port}`;
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: work,
    env: { ...process.env, ...env0, PORT: String(port), SITE_ORIGIN: origin, NODE_ENV: "test" },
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
  const login = async (user) => {
    const r = await fetch(origin + "/api/auth/test-login", {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ username: user, password: PW }),
    });
    assert.equal(r.status, 200, "login " + user);
    return r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  };
  const api = async (cookie, path, method = "GET", body) => {
    const r = await fetch(origin + "/api/" + path, {
      method,
      headers: { cookie, origin, ...(body ? { "content-type": "application/json" } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: r.status, json: await r.json().catch(() => null) };
  };
  const stop = () => new Promise((res) => { child.once("exit", res); child.kill("SIGTERM"); });
  return { login, api, stop };
}

test("mh/admin/stats is GET-only for admins and still returns stats on GET", async () => {
  const s = await startServer();
  try {
    const member = await s.login("tester@example.com");
    const admin = await s.login("boss@example.com");

    const get = await s.api(admin, "mh/admin/stats");
    assert.equal(get.status, 200);
    assert.equal(typeof get.json.published, "number");
    assert.ok(get.json.cfg);

    assert.equal((await s.api(admin, "mh/admin/stats", "POST", {})).status, 405);
    assert.equal((await s.api(admin, "mh/admin/stats", "PUT", {})).status, 405);
    assert.equal((await s.api(member, "mh/admin/stats")).status, 403);
    assert.equal((await s.api(member, "mh/admin/stats", "POST", {})).status, 405);

    const cfg = await s.api(admin, "mh/admin/config");
    assert.equal(cfg.status, 200);
    assert.equal((await s.api(admin, "mh/admin/config", "PUT", { minSettled: 3 })).status, 200);
  } finally {
    await s.stop();
  }
});
