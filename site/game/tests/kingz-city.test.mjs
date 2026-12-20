import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { ghostNewRemaining, VERIFIED_PUBLIC_LIVE_AT, PUBLIC_ORIGIN, NEW_BANNER_WINDOW_MS } from "../kingz-city/ghost-badge.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [game, city, main, ghost, training] = await Promise.all(
  ["index.html", "kingz-city/index.html", "main.js", "ghost-practice.js", "starter-training/index.html"].map(read));

test("the existing race menu links to Kingz City without replacing the start action", () => {
  assert.match(game, /href="\.\/kingz-city\/index\.html">KINGZ CITY MENU<\/a>/);
  assert.match(game, /id="btn-start"/);
});

test("City links resolve to the solo game, optional practice, or the actual Ghost Practice settings", () => {
  const hrefs = Array.from(city.matchAll(/<a [^>]*href="([^"]+)"/g), ([, href]) => href);
  assert.deepEqual(hrefs.sort(), ["#main", "#training", "../index.html", "../index.html#game-settings", "../starter-training/index.html"].sort());
  for (const anchor of hrefs.filter(href => href.startsWith("#"))) assert.ok(city.includes('id="' + anchor.slice(1) + '"'));
  assert.match(training, /id="starter-training"/);
  assert.match(training, /href="\.\.\/index\.html">Back to Streetball City/);
  assert.match(game, /id="game-settings" role="group" aria-label="Game settings"/);
  assert.match(main, /makeGhostPractice\(\{[^}]+settings: steeringControl\.closest\("\.control-settings"\)/);
  assert.match(ghost, /enabled\.id = "ghost-practice"/);
});

test("unfinished places remain grey coming-soon cards, with no interactive placeholders", () => {
  const planned = city.match(/<section class="preview"[\s\S]*?<\/section>/)?.[0];
  assert.ok(planned);
  assert.match(planned, /COMING SOON · NOT PLAYABLE YET/);
  assert.equal((planned.match(/<li>/g) || []).length, 9);
  assert.equal((planned.match(/class="pending">Coming soon/g) || []).length, 9);
  assert.doesNotMatch(planned, /<(?:a|button|form|input)\b/i);
});

test("a verified public release timestamp enables the badge for seven days only on the City route", () => {
  // A fixed test clock; not a deployment date.
  const start = Date.UTC(2030, 0, 15, 10);
  const fictionalTestLive = new Date(start).toISOString();
  const url = { origin: PUBLIC_ORIGIN, pathname: "/game/kingz-city/index.html" };
  assert.equal(NEW_BANNER_WINDOW_MS, 7 * 24 * 60 * 60 * 1000);
  assert.equal(ghostNewRemaining(url, start - 1, fictionalTestLive), 0);
  assert.equal(ghostNewRemaining(url, start, fictionalTestLive), NEW_BANNER_WINDOW_MS);
  assert.equal(ghostNewRemaining(url, start + NEW_BANNER_WINDOW_MS - 1, fictionalTestLive), 1);
  assert.equal(ghostNewRemaining(url, start + NEW_BANNER_WINDOW_MS, fictionalTestLive), 0);
  assert.equal(ghostNewRemaining({ ...url, pathname: "/game/kingz-city/" }, start, fictionalTestLive), NEW_BANNER_WINDOW_MS);
  assert.equal(ghostNewRemaining({ ...url, pathname: "/preview/game/kingz-city/" }, start, fictionalTestLive), 0);
  assert.equal(ghostNewRemaining({ ...url, origin: "https://preview.example" }, start, fictionalTestLive), 0);
  for (const missingOrBad of ["2030-01-15", "2030-02-30T10:00:00.000Z", null]) {
    assert.equal(ghostNewRemaining(url, start, missingOrBad), 0);
  }
  assert.equal(VERIFIED_PUBLIC_LIVE_AT, "2026-12-09T23:04:40.878Z");
  const publicRollout = Date.parse(VERIFIED_PUBLIC_LIVE_AT);
  assert.equal(ghostNewRemaining(url, publicRollout - 1), 0);
  assert.equal(ghostNewRemaining(url, publicRollout), NEW_BANNER_WINDOW_MS);
  assert.equal(ghostNewRemaining(url, Date.parse("2026-12-16T23:04:40.877Z")), 1);
  assert.equal(ghostNewRemaining(url, Date.parse("2026-12-16T23:04:40.878Z")), 0);
  assert.equal(ghostNewRemaining({ ...url, origin: "https://preview.example" }, publicRollout), 0);
  assert.match(city, /id="ghost-new" class="badge" hidden>New/);
});
