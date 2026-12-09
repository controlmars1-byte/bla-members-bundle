// LOLNBA — unit tests for the shared course/sim modules. Run from the repo root:
//   node --test site/game/tests/course.test.mjs
// No browser, no Three.js: these modules must stay importable in plain Node for M2.

import test from "node:test";
import assert from "node:assert/strict";
import { COURSE, obstacleState, obstacleLabelAt, groundAt, resolveObstacles, FINISH_Z, DISTRICT_LENGTH, DISTRICT_NAMES } from "../shared/course.js";
import { jumpVelocityAt, makePlayerState, stepPlayer, sanitiseInput } from "../shared/sim.js";
import { SIM, PLAYER, OBSTACLE_TYPES } from "../shared/constants.js";
import { CHARACTERS } from "../shared/characters.js";

test("ten distinct districts each have the eight basketball obstacles in course order", () => {
  const orders = DISTRICT_NAMES.map((_, i) => COURSE.filter(d => Math.floor(d.z / DISTRICT_LENGTH) === i).map(d => d.type));
  assert.equal(new Set(orders.map(o => o.join(","))).size, DISTRICT_NAMES.length);
  for (const types of orders) assert.deepEqual([...types].sort(), [...OBSTACLE_TYPES].sort());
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

test("the opening basketballs speed up in order while both sideline routes stay clear", () => {
  const def = COURSE[0];
  assert.equal(def.type, "rolling-balls");
  assert.equal(obstacleLabelAt(def.z - 5), "WARM-UP · TRY EITHER SIDELINE");
  assert.ok(def.balls[0].speed < def.balls[1].speed && def.balls[1].speed < def.balls[2].speed);
  for (let t = 0; t < 60; t += 0.05) {
    for (const b of obstacleState(def, t).balls) {
      for (const x of [-1, 1].map(side => side * (SIM.laneHalfWidth - 0.4))) {
        assert.ok(Math.abs(x - b.x) > PLAYER.radius + b.radius, "sideline clearance at t=" + t);
      }
    }
  }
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

test("player jumps, lands and advances with deterministic stepping", () => {
  const p = makePlayerState("bloop");
  stepPlayer(p, { x: 0, forward: 1, jump: true, dive: false }, 0);
  assert.ok(p.y >= 0);
  assert.equal(p.grounded, false);

  let t = SIM.dt;
  for (let i = 0; i < 180; i++, t += SIM.dt) stepPlayer(p, { x: 0, forward: 1, jump: false, dive: false }, t);
  assert.ok(p.z > 10, "player advanced down the course");
});

test("ball collision reports genuine contact without applying legacy knockback", () => {
  const def = COURSE.find((d) => d.type === "rolling-balls");
  const ball = obstacleState(def, 0).balls[0];
  const p = makePlayerState("bloop");
  p.x = ball.x; p.z = ball.z; p.y = 0; p.grounded = true;
  const events = resolveObstacles(p, 0);
  assert.deepEqual(events, ["hit:ball"]);
  assert.equal(p.hits, 0);
  assert.equal(p.z, ball.z);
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
  // Stay in the opening run-up: passing straight into the first hazard now resets.
  for (let i = 0; i < 70; i++, t += SIM.dt) stepPlayer(p, { x: 0, forward: 0, jump: false, dive: false }, t);
  assert.ok(p.z > 8, "advanced without pressing forward");
});

function simulateJump(z) {
  const p = makePlayerState("bloop");
  p.z = z;
  p.vz = PLAYER.baseSpeed;
  let apex = 0;
  for (let i = 0; i < 60; i++) {
    const events = stepPlayer(p, { x: 0, forward: 0, jump: i === 0, dive: false }, i * SIM.dt);
    apex = Math.max(apex, p.y);
    assert.equal(p.falling, false, "jump fell at z=" + p.z);
    if (events.includes("land")) return { apex, z: p.z };
  }
  assert.fail("jump did not land");
}

test("normal forward pace is triple, with controllable strafe and bounded dive", () => {
  const p = makePlayerState("bloop");
  for (let i = 0; i < 60; i++) stepPlayer(p, { x: 1, forward: 0, jump: false, dive: false }, i * SIM.dt);
  assert.ok(Math.abs(p.vz / 9.7 - 3) < 1e-10);
  assert.equal(p.vx, 12);
  assert.ok(p.z > 23 && p.z < 25);
  stepPlayer(p, { x: 0, forward: 0, jump: false, dive: true }, 1);
  assert.ok(p.vz > PLAYER.baseSpeed);
  assert.equal(PLAYER.diveSpeed, 33);
  assert.equal(PLAYER.springPadForwardSpeed, PLAYER.baseSpeed);
});

test("jumps start high and ease down continuously and safely toward the finish", () => {
  const [early, middle, late] = [0, FINISH_Z / 2 - 30, FINISH_Z - 33].map(z => simulateJump(z).apex);
  assert.ok(early > 2.5 && early < 2.7, "early apex");
  assert.ok(middle > 2 && middle < 2.2, "middle apex");
  assert.ok(late > 1.5 && late < 1.7, "late apex");
  for (let z = 1; z <= FINISH_Z; z++) assert.ok(jumpVelocityAt(z) < jumpVelocityAt(z - 1));
  assert.equal(jumpVelocityAt(-1), jumpVelocityAt(0));
  assert.equal(jumpVelocityAt(FINISH_Z + 1), jumpVelocityAt(FINISH_Z));
});

test("the centre jump can still clear the spring-pad gap", () => {
  const spring = COURSE.find(d => d.type === "spring-pads");
  const gapStart = spring.z + spring.gapZ;
  assert.ok(simulateJump(gapStart - 0.4).z > gapStart + spring.gapLength);
});

test("legal sideline, dives and permanent-bridge route finishes the full 3.84 km without contact", () => {
  const p = makePlayerState("bloop");
  let finishes = 0, checkpoints = 0, rockets = 0;
  for (let i = 0; i * SIM.dt < SIM.raceLimit && !p.finished; i++) {
    const spring = COURSE.find(o => o.type === "spring-pads" && p.z >= o.z - 18 && p.z < o.z + o.gapZ);
    const x = Math.abs(p.x + 11.65) < 0.13 ? 0 : Math.sign(-11.65 - p.x);
    const jump = !!spring && p.grounded && p.z >= spring.z - 3;
    const dive = p.grounded && !spring && p.diveCd < 0.01 && i % 5 === 1;
    const events = stepPlayer(p, { x, forward: 0, jump, dive }, i * SIM.dt);
    finishes += events.filter(e => e === "finish").length;
    checkpoints += events.filter(e => e === "checkpoint").length;
    rockets += events.filter(e => e === "rocket").length;
  }
  assert.equal(finishes, 1);
  assert.equal(checkpoints, 1);
  assert.equal(rockets, 0);
  assert.equal(p.z, FINISH_Z);
  assert.equal(p.hits, 0);
  assert.equal(p.falls, 0);
  assert.ok(p.finishTime >= 120 && p.finishTime <= 150, `finish time ${p.finishTime}`);
});
