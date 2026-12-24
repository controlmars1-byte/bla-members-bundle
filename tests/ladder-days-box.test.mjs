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

test("Tiffany / Member switch is labelled, remembered, and Member reads only your own records", () => {
  assert.match(html, /data-days-source="tiffany"/);
  assert.match(html, /data-days-source="member"/);
  assert.match(html, /role="group" aria-label="Ladder source"/);
  assert.match(js, /ck\.ladder\.daysSource/);
  assert.match(js, /ladder\/personal\?mode=member-game/);
  const own = js.slice(js.indexOf("async function paintDaysBox"), js.indexOf("for (const tab of daysTabs) tab.addEventListener"));
  assert.doesNotMatch(own, /follow-card|ladder-top-member/, "never another member's history");
});
