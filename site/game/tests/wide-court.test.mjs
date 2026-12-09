import test from "node:test";
import assert from "node:assert/strict";
import { PLAYER, SIM } from "../shared/constants.js";
import { COURSE, groundAt, obstacleState, isSafeRespawnPoint } from "../shared/course.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";

test("players can steer into two new outside lanes on each side", () => {
  assert.equal(SIM.laneHalfWidth * 2, 24);
  for (const direction of [-1, 1]) {
    const p = makePlayerState("bloop");
    for (let i = 0; i < 150; i++) stepPlayer(p, { x: direction }, i * SIM.dt);
    assert.equal(p.x, direction * SIM.laneHalfWidth);
    for (const x of [7.5, 10.5]) assert.ok(isSafeRespawnPoint({ x: direction * x, z: 0 }));
    assert.ok(!groundAt(direction * 13, 0, 0));
  }
});

test("the full tile crossing is playable and the original middle cadence holds", () => {
  const tiles = COURSE.find(o => o.type === "disappearing-tiles");
  const original = { ...tiles, cols: 4, lavaCells: [], stableRightApproach: false };
  assert.equal(tiles.cols * tiles.tileSize, SIM.laneHalfWidth * 2);
  for (let i = 0; i < 150; i++) {
    const t = i * SIM.dt;
    const state = obstacleState(tiles, t).tiles;
    assert.deepEqual(state.filter(a => Math.abs(a.x) < 6), obstacleState(original, t).tiles);
    for (const side of [-1, 1]) {
      const outer = state.find(a => a.x === side * 10.5 && a.z === tiles.z + 7.5);
      assert.equal(groundAt(side * SIM.laneHalfWidth, outer.z, t), outer.visible);
    }
  }
});

test("wider spring and shot-clock approaches still have real gaps and drop timing", () => {
  const spring = COURSE.find(o => o.type === "spring-pads");
  const platform = COURSE.find(o => o.type === "shot-clock-platform");
  for (const side of [-1, 1]) {
    const p = makePlayerState("bloop");
    const pad = spring.pads.find(a => a.x === side * 8);
    Object.assign(p, { x: pad.x, z: spring.z + pad.zOff - pad.radius - 0.06, vz: PLAYER.baseSpeed });
    const events = stepPlayer(p, { x: 0 }, 0);
    assert.ok(events.includes("spring"));
    for (let i = 1; i <= 90 && p.z < spring.z + spring.gapZ + spring.gapLength; i++)
      assert.ok(!stepPlayer(p, { x: 0 }, i * SIM.dt).includes("fall"));
    assert.ok(p.z > spring.z + spring.gapZ + spring.gapLength);
    assert.equal(groundAt(side * 8, platform.z + 10, 0), true);
    assert.equal(groundAt(side * 8, platform.z + 10, platform.cycle - 1), false);
    assert.equal(groundAt(side * 9, platform.z + 10, 0), false);
    assert.equal(groundAt(side * 11, platform.z + 10, platform.cycle - 1), true);
  }
});

test("each relocated sneaker cannon can still reach the other side of the wide court", () => {
  const def = COURSE.find(o => o.type === "sneaker-cannon");
  for (const [i, cannon] of def.cannons.entries()) {
    const flight = Math.abs(cannon.x) * 2 / cannon.speed;
    assert.ok(flight < cannon.interval);
    const shot = obstacleState(def, flight - cannon.phase - 0.03).shots[i];
    assert.ok(shot.active);
    assert.ok(Math.sign(cannon.x) * shot.x < -SIM.laneHalfWidth);
  }
});
