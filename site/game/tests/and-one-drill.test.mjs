import assert from "node:assert/strict";
import test from "node:test";
import { createAndOneDrill, DRILL } from "../training/and-one/drill.js";

const stepFor = (drill, n, input) => {
  for (let i = 0; i < n; i += 1) drill.step(input);
  return drill.view();
};

function settle(drill) {
  stepFor(drill, DRILL.bumpAt);
  assert.equal(drill.view().phase, "recover");
  for (let i = 0; i < 40 && drill.view().phase === "recover"; i += 1) drill.step({ axis: 1 });
  assert.equal(drill.view().phase, "release");
}

test("real overlap, controlled recovery, timed release and valid landing credit once", () => {
  const drill = createAndOneDrill();
  settle(drill);
  assert.ok(drill.view().inLane);
  stepFor(drill, DRILL.releaseFrom);
  assert.equal(drill.step({ trick: true }).phase, "airborne");
  assert.equal(stepFor(drill, 10).count, 0);
  assert.ok(drill.view().jumpHeight > 0);
  const land = stepFor(drill, DRILL.airtime);
  assert.equal(land.phase, "complete");
  assert.equal(land.count, 1);
  assert.ok(land.awardedAt > DRILL.bumpAt);
  assert.deepEqual(stepFor(drill, 200, { trick: true }), land);
});

test("steering out of the overlap avoids the bump and cannot award", () => {
  const drill = createAndOneDrill();
  const miss = stepFor(drill, DRILL.bumpAt + 30, { axis: 1, trick: true });
  assert.equal(miss.reason, "missed-bump");
  assert.equal(miss.count, 0);
});

test("no steering gives no recovery; holding Trick does not score by itself", () => {
  const drill = createAndOneDrill();
  const idle = stepFor(drill, 400, { axis: 0, trick: true });
  assert.equal(idle.reason, "late");
  assert.equal(idle.count, 0);

  const held = createAndOneDrill();
  stepFor(held, DRILL.bumpAt, { trick: true });
  const failed = stepFor(held, 100, { axis: 1, trick: true });
  assert.equal(failed.reason, "mistimed");
  assert.equal(failed.count, 0);
});

test("starting before the release zone and missing it both give no reward", () => {
  const early = createAndOneDrill();
  settle(early);
  assert.equal(early.step({ trick: true }).reason, "mistimed");
  const late = createAndOneDrill();
  settle(late);
  assert.equal(stepFor(late, DRILL.releaseUntil + 1).reason, "mistimed");
  assert.equal(late.view().count, 0);
});

test("a correctly timed launch can still fail if the player leaves the recovery lane", () => {
  const drill = createAndOneDrill();
  settle(drill);
  stepFor(drill, DRILL.releaseFrom);
  drill.step({ trick: true });
  const miss = stepFor(drill, DRILL.airtime, { axis: -1 });
  assert.equal(miss.phase, "retry");
  assert.equal(miss.reason, "bad-landing");
  assert.equal(miss.count, 0);
});
