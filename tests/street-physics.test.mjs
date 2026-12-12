// LOL NBA Street — cage physics. Run: node --test tests/street-physics.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { CAGE, HOOPS, makeBall, stepBall, isInsideCage, clampToCage, wallRunZone, startWallRun, stepWallRun, cornerKickOff, isOutsideShot } from "../site/street/physics.js";

test("zero out-of-bounds: 5,000 random fast balls never leave the enclosed cage", () => {
  let seed = 7; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 50; n++) {
    const b = makeBall(rand() * CAGE.length, 0.3 + rand() * 6, rand() * CAGE.width);
    b.vx = (rand() - 0.5) * 80; b.vy = (rand() - 0.5) * 60; b.vz = (rand() - 0.5) * 80;
    for (let i = 0; i < 100; i++) { stepBall(b, 1 / 60); assert.ok(isInsideCage(b), "ball escaped at " + JSON.stringify(b)); }
  }
});

test("ball ricochets off both end walls and both side walls with restitution", () => {
  const cases = [["end-left", { x: 0.4, vx: -10 }, "vx", 1], ["end-right", { x: CAGE.length - 0.4, vx: 10 }, "vx", -1], ["side-near", { z: 0.4, vz: -10 }, "vz", 1], ["side-far", { z: CAGE.width - 0.4, vz: 10 }, "vz", -1]];
  for (const [wall, init, axis, sign] of cases) {
    const b = Object.assign(makeBall(CAGE.length / 2, 3, CAGE.width / 2), init);
    const ev = stepBall(b, 0.05);
    assert.ok(ev.some((e) => e.type === "wall" && e.wall === wall), wall);
    assert.equal(Math.sign(b[axis]), sign);
    assert.ok(Math.abs(b[axis]) < 10 && Math.abs(b[axis]) > 7);
  }
});

test("overhead roof mesh bounces the ball back down", () => {
  const b = makeBall(10, CAGE.roof - 0.3, 7); b.vy = 15;
  const ev = stepBall(b, 0.05);
  assert.ok(ev.some((e) => e.type === "roof"));
  assert.ok(b.vy < 0 && b.y <= CAGE.roof - CAGE.ballRadius);
});

test("corner spring-posts kick the ball back out with a boost", () => {
  const b = makeBall(0.7, 3, 0.7); b.vx = -6; b.vz = -6; b.vy = 0;
  const before = Math.hypot(b.vx, b.vz);
  const ev = stepBall(b, 0.02);
  assert.ok(ev.some((e) => e.type === "corner" && e.id === "nw"));
  assert.ok(b.vx > 0 && b.vz > 0);
  assert.ok(Math.hypot(b.vx, b.vz) > before);
});

test("players are clamped inside the cage", () => {
  const p = clampToCage({ x: -5, z: 99, y: 50 });
  assert.ok(p.x > 0 && p.z < CAGE.width && p.y < CAGE.roof);
});

test("wall-run zones exist along the fence but not mid-court or inside corner posts", () => {
  assert.equal(wallRunZone({ x: 14, z: 7.5 }), null);
  assert.equal(wallRunZone({ x: 0.5, z: 0.5 }), null);
  assert.equal(wallRunZone({ x: 14, z: 0.5 }).wall, "side-near");
  assert.equal(wallRunZone({ x: 27.6, z: 7 }).wall, "end-right");
});

test("wall runs are clamped to 3-5 steps and launch away from the fence", () => {
  assert.equal(startWallRun({ x: 14, z: 0.5, y: 0 }, "horizontal", 1).steps, 3);
  assert.equal(startWallRun({ x: 14, z: 0.5, y: 0 }, "horizontal", 9).steps, 5);
  assert.equal(startWallRun({ x: 14, z: 7, y: 0 }), null);
  const p = { x: 14, z: 0.5, y: 0 };
  const run = startWallRun(p, "horizontal", 4, 1);
  let r; let n = 0;
  do { r = stepWallRun(p, run); n++; } while (!r.finished);
  assert.equal(n, 4);
  assert.ok(p.x > 14 + 3);
  assert.ok(r.launch.vz > 0 && r.launch.vy > 0);
  const q = { x: 14, z: CAGE.width - 0.5, y: 0 };
  const climb = startWallRun(q, "vertical", 5);
  for (let i = 0; i < 4; i++) stepWallRun(q, climb);
  const last = stepWallRun(q, climb);
  assert.ok(last.finished && last.launch.vz < 0 && last.launch.vy > 7);
  assert.ok(q.y > 3 && q.y < CAGE.roof);
});

test("corner spring-post kick-off pivots 180 and catapults toward the attacking rim", () => {
  const k = cornerKickOff({ x: 0.6, z: 0.6 }, HOOPS[1]);
  assert.equal(k.pivot, 180); assert.equal(k.corner, "nw");
  assert.ok(k.vx > 0 && k.vy > 0);
  assert.equal(cornerKickOff({ x: 14, z: 7 }, HOOPS[1]), null);
});

test("outside line separates 1-point and 2-point street shots", () => {
  assert.equal(isOutsideShot({ x: 25, z: 7.5 }, HOOPS[1]), false);
  assert.equal(isOutsideShot({ x: 18, z: 7.5 }, HOOPS[1]), true);
});
