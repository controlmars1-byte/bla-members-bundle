import assert from "node:assert/strict";
import { test } from "node:test";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:net";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const board = readFileSync(new URL("../site/court-kings/board.js", import.meta.url), "utf8");

// Run the real refetch() from board.js against a controllable apiJson.
function makeRefetch() {
  const start = board.indexOf("  const inFlight = new Map();");
  const end = board.indexOf("  function loadAllData()", start);
  assert.ok(start > 0 && end > start, "refetch block present");
  const sent = [];
  const apiJson = (path) => new Promise((resolve, reject) => sent.push({ path, resolve, reject }));
  const clock = { now: 0 };
  const refetch = new Function("apiJson", "disposed", "Date", `${board.slice(start, end)}\nreturn refetch;`)(apiJson, false, { now: () => clock.now });
  return { refetch, sent, clock };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("a burst of refreshes shares one request and runs exactly once more", async () => {
  const { refetch, sent } = makeRefetch();
  const seen = [];
  for (let i = 0; i < 4; i++) refetch("court-kings/slate", (value) => seen.push(value));
  assert.equal(sent.length, 1);
  sent[0].resolve("old");
  await settle();
  assert.equal(sent.length, 2, "refresh that arrived mid-flight is not lost");
  sent[1].resolve("new");
  await settle();
  assert.equal(sent.length, 2);
  assert.deepEqual(seen, ["old", "new"]);
});

test("a failed or stuck request does not block later refreshes", async () => {
  const { refetch, sent, clock } = makeRefetch();
  const errors = [];
  refetch("blt", () => {}, (err) => errors.push(err.message));
  sent[0].reject(new Error("offline"));
  await settle();
  refetch("blt", () => {});
  assert.equal(sent.length, 2);
  clock.now = 10_000;
  refetch("blt", () => {});
  assert.equal(sent.length, 3);
  assert.deepEqual(errors, ["offline"]);
});

test("unchanged static files revalidate as an empty 304 and are still checked every time", async () => {
  const port = await new Promise((resolve) => {
    const probe = createServer();
    probe.listen(0, () => { const { port } = probe.address(); probe.close(() => resolve(port)); });
  });
  const seed = { career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {} };
  const child = spawn(process.execPath, ["server.mjs"], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, PORT: String(port), NODE_ENV: "test", DATA_SEED: gzipSync(JSON.stringify(seed)).toString("base64") },
  });
  try {
    await new Promise((resolve, reject) => {
      child.stdout.on("data", (d) => { if (String(d).includes("members server up")) resolve(); });
      child.once("exit", (code) => reject(new Error("server exited " + code)));
    });
    const url = `http://127.0.0.1:${port}/court-kings/board.js`;
    const first = await fetch(url);
    const etag = first.headers.get("etag");
    assert.equal(first.status, 200);
    assert.ok(etag);
    assert.equal(first.headers.get("cache-control"), "no-cache");
    assert.equal(await first.text(), board);
    const again = await fetch(url, { headers: { "if-none-match": etag } });
    assert.equal(again.status, 304);
    assert.equal(await again.text(), "");
    const stale = await fetch(url, { headers: { "if-none-match": 'W/"older-build"' } });
    assert.equal(stale.status, 200);
    assert.equal(await stale.text(), board);
    const privatePage = await fetch(`http://127.0.0.1:${port}/dashboard`, { headers: { "if-none-match": etag }, redirect: "manual" });
    assert.equal(privatePage.status, 302, "sign-in gate still runs before any 304");
  } finally {
    child.kill();
  }
});
