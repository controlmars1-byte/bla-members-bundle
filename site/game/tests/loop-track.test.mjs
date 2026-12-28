import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { LOOP_LENGTH, bendPoint, loopBend, loopTable, loopYaw } from "../graphics/loop-track.js";
import { SIM } from "../shared/constants.js";

const at = (z, x = 0) => bendPoint({ x, y: 0, z }, {});
test("the lap is one closed circle of bends that ends where it starts", () => {
  assert.equal(LOOP_LENGTH, SIM.courseLength);
  const a = at(0), b = at(LOOP_LENGTH - 0.001);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.5);
  assert.ok(Math.abs(loopYaw(LOOP_LENGTH) - loopYaw(0) - Math.PI * 2) < 1e-9);
});
test("it bends both ways, never tighter than the city beside it needs", () => {
  let left = 0, right = 0;
  for (let z = 0; z < LOOP_LENGTH; z += 4) { left = Math.max(left, loopBend(z)); right = Math.min(right, loopBend(z)); }
  assert.ok(left > 1 / 140 && right < -1 / 220, `${1 / left} ${1 / right}`);
  assert.ok(1 / left > 90 && -1 / right > 90);
});
test("distances survive the bend, so nothing on the court looks stretched", () => {
  for (let z = 0; z < LOOP_LENGTH; z += 37) {
    const a = at(z), b = at(z + 2), side = at(z, 12);
    assert.ok(Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - 2) < 0.02);
    assert.ok(Math.abs(Math.hypot(side.x - a.x, side.z - a.z) - 12) < 0.02);
  }
  const start = at(0, 3); assert.ok(Math.abs(start.x - 3) < 1e-6 && Math.abs(start.z) < 1e-6);
});
test("different parts of the lap never run through each other", () => {
  const t = loopTable();
  for (let i = 0; i < t.length / 4; i += 20) for (let j = i + 150; j < t.length / 4; j += 20) {
    if (i + t.length / 4 - j < 150) continue;
    assert.ok(Math.hypot(t[i * 4] - t[j * 4], t[i * 4 + 1] - t[j * 4 + 1]) > 110, `${i * 2} ${j * 2}`);
  }
});
test("only drawing knows about the loop: the shared race rules never import it", () => {
  for (const f of ["sim.js", "course.js", "race-ghost.js", "race-playback.js"]) assert.doesNotMatch(readFileSync(new URL("../shared/" + f, import.meta.url), "utf8"), /loop-track/);
});
