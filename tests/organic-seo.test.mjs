// Public discovery and canonical metadata must not change access or index member routes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { randomBytes } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createServer } from "node:net";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const CANONICAL = "https://court-kingz.com";
const INDEXABLE = ["/", "/challenge-center", "/leaderboard", "/bot"];
const freePort = () => new Promise((resolve, reject) => {
  const s = createServer();
  s.once("error", reject);
  s.listen(0, "127.0.0.1", () => {
    const port = s.address().port;
    s.close(() => resolve(port));
  });
});

test("public sitemap and canonical metadata exclude gated and utility routes", { timeout: 30_000 }, async () => {
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const work = mkdtempSync(join(tmpdir(), "ck-organic-seo-"));
  const server = spawn(process.execPath, ["server.mjs"], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH || "", PORT: String(port), SITE_ORIGIN: origin,
      SESSION_SECRET: randomBytes(36).toString("base64url"),
      DATA_SEED: gzipSync(Buffer.from(JSON.stringify({
        career: { startDate: "2026-12-01", startBankroll: 100, bets: [] }, kv: {},
      }))).toString("base64"),
      BLA_DATA_DIR: work, BLA_BLT_NO_TIMER: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let out = "";
  const ready = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("server did not start: " + out)), 15000);
    const record = data => {
      out += data.toString();
      if (out.includes("members server up")) { clearTimeout(timer); resolve(); }
    };
    server.stdout.on("data", record);
    server.stderr.on("data", record);
    server.once("error", error => { clearTimeout(timer); reject(error); });
    server.once("exit", code => { clearTimeout(timer); reject(new Error("server exited: " + code + " " + out)); });
  });
  const call = (path, options = {}) => fetch(origin + path, { redirect: "manual", ...options });
  try {
    await ready;
    const robots = await call("/robots.txt");
    assert.equal(robots.status, 200);
    assert.match(robots.headers.get("content-type"), /^text\/plain/);
    const rules = await robots.text();
    assert.match(rules, /Sitemap: https:\/\/court-kingz\.com\/sitemap\.xml/);
    assert.doesNotMatch(rules, /Disallow|noindex/i);
    const xml = await call("/sitemap.xml");
    assert.equal(xml.status, 200);
    assert.match(xml.headers.get("content-type"), /^application\/xml/);
    const sitemap = await xml.text();
    assert.match(sitemap, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
    assert.deepEqual([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]), INDEXABLE.map(p => CANONICAL + p));
    assert.equal((await call("/sitemap.xml", { method: "POST" })).status, 405);
    for (const path of ["/robots.txt", "/sitemap.xml"]) {
      const res = await call(path, { method: "HEAD" });
      assert.equal(res.status, 200, path);
      assert.equal(await res.text(), "", path);
    }

    const titles = new Set();
    const descriptions = new Set();
    for (const path of INDEXABLE) {
      const res = await call(path, { headers: { "x-forwarded-host": "bla-members-backup.onrender.com" } });
      assert.equal(res.status, 200, path);
      assert.equal(res.headers.get("x-robots-tag"), null, path);
      const html = await res.text();
      assert.deepEqual([...html.matchAll(/rel="canonical" href="([^"]+)"/g)].map(m => m[1]), [CANONICAL + path], path);
      const title = [...html.matchAll(/<title>(.*?)<\/title>/g)];
      const descriptionsHere = [...html.matchAll(/<meta name="description" content="([^"]+)"/g)];
      assert.equal(title.length, 1, path);
      assert.equal(descriptionsHere.length, 1, path);
      titles.add(title[0][1]);
      descriptions.add(descriptionsHere[0][1]);
    }
    assert.equal(titles.size, 4);
    assert.equal(descriptions.size, 4);
    for (const [alias, canonical] of [
      ["/home?utm_source=test", "/"], ["/landing.html", "/"],
      ["/challenge-center.html", "/challenge-center"], ["/leaderboard/?page=1", "/leaderboard"],
      ["/bot.html", "/bot"],
    ]) {
      const res = await call(alias);
      assert.equal(res.status, 200, alias);
      const match = (await res.text()).match(/rel="canonical" href="([^"]+)"/);
      assert.equal(match?.[1], CANONICAL + canonical, alias);
    }
    for (const path of ["/sign-in", "/signup", "/reset-password", "/hub", "/tv-connect"]) {
      const res = await call(path);
      assert.equal(res.status, 200, path);
      assert.equal(res.headers.get("x-robots-tag"), "noindex", path);
      assert.doesNotMatch(await res.text(), /rel="canonical"/, path);
    }
    for (const path of ["/dashboard", "/dashboard/", "/app", "/index.html", "/props", "/live?tv=1", "/profile", "/settings"]) {
      const res = await call(path);
      assert.equal(res.status, 302, path);
      assert.equal(res.headers.get("location"), "/sign-in", path);
      assert.equal(res.headers.get("x-robots-tag"), "noindex", path);
    }
    const signin = await call("/sign-in", { method: "HEAD" });
    assert.equal(signin.headers.get("x-robots-tag"), "noindex");
    assert.equal(await signin.text(), "");
  } finally {
    if (server.exitCode === null) { const stopped = once(server, "exit"); server.kill("SIGTERM"); await stopped; }
    rmSync(work, { recursive: true, force: true });
  }
});
