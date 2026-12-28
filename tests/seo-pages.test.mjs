import test from "node:test";
import assert from "node:assert/strict";
import { renderGuestProps, eligiblePlayers, renderPlayerPage, renderIndexPage, renderSitemap, playerPath, playerIdFromSlug, slugify } from "../seo-pages.mjs";

const stats = {
  season: "2026-27", updated: Date.parse("2026-12-21T10:00:00Z"),
  players: [
    { id: 1630700, name: "Dyson Daniels", team: "ATL", GP: 25, MIN: 800, PTS: 300, REB: 150, AST: 100, FG3M: 40, FG3A: 100, FG3_PCT: 0.4, STL: 60, BLK: 10, last5Mpg: 31, last5Complete: true, last10Ra: 9.5, last10Games: 10 },
    { id: 5, name: "Bench <script>", team: "BOS", GP: 3, MIN: 20, PTS: 5, REB: 1, AST: 1, FG3M: 0, FG3A: 1, STL: 0, BLK: 0 },
  ],
};

test("Props emits only escaped public season fields from the current verified cache", async () => {
  const { cachedPlayerStats, NBA_TRADITIONAL_ENDPOINT } = await import("../site/court-kings/nba-stats-server.mjs");
  const { regularSeason } = await import("../site/court-kings/player-stats.mjs");
  const season = regularSeason();
  const privateMarker = "PRIVATE-SENTINEL";
  const snapshot = {
    season, source: NBA_TRADITIONAL_ENDPOINT, updated: Date.now(),
    players: [{ ...stats.players[0], name: "A <Test>", picks: [privateMarker], logs: [privateMarker] }],
    pending: privateMarker, frozen: privateMarker, formula: privateMarker,
  };
  const read = patch => cachedPlayerStats({ get: async key => {
    assert.equal(key, "court-kings/nba-traditional/v3/" + season);
    return { ...snapshot, ...patch };
  } });
  const html = renderGuestProps('<div id="root"></div>', await read({}));
  assert.match(html, /A &lt;Test&gt;/);
  assert.match(html, /12.0 points, 6.0 rebounds, 4.0 assists/);
  assert.doesNotMatch(html, /PRIVATE-SENTINEL|<Test>|<button|<input|\/api\//);
  for (const invalid of [{ source: "unknown" }, { season: "old" }, { updated: 0 }, { updated: Date.now() + 60000 }]) {
    assert.equal(await read(invalid), null);
  }
});

test("only rotation players get pages", () => {
  const list = eligiblePlayers(stats);
  assert.deepEqual(list.map((p) => p.id), [1630700]);
  assert.deepEqual(eligiblePlayers(null), []);
});

test("slug and id helpers", () => {
  assert.equal(slugify("Nikola Jokić"), "nikola-jokic");
  assert.equal(playerPath(stats.players[0]), "/nba/player/1630700-dyson-daniels");
  assert.equal(playerIdFromSlug("1630700-dyson-daniels"), 1630700);
  assert.equal(playerIdFromSlug("abc"), null);
});

test("player page has SEO essentials and no betting content", () => {
  const html = renderPlayerPage(stats.players[0], stats, []);
  assert.match(html, /<title>Dyson Daniels Stats 2026-27: 12\.0 PPG, 6\.0 RPG, 4\.0 APG/);
  assert.match(html, /rel="canonical" href="https:\/\/court-kingz\.com\/nba\/player\/1630700-dyson-daniels"/);
  assert.match(html, /application\/ld\+json/);
  assert.equal((html.match(/GTM-TBKPG534/g) || []).length, 1);
  assert.match(html, /<strong>9\.5<\/strong>/);
  assert.match(html, /not betting advice/);
  assert.doesNotMatch(html, /\bodds\b.*\b(bet now|wager)\b/i);
});

test("index and sitemap list pages", () => {
  const list = eligiblePlayers(stats);
  assert.match(renderIndexPage(list, stats), /href="\/nba\/player\/1630700-dyson-daniels"/);
  const xml = renderSitemap(list, stats);
  assert.equal(xml.split("<loc>https://court-kingz.com/props</loc>").length, 2);
  assert.match(xml, /<loc>https:\/\/court-kingz\.com\/nba\/player\/1630700-dyson-daniels<\/loc><lastmod>2026-12-21<\/lastmod>/);
  assert.match(xml, /<loc>https:\/\/court-kingz\.com\/<\/loc>/);
});

test("names are HTML-escaped", () => {
  const html = renderPlayerPage({ ...stats.players[0], name: "A <b>x</b>" }, stats, []);
  assert.doesNotMatch(html, /<b>x<\/b>/);
});

test("schema.org JSON-LD parses; player page has a Person, hub has an ItemList; click events present", async () => {
  const mod = await import("../seo-pages.mjs");
  const stats = { season: "2025-26", players: [] };
  const p = { name: "Test Player", team: "BOS", GP: 20, MIN: 600, PTS: 400, REB: 100, AST: 100, STL: 20, BLK: 10, FG3M: 40, FG3A: 100, id: 1, playerId: 1 };
  const grab = (html) => JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1].replace(/\\u003c/g, "<"));
  const page = mod.renderPlayerPage(p, stats, []);
  assert.ok(grab(page)["@graph"].some((n) => n["@type"] === "Person" && n.name === "Test Player"));
  assert.match(page, /player_page_click/);
  const hub = mod.renderIndexPage([p], stats);
  const item = grab(hub)["@graph"].find((n) => n["@type"] === "CollectionPage").mainEntity;
  assert.equal(item["@type"], "ItemList");
  assert.equal(item.itemListElement.length, 1);
});

test("public directory connects NBA individual stats to helpful indexable guides", () => {
  const html = renderIndexPage(eligiblePlayers(stats), stats);
  assert.match(html, /NBA individual stats and per-game averages/);
  assert.match(html, /href="\/nba-last-10-hit-rate-guide.html"/);
  assert.match(html, /href="\/nba-ladder-challenge-guide.html"/);
  assert.match(html, /<th scope="col">PPG<\/th>/);
});
test("player metadata describes only available public data", () => {
  const p = { ...stats.players[0], last5Complete: false, last10Games: 0 };
  const html = renderPlayerPage(p, stats, []);
  assert.match(html, /Season totals and recent form when available/);
  assert.match(html, /Five-game minutes are shown when five verified appearances are available/);
  assert.match(html, /figure appears once/);
  assert.doesNotMatch(html, /<strong>9\.5<\/strong>/);
});

test("player page exposes computed public PRA, dated data snapshot and current free offer", () => {
  const html = renderPlayerPage(stats.players[0], stats, []);
  assert.match(html, /Points \+ rebounds \+ assists \(PRA\)<\/td><td>22\.0<\/td><td>550<\/td>/);
  assert.match(html, /<time datetime="2026-12-21">2026-12-21<\/time>/);
  assert.match(html, /href="\/join">Join free for 30 days/);
  assert.match(html, /href="\/challenge-center">view the Challenge Center/);
  const missing = renderPlayerPage({...stats.players[0],AST:null}, {...stats,updated:null}, []);
  assert.doesNotMatch(missing, /<tr><td>Points \+ rebounds \+ assists/);
  assert.doesNotMatch(missing, /<time datetime=/);
  const hub = renderIndexPage(eligiblePlayers(stats), stats);
  assert.match(hub, /public statistics remain available without registration/);
  assert.match(hub, /href="\/join">Join free for 30 days/);
});
