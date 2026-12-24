import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const js = readFileSync(new URL("../site/gemini/challenge-ladder.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../site/challenge-center.html", import.meta.url), "utf8");

test("the days box always lists Days 1-10, has no hard-coded pending pick and no scroll box", () => {
  assert.match(js, /for \(let day = 1; day <= 10; day\+\+\)/);
  assert.doesNotMatch(js, /CANONICAL_PENDING|CANONICAL_HITS/);
  const box = html.match(/<div id="tiffany-last-three"[^>]*>/)[0];
  assert.doesNotMatch(box, /overflow|max-h/);
});

test("the old Tiffany / Member source chooser is gone and the box reads only the published ladder", () => {
  assert.doesNotMatch(html, /data-days-source|lp-tabs|Ladder source/);
  assert.doesNotMatch(js, /daysTabs|daysSource|ownAcceptedPicks/);
});
