import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const A = "ck:user_BLATESTER1";
const B = "ck:user_BLAMEMBER2";
const C = "ck:user_BLAMEMBER3";
const names = ["ladder-a@example.invalid", "ladder-b@example.invalid", "ladder-c@example.invalid"];
const followKey = (id) => "ladder/follow/" + id;
const runKey = (id) => "ladder/follow-run/" + id;
const personalKey = (id) => "ladder/personal/" + id;
const STAMP = "2026-12-17T02:00:00.000Z";
const coinFollow = {
  following: true, target: "tiffany_ai", targetName: "AI Tiffany",
  startCoins: 100, coins: 187.25, stakePct: 1, joinedAtLevel: 3, currentLevel: 5,
  prizeEligible: false, nftEligible: false, joinedAt: STAMP, updatedAt: STAMP,
};
const percentFollow = {
  following: true, target: A, targetName: "Fixture A", startCoins: null,
  coins: null, stakePct: 2, joinedAtLevel: 1, currentLevel: 4, prizeEligible: true,
  nftEligible: true, joinedAt: STAMP, updatedAt: STAMP,
};
const oldState = {
  [followKey(A)]: { ...coinFollow, autoPrepare: true },
  [followKey(B)]: percentFollow, // Legacy active follow: absence means enabled.
  [runKey(A)]: { target: "tiffany_ai", coins: 187.25, startCoins: 100, joinedAtLevel: 3, joinedAt: STAMP },
  [runKey(B)]: { target: A, stakePct: 2, joinedAtLevel: 1, joinedAt: STAMP },
  [personalKey(A)]: { balance: 421, startCoins: 100, level: 5, completedLadders: 1, allowCopy: true },
  [personalKey(B)]: { balance: 333, startCoins: 150, level: 4, completedLadders: 2, allowCopy: false },
  ["ladder/auto-slip/" + A]: { fixture: "historical record; do not modify or create" },
};
const disable = { action: "disable-auto-prepare" };
const off = { following: true, autoPrepare: false };

async function portOnLoopback() {
  const s = createServer().listen(0, "127.0.0.1");
  await once(s, "listening");
  const port = s.address().port;
  await new Promise((resolve) => s.close(resolve));
  return port;
}

