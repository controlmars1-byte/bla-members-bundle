import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../site/" + p, import.meta.url), "utf8");

test("public pages carry a description, canonical and an on-topic title", () => {
  for (const [file, url] of [["landing.html", "/"], ["leaderboard.html", "/leaderboard"], ["challenge-center.html", "/challenge-center"]]) {
    const html = read(file);
    assert.match(html, /<meta name="description" content="[^"]{60,200}"/, file);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://court-kingz.com${url}"`), file);
    assert.equal((html.match(/<title>/g) || []).length, 1, file);
  }
  assert.match(read("landing.html"), /<title>NBA Player Prop Stats/);
});

test("robots keeps members and the API out and points at the sitemap", () => {
  const robots = read("robots.txt");
  assert.match(robots, /Disallow: \/api\//);
  assert.match(robots, /Disallow: \/dashboard/);
  assert.match(robots, /Sitemap: https:\/\/court-kingz\.com\/sitemap\.xml/);
  const map = read("sitemap.xml");
  for (const p of ["/", "/challenge-center", "/leaderboard"]) assert.ok(map.includes(`<loc>https://court-kingz.com${p}</loc>`), p);
});
