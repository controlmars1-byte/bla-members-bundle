import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [city, drill, shotClock] = await Promise.all(["kingz-city/index.html", "training/crossover/index.html", "shot-clock.html"].map(read));

test("the Training Facility opens the Crossover Combo drill by its explicit HTML route", () => {
  const training = city.match(/<section id="training"[\s\S]*?<\/section>/)[0];
  assert.match(training, /<a id="training-crossover" href="\.\.\/training\/crossover\/index\.html">Crossover Combo Drill /);
  assert.equal((city.match(/training\/crossover/g) || []).length, 1);
  assert.match(training, /separate from the Shot Clock crossover style/);
});

test("the drill returns to the Training Facility and stays practice-only", () => {
  assert.match(drill, /<a id="crossover-back" class="back" href="\.\.\/\.\.\/kingz-city\/index\.html#training">← Back to Training Facility<\/a>/);
  assert.equal((drill.match(/<a /g) || []).length, 1);
  assert.match(drill, /Practice only\./);
  assert.doesNotMatch(drill, /coins|reward|leaderboard/i);
});

test("the live Shot Clock crossover scoring style is untouched", () => {
  assert.match(shotClock, /<option value="crossover">Crossover · Difficulty 3<\/option>/);
  assert.doesNotMatch(shotClock, /training\/crossover/);
});
