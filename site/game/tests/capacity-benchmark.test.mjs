import assert from "node:assert/strict";
import test from "node:test";
import { benchTicks, percentiles } from "../tournament/bench/capacity.mjs";

test("percentiles are nearest-rank, report cardinality and do not mutate input", () => {
  const series = [19, 0, 12, 5, 9];
  assert.deepEqual(percentiles(series), { n: 5, p50: 9, p95: 19, max: 19 });
  assert.deepEqual(series, [19, 0, 12, 5, 9]);
  assert.throws(() => percentiles([]));
  assert.throws(() => percentiles([1, Infinity]));
});

test("fixed-clock capacity smoke consumes and agrees on all synthetic client states", () => {
  for (const [humans, minions] of [[2, 49], [8, 43]]) {
    const result = benchTicks(humans);
    assert.equal(result.humans, humans);
    assert.equal(result.minions, minions);
    assert.equal(result.tickMs.n, 360);
    assert(result.farthestHuman > 2 && result.farthestMinion > 2);
  }
  // No CPU timing threshold in CI: environment load and JIT affect timings.
  assert.throws(() => benchTicks(80), /only supports 2 or 8/);
});