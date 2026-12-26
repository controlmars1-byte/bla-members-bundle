import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../site/" + p, import.meta.url), "utf8");

test("public pages carry a description, canonical and an on-topic title", () => {
  for (const [file, url] of [["redblack-landing.html", "/landing-page"], ["leaderboard.html", "/leaderboard"], ["challenge-center.html", "/challenge-center"]]) {
    const html = read(file);
    assert.match(html, /<meta name="description" content="[^"]{60,200}"/, file);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://court-kingz.com${url}"`), file);
    assert.equal((html.match(/<title>/g) || []).length, 1, file);
  }
  assert.match(read("redblack-landing.html"), /<title>NBA Player Prop Stats/);
});

test("robots keeps members and the API out and points at the sitemap", () => {
  const robots = read("robots.txt");
  assert.match(robots, /Disallow: \/api\//);
  assert.match(robots, /Disallow: \/dashboard/);
  assert.match(robots, /Sitemap: https:\/\/court-kingz\.com\/sitemap\.xml/);
  const map = read("sitemap.xml");
  assert.ok(map.includes("<loc>https://court-kingz.com/landing-page</loc>"));
  assert.ok(!map.includes("<loc>https://court-kingz.com/</loc>"));
  // Guests get a noindex members-only page here, so neither belongs in the sitemap.
  for (const p of ["/challenge-center", "/leaderboard"]) assert.ok(!map.includes(`<loc>https://court-kingz.com${p}</loc>`), p);
});

test("Google tag is on every page exactly once, inside <head>", () => {
  for (const f of ["landing", "redblack-landing", "leaderboard", "challenge-center", "index", "bot", "profile", "settings", "nba-last-10-hit-rate-guide", "nba-rebound-props-guide"]) {
    const html = read(f + ".html");
    assert.equal((html.match(/id=GTM-TBKPG534/g) || []).length, 1, f);
    assert.ok(html.indexOf("GTM-TBKPG534") < html.indexOf("</head>"), f);
  }
});

test("home page carries the Search Console verification tag", () => {
  for (const file of ["redblack-landing.html", "index.html"]) {
    assert.match(read(file), /<meta name="google-site-verification" content="30RFjbQAI9PgR_WS5mSXnwDUyECygVU8tUnJ9jGnI9w"/, file);
  }
});

test("server serves .xml (sitemap) with an XML content type", () => {
  const src = readFileSync(new URL("../server.mjs", import.meta.url), "utf8");
  assert.match(src, /"\.xml": "application\/xml; charset=utf-8"/);
});

const GUIDES = ["nba-props-guides-faq.html", "what-is-an-nba-player-prop.html", "nba-points-props-guide.html", "nba-rebound-props-guide.html", "nba-assist-props-guide.html", "nba-steals-blocks-props-guide.html", "nba-last-10-hit-rate-guide.html", "nba-ladder-challenge-guide.html"];
test("guides: unique title and description, canonical, valid JSON-LD, working links, in both sitemaps", async () => {
  const { renderSitemap } = await import("../seo-pages.mjs");
  const live = renderSitemap([], null), fallback = read("sitemap.xml");
  const titles = new Set(), descs = new Set();
  for (const f of GUIDES) {
    const html = read(f);
    titles.add(html.match(/<title>(.*?)<\/title>/)[1]);
    const d = html.match(/<meta name="description" content="([^"]+)"/)[1];
    descs.add(d);
    assert.ok(d.length >= 60 && d.length <= 165, f + " description " + d.length);
    assert.equal((html.match(/<h1>/g) || []).length, 1, f);
    assert.equal((html.match(/id=GTM-TBKPG534/g) || []).length, 1, f);
    assert.ok(html.includes(`<link rel="canonical" href="https://court-kingz.com/${f}">`), f);
    JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
    assert.match(html, /not betting advice/, f);
    for (const map of [live, fallback]) assert.ok(map.includes(`<loc>https://court-kingz.com/${f}</loc>`), f);
    for (const [, href] of html.matchAll(/href="\/([a-z0-9-]+\.html)"/g)) read(href);
  }
  assert.equal(titles.size, GUIDES.length);
  assert.equal(descs.size, GUIDES.length);
  assert.match(read("landing.html"), /href="\/nba-props-guides-faq\.html"/);
});

test("home page never suggests play coins turn into money", () => {
  assert.doesNotMatch(read("landing.html"), /coins into dollars/i);
});
