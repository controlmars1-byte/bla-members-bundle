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

test("Google tag is on every page exactly once, inside <head>", () => {
  for (const f of ["landing", "leaderboard", "challenge-center", "index", "bot", "profile", "settings", "nba-last-10-hit-rate-guide", "nba-rebound-props-guide"]) {
    const html = read(f + ".html");
    assert.equal((html.match(/id=GTM-TBKPG534/g) || []).length, 1, f);
    assert.ok(html.indexOf("GTM-TBKPG534") < html.indexOf("</head>"), f);
  }
});

test("home page carries the Search Console verification tag", () => {
  assert.match(read("landing.html"), /<meta name="google-site-verification" content="30RFjbQAI9PgR_WS5mSXnwDUyECygVU8tUnJ9jGnI9w"/);
});

test("server serves .xml (sitemap) with an XML content type", () => {
  const src = readFileSync(new URL("../server.mjs", import.meta.url), "utf8");
  assert.match(src, /"\.xml": "application\/xml; charset=utf-8"/);
});
