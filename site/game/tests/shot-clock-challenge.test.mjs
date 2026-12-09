import test from "node:test";
import assert from "node:assert/strict";
import { makeShotClock, SHOT_CLOCK_TICKS, SHOT_SETTLE_TICKS } from "../shared/shot-clock-challenge.js";

test("start and restart at 24 seconds; reject stale events", () => {
  const {clock, adjudicator} = makeShotClock();
  assert.deepEqual(clock.getSnapshot(), {phase:"ready",generation:0,goal:3,made:0,remainingTicks:1440,pending:0});
  const run = clock.start(100);
  assert.equal(adjudicator.onRelease(run, "made", 101), true);
  assert.equal(adjudicator.onVerifiedResult(run, "made", 110, true), true);
  assert.equal(adjudicator.onRelease(run, "pending", 112), true);
  assert.equal(clock.getSnapshot().remainingTicks, 1428);
  const next = clock.start(120);
  assert.notEqual(next, run);
  assert.equal(adjudicator.onVerifiedResult(run, "pending", 121, true), false);
  assert.equal(adjudicator.onRelease(run, "stale", 121), false);
  assert.deepEqual(clock.getSnapshot(), {phase:"active",generation:next,goal:3,made:0,remainingTicks:1440,pending:0});
  assert.equal(clock.start(119), null);
});

test("only registered verified makes advance; misses and duplicate results do not", () => {
  const {clock, adjudicator} = makeShotClock({goal:2});
  const run = clock.start(0);
  assert.equal(adjudicator.onVerifiedResult(run, "unknown", 1, true), false);
  assert.equal(adjudicator.onRelease(run, "a", 1), true);
  assert.equal(adjudicator.onRelease(run, "a", 2), false);
  assert.equal(adjudicator.onVerifiedResult(run, "a", 2, false), true);
  assert.equal(adjudicator.onVerifiedResult(run, "a", 3, true), false);
  assert.equal(adjudicator.onRelease(run, "a", 3), false);
  assert.equal(clock.getSnapshot().made, 0);
  assert.equal(adjudicator.onRelease(run, "b", 3), true);
  assert.equal(adjudicator.onVerifiedResult(run, "b", 4, "made"), false);
  assert.equal(adjudicator.onVerifiedResult(run, "b", 4, true), true);
  assert.equal(adjudicator.onRelease(run, "c", 5), true);
  assert.equal(adjudicator.onVerifiedResult(run, "c", 6, true), true);
  assert.equal(adjudicator.onRelease(run, "after", 7), false);
  assert.equal(clock.onVerifiedResult, undefined);
  clock.advance(1000);
  assert.deepEqual(clock.getSnapshot(), {phase:"passed",generation:run,goal:2,made:2,remainingTicks:1434,pending:0});
});

test("no pending shot expires at exactly 24 seconds; releases at the buzzer are late", () => {
  const {clock, adjudicator} = makeShotClock();
  const run = clock.start(100);
  assert.equal(clock.advance(100 + SHOT_CLOCK_TICKS - 1), true);
  assert.equal(clock.getSnapshot().remainingTicks, 1);
  assert.equal(adjudicator.onRelease(run, "late", 100 + SHOT_CLOCK_TICKS), false);
  assert.equal(clock.getSnapshot().phase, "expired");
  assert.equal(clock.getSnapshot().remainingTicks, 0);
});

test("pre-buzzer shots may settle at the inclusive grace boundary but not after", () => {
  for (const delay of [0, SHOT_SETTLE_TICKS, SHOT_SETTLE_TICKS + 1]) {
    const {clock, adjudicator} = makeShotClock({goal:1});
    const run = clock.start(0);
    assert.equal(adjudicator.onRelease(run, "fly", SHOT_CLOCK_TICKS - 1), true);
    assert.equal(clock.advance(SHOT_CLOCK_TICKS), true);
    assert.equal(clock.getSnapshot().phase, "buzzer");
    assert.equal(adjudicator.onRelease(run, "late", SHOT_CLOCK_TICKS + delay), false);
    const accepted = delay <= SHOT_SETTLE_TICKS;
    assert.equal(adjudicator.onVerifiedResult(run, "fly", SHOT_CLOCK_TICKS + delay, true), accepted);
    assert.equal(clock.getSnapshot().phase, accepted ? "passed" : "expired");
    assert.equal(clock.getSnapshot().pending, 0);
  }
});

test("missing the final pending shot during grace expires immediately", () => {
  const {clock, adjudicator} = makeShotClock();
  const run = clock.start(0);
  assert.equal(adjudicator.onRelease(run, "fly", SHOT_CLOCK_TICKS - 1), true);
  assert.equal(adjudicator.onVerifiedResult(run, "fly", SHOT_CLOCK_TICKS + 1, false), true);
  assert.equal(clock.getSnapshot().phase, "expired");
  assert.equal(clock.getSnapshot().made, 0);
});

test("out-of-order ticks are ignored, pending shots are bounded, snapshots immutable", () => {
  const {clock, adjudicator} = makeShotClock();
  const run = clock.start(5);
  for (let i = 0; i < 16; i++) assert.equal(adjudicator.onRelease(run, "release-" + i, 6), true);
  assert.equal(adjudicator.onRelease(run, "saturated", 6), false);
  assert.equal(adjudicator.onVerifiedResult(run, "release-0", 5, true), false);
  assert.equal(clock.advance(NaN), false);
  assert.equal(clock.getSnapshot().pending, 16);
  assert.equal(Object.isFrozen(clock.getSnapshot()), true);
  assert.throws(() => makeShotClock({goal:0}), RangeError);
});

test("instances are deterministic and maintain no personal-best or reward state", () => {
  function play() {
    const {clock, adjudicator} = makeShotClock();
    const run = clock.start(200);
    adjudicator.onRelease(run, "ball", 201);
    adjudicator.onVerifiedResult(run, "ball", 301, true);
    clock.advance(200 + SHOT_CLOCK_TICKS + SHOT_SETTLE_TICKS + 1);
    return clock.getSnapshot();
  }
  assert.deepEqual(play(), play());
  assert.deepEqual(Object.keys(play()).sort(), ["generation","goal","made","pending","phase","remainingTicks"]);
});
