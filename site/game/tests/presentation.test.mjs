import test from "node:test";
import assert from "node:assert/strict";
import { makeRacePresentation, recordRacePresentationEvent, ribbonPose, deathPose } from "../presentation.js";

test("checkpoint presentation splits once, hides the ribbon, and resets on replay", () => {
  const view = makeRacePresentation();
  assert.deepEqual(ribbonPose(view, 12, false), { visible: true, spread: 0, drop: 0, tilt: 0 });
  recordRacePresentationEvent(view, "checkpoint", 12);
  const motion = ribbonPose(view, 12.24, false);
  assert.ok(motion.visible && motion.spread > 0 && motion.drop > 0 && motion.tilt > 0);
  recordRacePresentationEvent(view, "checkpoint", 12.45);
  assert.deepEqual(ribbonPose(view, 12.5, false), { visible: false });
  assert.deepEqual(ribbonPose(makeRacePresentation(), 0, false), { visible: true, spread: 0, drop: 0, tilt: 0 });
});

test("reduced motion removes the checkpoint ribbon without animating", () => {
  const view = makeRacePresentation();
  recordRacePresentationEvent(view, "checkpoint", 0);
  assert.deepEqual(ribbonPose(view, 0, true), { visible: false });
});

test("BENCHED shows the fall, covers the safe respawn, then reveals play", () => {
  const view = makeRacePresentation();
  assert.deepEqual(deathPose(view, 0, false), { phase: "hidden", opacity: 0 });
  assert.equal(recordRacePresentationEvent(view, "fall", 4), false);
  assert.deepEqual(deathPose(view, 4.5, false), { phase: "falling", opacity: 1 });
  assert.equal(recordRacePresentationEvent(view, "respawn", 4.7), true, "camera snaps on covered frame");
  assert.deepEqual(deathPose(view, 4.7, false), { phase: "recovering", opacity: 1 });
  assert.deepEqual(deathPose(view, 4.85, false), { phase: "recovering", opacity: 1 });
  const reveal = deathPose(view, 5, false);
  assert.equal(reveal.phase, "revealing");
  assert.ok(reveal.opacity > 0 && reveal.opacity < 1);
  assert.deepEqual(deathPose(view, 5.1, false), { phase: "hidden", opacity: 0 });
});

test("reduced motion has a static BENCHED hold and no reveal animation", () => {
  const view = makeRacePresentation();
  recordRacePresentationEvent(view, "fall", 4);
  recordRacePresentationEvent(view, "respawn", 5);
  assert.deepEqual(deathPose(view, 5.1, true), { phase: "recovering", opacity: 1 });
  assert.deepEqual(deathPose(view, 5.25, true), { phase: "hidden", opacity: 0 });
});

test("a new fall is independent, finish clears the cover, and effects do not touch simulation", () => {
  const view = makeRacePresentation();
  assert.equal(recordRacePresentationEvent(view, "respawn", 0), false);
  recordRacePresentationEvent(view, "checkpoint", 1);
  recordRacePresentationEvent(view, "fall", 2);
  recordRacePresentationEvent(view, "respawn", 2.7);
  recordRacePresentationEvent(view, "fall", 3);
  assert.deepEqual(deathPose(view, 3.5, false), { phase: "falling", opacity: 1 });
  recordRacePresentationEvent(view, "finish", 4);
  assert.deepEqual(deathPose(view, 4, false), { phase: "hidden", opacity: 0 });
  assert.deepEqual(ribbonPose(view, 4, false), { visible: false });
});
