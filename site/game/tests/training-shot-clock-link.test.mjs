import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { shotClockReturn } from "../shot-clock-return.js";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [city, drill] = await Promise.all(["kingz-city/index.html", "shot-clock.html"].map(read));

test("the Training Facility has exactly one link to the live Shot Clock drill", () => {
  const training = city.match(/<section id="training"[\s\S]*?<\/section>/)?.[0];
  assert.ok(training);
  const links = Array.from(training.matchAll(/<a [^>]*href="([^"]+)"/g), ([, h]) => h);
  assert.deepEqual(links, ["../starter-training/index.html", "../shot-clock.html?from=training", "../training/crossover/index.html"]);
  assert.equal((city.match(/shot-clock\.html/g) || []).length, 1);
  // Coming-soon cards stay non-interactive.
  assert.doesNotMatch(city.match(/<section class="preview"[\s\S]*?<\/section>/)[0], /shot-clock/);
});

test("the drill returns to the Training Facility only when opened from it", () => {
  assert.deepEqual(shotClockReturn("?from=training"), { href: "./kingz-city/index.html#training", label: "← Back to Training Facility" });
  for (const s of ["", "?from=race", "?from=", "?x=training", "?from=TRAINING"])
    assert.deepEqual(shotClockReturn(s), { href: "./index.html", label: "← Back to Streetball City" });
  assert.match(drill, /<a id="shot-clock-back" href="\.\/index\.html">← Back to Streetball City<\/a>/);
  assert.match(drill, /src="\.\/shot-clock-return\.js"/);
  assert.match(drill, /src="\.\/shot-clock-practice\.js"/);
});

test("the return target exists and is focusable", () => {
  assert.match(city, /<section id="training" tabindex="-1"/);
});