test("ladder auto-preparation off is a member-local preference, not a follow action", { timeout: 30000 }, async (t) => {
  const disk = await mkdtemp(join(tmpdir(), "ck-ladder-disable-"));
  const file = join(disk, "bla-members-kv.json");
  let child;
  let output = "";
  try {
    await writeFile(file, JSON.stringify({ v: 1, savedAt: STAMP, kv: oldState }));
    const port = await portOnLoopback();
    const origin = "http://127.0.0.1:" + port;
    const pw = randomBytes(15).toString("base64url");
    const salt = randomBytes(16);
    const hash = ["pbkdf2-sha256", 100000, salt.toString("base64url"), pbkdf2Sync(pw, salt, 100000, 32, "sha256").toString("base64url")].join("$");
    const noOutbound = "data:text/javascript," + encodeURIComponent('globalThis.fetch = async () => { console.error("unexpected fixture outbound fetch"); throw new Error("Network disabled"); };');
    // No parent environment, real credentials, provider access, or background preparation.
    child = spawn(process.execPath, ["--import", noOutbound, "server.mjs"], {
      cwd: ROOT,
      env: {
        PORT: String(port), SITE_ORIGIN: origin, NODE_ENV: "test", CK_TV_PAIRING: "1",
        DATA_SEED: gzipSync(JSON.stringify({ career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} })).toString("base64"),
        BLA_DATA_DIR: disk, BLA_LADDER_NO_TIMER: "1", BLA_BLT_NO_TIMER: "1",
        SESSION_SECRET: randomBytes(36).toString("base64url"),
        TEST_MEMBER_USER: names[0], TEST_MEMBER_PASSWORD_HASH: hash,
        TEST_MEMBER_USER_2: names[1], TEST_MEMBER_PASSWORD_HASH_2: hash,
        TEST_MEMBER_USER_3: names[2], TEST_MEMBER_PASSWORD_HASH_3: hash,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stderr.on("data", (d) => { output += String(d); });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("Local server did not start: " + output)), 8000);
      child.stdout.on("data", (d) => {
        output += String(d);
        if (output.includes("members server up")) { clearTimeout(timer); resolve(); }
      });
      child.once("exit", (code) => { clearTimeout(timer); reject(new Error("Local server exited " + code + ": " + output)); });
      child.once("error", (error) => { clearTimeout(timer); reject(error); });
    });

    const request = (path, method, cookie, body, headerOrigin = origin) => fetch(origin + "/api/" + path, {
      method,
      headers: {
        origin: headerOrigin,
        ...(cookie ? { cookie } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const login = async (username) => {
      const r = await request("auth/test-login", "POST", "", { username, password: pw });
      assert.equal(r.status, 200, "fixture sign-in");
      await r.json();
      return r.headers.getSetCookie().map((v) => v.split(";")[0]).join("; ");
    };
    const a = await login(names[0]), b = await login(names[1]), c = await login(names[2]);
    const update = (cookie, payload = disable, query = "", headerOrigin = origin, method = "POST") =>
      request("ladder/follow" + query, method, cookie, payload, headerOrigin);
    const version = async () => (await (await request("live-version", "GET")).json()).version;
    const snapshot = async () => JSON.parse(await readFile(file, "utf8")).kv;
    const persisted = async (test) => {
      for (let i = 0; i < 80; i++) {
        const records = await snapshot();
        if (test(records)) return records;
        await delay(25);
      }
      assert.fail("Expected isolated state was not saved");
    };
    const baseline = await snapshot();
    const before = await version();

    await t.test("authentication, origin, method and active-follow checks do not write", async () => {
      assert.equal((await update("")).status, 401);
      assert.equal((await update(a, disable, "", "https://unrelated.example.invalid")).status, 403);
      assert.equal((await update(a, disable, "", origin, "PUT")).status, 405);
      assert.equal((await update(c)).status, 409);
      assert(!Object.hasOwn(await snapshot(), followKey(C)));
      assert.equal(await version(), before);
    });

    await t.test("any supplied identity, amount, on/off value or other parameter is denied", async () => {
      for (const extra of [
        { memberId: B }, { target: B }, { id: B }, { autoPrepare: true }, { autoPrepare: false },
        { startCoins: 50 }, { coins: 150 }, { stakePct: 1 }, { following: false }, { unknown: null },
      ]) assert.equal((await update(a, { ...disable, ...extra })).status, 400, Object.keys(extra)[0]);
      assert.equal((await update(a, disable, "?memberId=" + encodeURIComponent(B))).status, 400);
      assert.deepEqual(await snapshot(), baseline);
      assert.equal(await version(), before);
    });

    await t.test("repeated and simultaneous requests only switch the sender off once", async () => {
      const results = await Promise.all(Array.from({ length: 4 }, () => update(a)));
      for (const r of results) {
        assert.equal(r.status, 200);
        assert.deepEqual(await r.json(), off);
      }
      const expected = { ...baseline, [followKey(A)]: { ...coinFollow, autoPrepare: false } };
      assert.deepEqual(await persisted((kv) => kv[followKey(A)].autoPrepare === false), expected);
      assert.equal(await version(), before + 1, "exactly one store mutation");
      const repeat = await update(a);
      assert.equal(repeat.status, 200);
      assert.deepEqual(await repeat.json(), off);
      assert.equal(await version(), before + 1, "already off is a no-write success");
      assert.deepEqual(await snapshot(), expected);
    });

    await t.test("legacy enabled-by-default follow keeps percentage, target and saved run", async () => {
      const result = await update(b);
      assert.equal(result.status, 200);
      assert.deepEqual(await result.json(), off);
      const expected = {
        ...baseline,
        [followKey(A)]: { ...coinFollow, autoPrepare: false },
        [followKey(B)]: { ...percentFollow, autoPrepare: false },
      };
      assert.deepEqual(await persisted((kv) => kv[followKey(B)].autoPrepare === false), expected);
      assert.equal(await version(), before + 2);
    });

    await t.test("full Opt Out still works and an OFF request cannot restore an ended follow", async () => {
      const [offRequest, optOut] = await Promise.all([update(b), update(b, { action: "unfollow" })]);
      assert([200, 409].includes(offRequest.status));
      assert.equal(optOut.status, 200);
      assert.equal((await optOut.json()).following, false);
      const stopped = await persisted((kv) => kv[followKey(B)].following === false);
      assert.equal(stopped[followKey(B)].target, null);
      assert.deepEqual(stopped[runKey(B)], baseline[runKey(B)]);
      assert.deepEqual(stopped[personalKey(B)], baseline[personalKey(B)]);
      assert.deepEqual(stopped[followKey(A)], { ...coinFollow, autoPrepare: false });
      const endVersion = await version();
      assert.equal((await update(b)).status, 409);
      assert.equal(await version(), endVersion);
      assert.deepEqual(await snapshot(), stopped);
    });

    assert.doesNotMatch(output, /unexpected fixture outbound fetch/);
  } finally {
    if (child?.pid && child.exitCode === null && child.signalCode === null) {
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await exited;
    }
    await rm(disk, { recursive: true, force: true });
  }
});
