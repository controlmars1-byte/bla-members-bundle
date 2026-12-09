import test from "node:test";
import assert from "node:assert/strict";
import { COURSE, groundAt, obstacleState } from "../shared/course.js";
import { SIM, PLAYER } from "../shared/constants.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";

const [first, ...later] = COURSE.filter(o => o.type === "disappearing-tiles");
const input = { x: 0, forward: 0, jump: false, dive: false };
const duration = o => o.rows * o.tileSize;
const doCross = (def, x, time) => {
  const p = Object.assign(makePlayerState("bloop"), { x, z: def.z - 0.5, vz: PLAYER.baseSpeed });
  const events = [];
  for (let i = 0; i < 90 && p.z <= def.z + duration(def); i++) {
    events.push(...stepPlayer(p, input, time + i * SIM.dt));
  }
  return { p, events };
};

test("the first Disappearing Tiles crossing has a permanent 3m center strip and the original right strip", () => {
  assert.equal(first.centerSafeWidth, 3);
  assert.equal(first.label, "DISAPPEARING TILES · CENTER OR RIGHT");
  for (const x of [-1.49, 0, 1.49, -10.5]) {
    for (let i = 0; i < 40; i++) {
      const { p, events } = doCross(first, x, i * first.period / 40);
      assert.ok(p.z > first.z + duration(first));
      assert.deepEqual(events, []);
      assert.equal(p.falls, 0);
    }
  }
});

test("later Disappearing Tiles crossings retain one permanent right strip and timed center holes", () => {
  assert.equal(later.length, 9);
  for (const def of later) {
    assert.equal(def.centerSafeWidth, undefined);
    assert.equal(def.label, "DISAPPEARING TILES · CROSS RIGHT");
    assert.ok(Array.from({ length: 20 }, (_, i) => i * def.period / 20).some(t => !groundAt(0, def.z + 1.5, t)));
    assert.equal(doCross(def, -10.5, 0).p.falls, 0);
  }
});

test("the first left lava cells still reset and nearby temporary tiles still disappear", () => {
  assert.deepEqual(obstacleState(first, 0).tiles.flatMap((t, i) => t.lava ? [i] : []), [7, 15]);
  assert.ok(doCross(first, 10.5, 0).events.includes("fall"));
  for (const x of [-1.6, 1.6]) {
    assert.ok(Array.from({ length: 20 }, (_, i) => i * first.period / 20).some(t => !groundAt(x, first.z + 1.5, t)));
  }
});
