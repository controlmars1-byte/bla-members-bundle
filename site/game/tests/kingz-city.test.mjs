import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const game = await readFile(new URL("../index.html", import.meta.url), "utf8");
const city = await readFile(new URL("../kingz-city/index.html", import.meta.url), "utf8");

test("the existing race menu links to the standalone Kingz City menu", () => {
  assert.match(game, /href="\.\/kingz-city\/index\.html">KINGZ CITY MENU<\/a>/);
  assert.match(game, /id="btn-start"/);
});

test("city links resolve to the solo game or the in-page training guide", () => {
  const hrefs = Array.from(city.matchAll(/<a [^>]*href="([^"]+)"/g), ([, href]) => href);
  assert.deepEqual(hrefs.sort(), ["#main", "#training", "../index.html", "../index.html"].sort());
  for (const anchor of hrefs.filter(href => href.startsWith("#"))) {
    assert.ok(city.includes('id="' + anchor.slice(1) + '"'));
  }
});

test("planned destinations have no live actions or simulated services", () => {
  const planned = city.match(/<section class="preview"[\s\S]*?<\/section>/)?.[0];
  assert.ok(planned);
  assert.match(planned, /PLANNED · NOT PLAYABLE YET/);
  assert.equal((planned.match(/<li>/g) || []).length, 9);
  assert.doesNotMatch(planned, /<(?:a|button|form|input)\b/i);
  assert.doesNotMatch(city, /<(?:script|iframe|form)\b/i);
});
