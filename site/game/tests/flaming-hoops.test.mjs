import test from "node:test";
import assert from "node:assert/strict";
import { COURSE, HALFWAY_CHECKPOINT, START_SPAWN, obstacleState, resolveObstacles } from "../shared/course.js";
import { flameVolumes } from "../shared/flame-hazards.js";
import { SIM, PLAYER } from "../shared/constants.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";

const hoop = COURSE.find((o) => o.type === "rotating-hoops");
const zero = { x: 0, forward: 0, jump: false, dive: false };
const pose = obstacleState(hoop, 0).hoops[0]; // facing straight on at t=0
const ringEdge = pose.x + pose.radius;
const core = flameVolumes(hoop,obstacleState(hoop,0))[0];

test("the opaque hot rim resets, not a nearby decorative halo", () => {
  const contactEdge = PLAYER.radius + core.tubeRadius;
  const near = Object.assign(makePlayerState("bloop"), { x: ringEdge + contactEdge + 0.06, y: pose.y - PLAYER.radius, z: pose.z, grounded: false });
  assert.deepEqual(resolveObstacles(near, 0), []);
  assert.ok(near.x - PLAYER.radius < pose.x + pose.radius * 1.28, "head overlaps visual flame reach");
  assert.ok(Math.abs(near.y + PLAYER.radius - pose.y) < 0.2, "head is at the flame height");
  assert.deepEqual(stepPlayer(near, zero, 0), []);
  assert.equal(near.falling, false);
  const actual = Object.assign(makePlayerState("bloop"), { x: ringEdge + contactEdge - 0.06, y: pose.y - PLAYER.radius, z: pose.z, grounded: false });
  assert.deepEqual(resolveObstacles(actual, 0), ["hit:hoop"]);
  assert.deepEqual(stepPlayer(actual, zero, 0), ["hit:hoop", "fall"]);
  assert.equal(actual.falling, true);
});

test("a rotated rim registers top, bottom and either edge; the open centre and a plane near-pass stay clear", () => {
  const time = 0.73;
  const {hoops:[h]} = obstacleState(hoop,time);
  const co = Math.cos(h.angle), sn = Math.sin(h.angle);
  const place = (a, up, n = 0) => Object.assign(makePlayerState("bloop"),{
    x:h.x + a*co + n*sn, z:h.z - a*sn + n*co, y:h.y + up - PLAYER.radius, grounded:false,
  });
  for(const [a,up] of [[h.radius,0],[-h.radius,0],[0,h.radius],[0,-h.radius+0.65]]) {
    assert.deepEqual(resolveObstacles(place(a,up),time),["hit:hoop"]);
  }
  const open = place(0,0);
  assert.deepEqual(resolveObstacles(open,time),[]);
  assert.deepEqual(stepPlayer(open,zero,time),[]);
  const tubeDistance = PLAYER.radius + flameVolumes(hoop,obstacleState(hoop,time))[0].tubeRadius;
  assert.deepEqual(resolveObstacles(place(h.radius,0,tubeDistance-0.05),time),["hit:hoop"]);
  assert.deepEqual(resolveObstacles(place(h.radius,0,tubeDistance+0.05),time),[]);
});

for (const [checkpointReached, spawn] of [[false, START_SPAWN], [true, HALFWAY_CHECKPOINT.spawn]]) {
  test("hoop contact uses the BENCHED pipeline and respawns at the " +
    (checkpointReached ? "saved checkpoint" : "starting deck"), () => {
    // Dedicated hazard suite also touches real course hoops on both sides of halfway.
    const p = Object.assign(makePlayerState("bloop"), { x: ringEdge, z: pose.z, checkpointReached, stun: 0.2 });
    const events = stepPlayer(p, zero, 0);
    assert.deepEqual(events, ["hit:hoop", "fall"]);
    assert.equal(p.hits, 1);
    assert.equal(p.falls, 0);
    assert.equal(p.falling, true);
    assert.equal(p.z, pose.z, "no old knockback; retain correct fall view");
    for (let i = 1; !events.includes("respawn") && i < 60; i++) events.push(...stepPlayer(p, zero, i * SIM.dt));
    assert.deepEqual(events, ["hit:hoop", "fall", "respawn"]);
    assert.equal(p.falls, 1);
    assert.equal(p.checkpointReached, checkpointReached);
    assert.deepEqual({ x: p.x, y: p.y, z: p.z }, { x: spawn.x, y: PLAYER.respawnHeight, z: spawn.z });
  });
}
