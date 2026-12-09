import assert from "node:assert/strict";
import test from "node:test";
import { COURSE, FINISH_Z, HALFWAY_CHECKPOINT, obstacleState } from "../../shared/course.js";
import { SIM, PLAYER } from "../../shared/constants.js";
import { NIGHT, coursePaint, paintGeometry } from "../night-court-art.js";

const warmUp = COURSE.find((o) => o.type === "rolling-balls");
const spring = COURSE.find((o) => o.type === "spring-pads");
const tiles = COURSE.find((o) => o.type === "disappearing-tiles");
const clock = COURSE.find((o) => o.type === "shot-clock-platform");
const segments = [[-20, tiles.z], [tiles.z + tiles.rows*tiles.tileSize, spring.z + spring.gapZ],
  [spring.z + spring.gapZ + spring.gapLength, clock.z], [clock.z + clock.length, FINISH_Z + 40]];
const data = coursePaint(segments, { warmUp, spring, finishZ: FINISH_Z, checkpointZ: HALFWAY_CHECKPOINT.ribbonZ, halfWidth: SIM.laneHalfWidth });

test("night-court decals are continuous only on permanent ground, avoiding both ribbons", () => {
  for (const { z0, z1, x0, x1 } of data.marks) {
    assert.ok(segments.some(([a,b]) => z0 > a && z1 < b));
    for (const z of [FINISH_Z, HALFWAY_CHECKPOINT.ribbonZ]) {
      // Outer paint may run the length of a deck but may not overpaint the playable ribbon.
      assert.ok(z1 < z || z0 > z || x0 > SIM.laneHalfWidth || x1 < -SIM.laneHalfWidth);
    }
  }
  assert.ok(data.crowns.includes(7));
  for (const z of data.crowns) assert.ok(segments.some(([a,b]) => z-2 > a && z+2 < b));
});

test("cyan warm-up marks are mirrored and out of collision reach for the whole rolling cycle", () => {
  const cues = data.marks.filter(({ color, z1 }) => color === NIGHT.cyan && z1 < warmUp.z + warmUp.length);
  assert.ok(cues.length > 10);
  for (const cue of cues) {
    assert.ok(cues.some(({ x0, x1, z0, z1 }) => x0 === -cue.x1 && x1 === -cue.x0 && z0 === cue.z0 && z1 === cue.z1));
  }
  const nearX = Math.min(...cues.flatMap(({ x0, x1 }) => [Math.abs(x0), Math.abs(x1)]));
  for (let t = 0; t < 30; t += SIM.dt) {
    for (const b of obstacleState(warmUp, t).balls) {
      assert.ok(nearX > Math.abs(b.x) + b.radius + PLAYER.radius);
    }
  }
});

test("art is one compact upward-facing colored paint batch, not individual props", () => {
  class Geometry {
    attributes = {};
    setAttribute(name, attribute) { this.attributes[name] = attribute; }
  }
  class Attribute {
    constructor(array, size) { this.array = array; this.size = size; }
  }
  class Color {
    set(hex) { [this.r, this.g, this.b] = hex.slice(1).match(/../g).map((v) => parseInt(v, 16)/255); }
  }
  const g = paintGeometry({ BufferGeometry: Geometry, Float32BufferAttribute: Attribute, Color }, data);
  const v = g.attributes.position.array;
  assert.equal(v.length, g.attributes.color.array.length);
  assert.ok(v.length / 9 < 850, "keep paint affordable for phones");
  for (let i = 0; i < v.length; i += 9) {
    const yCross = (v[i+5] - v[i+2])*(v[i+6] - v[i]) - (v[i+3] - v[i])*(v[i+8] - v[i+2]);
    assert.ok(yCross > 0);
  }
});
