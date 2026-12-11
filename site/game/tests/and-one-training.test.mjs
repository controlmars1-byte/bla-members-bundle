import test from "node:test";
import assert from "node:assert/strict";
import { AND_ONE_WINDOW_SECONDS, createAndOneTraining } from "../shared/and-one-training.js";

const start = (tickRate = 60) => createAndOneTraining({ tickRate });
const hit = (id, source = "opponent-bump") => ({ id, kind: "contact", source });
const recover = (id, contactId) => ({ id, kind: "control-restored", contactId });
const trick = (id) => ({ id, kind: "trick-landed" });

test("distinct opponent contact, actual recovery and later trick award exactly once", () => {
  const drill = start();
  assert.equal(drill.step(10, [hit(1)]).phase, "recover");
  assert.equal(drill.step(20, [recover(2, 1)]).phase, "trick");
  assert.deepEqual(drill.step(30, [trick(3)]), {
    phase: "idle", expiresAtTick: null, trainingCount: 1, awards: [{ contactId: 1, trickId: 3, tick: 30 }],
  });
  assert.deepEqual(drill.step(31, [hit(1), recover(2, 1), trick(3), trick(4)]).awards, []);
  assert.equal(drill.view().trainingCount, 1);
});

test("raw controls, lone trick, self/environment hit and unmatched recovery cannot credit", () => {
  const drill = start();
  assert.equal(drill.step(0, [{ id: 1, kind: "jump-pressed" }, trick(2)]).phase, "idle");
  assert.equal(drill.step(1, [hit(3, "wall"), hit(4, "course")]).phase, "idle");
  assert.equal(drill.step(2, [hit(5, "opponent-item")]).phase, "recover");
  assert.equal(drill.step(3, [recover(6, 3), { id: 7, kind: "trick-missed" }]).phase, "recover");
  assert.equal(drill.step(4, [trick(8)]).trainingCount, 0);
});

test("a single tick cannot manufacture the contact/recovery/trick sequence", () => {
  const drill = start();
  assert.equal(drill.step(0, [hit(1), recover(2, 1), trick(3)]).phase, "recover");
  const next = drill.step(10, [recover(4, 1), trick(5)]);
  assert.equal(next.phase, "trick");
  assert.equal(next.trainingCount, 0);
  assert.equal(drill.step(11, [trick(6)]).trainingCount, 1);
});

test("window starts at the hit, expires exactly at the deadline and duplicates can't extend it", () => {
  for (const frequency of [30, 60]) {
    const duration = Math.ceil(frequency * AND_ONE_WINDOW_SECONDS);
    const late = start(frequency);
    assert.equal(late.step(0, [hit(1)]).expiresAtTick, duration);
    assert.equal(late.step(duration - 2, [hit(1), recover(2, 1)]).expiresAtTick, duration);
    assert.equal(late.step(duration, [trick(3)]).trainingCount, 0);
    const onTime = start(frequency);
    onTime.step(0, [hit(1)]);
    onTime.step(1, [recover(2, 1)]);
    assert.equal(onTime.step(duration - 1, [trick(3)]).trainingCount, 1);
  }
});

test("a new hit supersedes the old one even after old control was restored", () => {
  const drill = start();
  drill.step(0, [hit(1)]);
  drill.step(5, [recover(2, 1)]);
  drill.step(10, [hit(3)]);
  assert.equal(drill.step(20, [recover(4, 1), trick(5)]).phase, "recover");
  assert.equal(drill.step(30, [recover(6, 3)]).phase, "trick");
  assert.deepEqual(drill.step(35, [trick(7)]).awards, [{ contactId: 3, trickId: 7, tick: 35 }]);
});

test("new falls, benches or finishes cancel an award even in the same tick", () => {
  for (const kind of ["fall", "bench", "finish"]) {
    const drill = start();
    drill.step(0, [hit(1)]);
    drill.step(5, [recover(2, 1)]);
    const interrupted = drill.step(10, [trick(3), { kind, id: 4 }]);
    assert.equal(interrupted.phase, "idle");
    assert.equal(interrupted.trainingCount, 0);
    assert.equal(drill.step(15, [hit(1), recover(2, 1), trick(5)]).trainingCount, 0);
  }
});

test("one harmless duplicate reset can't cancel a fresh event; separate runs are deterministic", () => {
  function replay() {
    const drill = start();
    drill.step(0, [{ id: 1, kind: "fall" }]);
    drill.step(1, [hit(2)]);
    drill.step(5, [recover(3, 2)]);
    return drill.step(8, [{ id: 1, kind: "fall" }, trick(4)]);
  }
  assert.equal(replay().trainingCount, 1);
  assert.deepEqual(replay(), replay());
  assert.equal(start().view().trainingCount, 0);
  const drill = start();
  drill.step(10);
  assert.throws(() => drill.step(10), RangeError);
  assert.throws(() => drill.step(9), RangeError);
  assert.throws(() => drill.step(11, 4), TypeError);
  assert.throws(() => start(0), RangeError);
});
