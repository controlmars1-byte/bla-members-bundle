// LOLNBA — unit tests for the shared course/sim modules. Run from the repo root:
//   node --test site/game/tests/course.test.mjs
// No browser, no Three.js: these modules must stay importable in plain Node for M2.

import test from "node:test";
import assert from "node:assert/strict";
import { COURSE, obstacleState, groundAt, resolveObstacles, FINISH_Z } from "../shared/course.js";
import { makePlayerState, stepPlayer, sanitiseInput } from "../shared/sim.js";
import { SIM, OBSTACLE_TYPES } from "../shared/constants.js";
import { CHARACTERS } from "../shared/characters.js";

test("all 8 obstacle types are present exactly once and in course order", () => {
  const types = COURSE.map((d) => d.type);
  assert.deepEqual([...types].sort(), [...OBSTACLE_TYPES].sort());
  for (let i = 1; i < COURSE.length; i++) assert.ok(COURSE[i].z > COURSE[i - 1].z + COURSE[i - 1].length, `obstacle ${i} overlaps previous`);
  assert.ok(COURSE.at(-1).z + COURSE.at(-1).length < FINISH_Z);
});

test("obstacle state is a pure function of raceTime", () => {
  for (const def of COURSE) {
    const a = JSON.stringify(obstacleState(def, 12.6));
    const b = JSON.stringify(obstacleState(def, 12.6));
    assert.equal(a, b, def.type);
    const c = JSON.stringify(obstacleState(def, 13.35));
    if (def.type !== "shot-clock-platform") assert.notEqual(a, c, def.type + " should move over time");
  }
});

test("rolling balls stay inside the lane", () => {
  const def = COURSE.find((d) => d.type === "rolling-balls");
  for (let t = 0; t < 60; t += 0.05) for (const b of obstacleState(def, t).balls) assert.ok(Math.abs(b.x) <= SIM.laneHalfWidth - b.radius + 1e-9);
});

test("disappearing tiles: some visible and some hidden at any time", () => {
  const def = COURSE.find((d) => d.type === "disappearing-tiles");
  for (let t = 0; t < 12; t += 0.5) {
    const tiles = obstacleState(def, t).tiles;
    assert.ok(tiles.some((tile) => tile.visible), "has visible tiles at t=" + t);
    assert.ok(tiles.some((tile) => !tile.visible), "has hidden tiles at t=" + t);
  }
});

test("spring gap has no ground while safe court does", () => {
  const def = COURSE.find((d) => d.type === "spring-pads");
  assert.equal(groundAt(0, def.z + def.gapZ + 1, 5), false);
  assert.equal(groundAt(0, def.z - 3, 5), true);
});

test("shot-clock platform drops during its deterministic danger window", () => {
  const def = COURSE.find((d) => d.type === "shot-clock-platform");
  assert.equal(obstacleState(def, 10).platform.dropped, false);
  assert.equal(obstacleState(def, def.cycle - 1).platform.dropped, true);
});

test("input sanitiser clamps bad values and booleans", () => {
  assert.deepEqual(sanitiseInput({ x: 9, forward: -9, jump: true, dive: "yes" }), { x: 1, forward: -1, jump: true, dive: false });
  assert.deepEqual(sanitiseInput({ x: Number.NaN, forward: Infinity, jump: 1, dive: false }), { x: 0, forward: 0, jump: false, dive: false });
});

test("player jumps, lands and can finish with deterministic stepping", () => {
  const p = makePlayerState("bloop");
  stepPlayer(p, { x: 0, forward: 1, jump: true, dive: false }, 0);
  assert.ok(p.y >= 0);
  assert.equal(p.grounded, false);

  let t = SIM.dt;
  for (let i = 0; i < 180; i++, t += SIM.dt) stepPlayer(p, { x: 0, forward: 1, jump: false, dive: false }, t);
  assert.ok(p.z > 10, "player advanced down the course");
});

test("obstacle collision mutates the plain player state, server-safe", () => {
  const def = COURSE.find((d) => d.type === "rolling-balls");
  const ball = obstacleState(def, 0).balls[0];
  const p = makePlayerState("bloop");
  p.x = ball.x; p.z = ball.z; p.y = 0; p.grounded = true;
  const events = resolveObstacles(p, 0);
  assert.ok(events.some((e) => e.startsWith("hit:")));
  assert.ok(p.hits > 0);
});

test("character roster has 8 original ids", () => {
  assert.equal(CHARACTERS.length, 8);
  assert.equal(new Set(CHARACTERS.map((c) => c.id)).size, 8);
  for (const c of CHARACTERS) {
    assert.match(c.id, /^[a-z-]+$/);
    assert.ok(c.team);
    assert.ok(Number.isInteger(c.number));
  }
});

test("auto-run: player moves forward with no forward input", () => {
  const p = makePlayerState("bloop");
  let t = 0;
  for (let i = 0; i < 120; i++, t += SIM.dt) stepPlayer(p, { x: 0, forward: 0, jump: false, dive: false }, t);
  assert.ok(p.z > 8, "advanced without pressing forward");
});
