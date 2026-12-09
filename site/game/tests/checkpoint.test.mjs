import test from "node:test";
import assert from "node:assert/strict";
import { COURSE, FINISH_Z, HALFWAY_CHECKPOINT, START_SPAWN, groundAt, isSafeRespawnPoint, resolveObstacles } from "../shared/course.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";
import { PLAYER, SIM } from "../shared/constants.js";

const IDLE = { x: 0, forward: 0, jump: false, dive: false };
const C = HALFWAY_CHECKPOINT;

function reachRibbon(p, t = 0) {
  Object.assign(p, { z: C.ribbonZ - 0.03, y: 0, vx: 0, vy: 0, vz: PLAYER.baseSpeed, grounded: true, falling: false });
  return stepPlayer(p, IDLE, t);
}

function drop(p, z, x, t) {
  Object.assign(p, { z, x, y: 0, vz: 0, vx: 0, vy: 0, grounded: true, falling: false });
  const start = stepPlayer(p, IDLE, t);
  assert.ok(start.includes("fall"), "fixture must cause a real fall");
  let respawnCount = 0;
  for (let i = 1; i <= 100 && respawnCount === 0; i++) {
    const events = stepPlayer(p, IDLE, t + i * SIM.dt);
    respawnCount += events.filter(e => e === "respawn").length;
  }
  assert.equal(respawnCount, 1);
}

test("checkpoint ribbon sits near halfway on the permanent, hazard-free landing deck", () => {
  assert.ok(Math.abs(C.ribbonZ - FINISH_Z / 2) <= 6);
  assert.ok(C.spawn.z < C.ribbonZ);
  assert.equal(Object.isFrozen(C), true);
  assert.equal(Object.isFrozen(C.spawn), true);
  for (const site of [START_SPAWN, C.spawn, { x: 0, z: C.ribbonZ }]) {
    assert.ok(isSafeRespawnPoint(site), "all static spawn/ribbon positions clear hazard sweeps");
    for (let t = 0; t <= SIM.raceLimit; t += SIM.dt) {
      assert.equal(groundAt(site.x, site.z, t), true);
      const p = makePlayerState("bloop");
      Object.assign(p, site);
      assert.deepEqual(resolveObstacles(p, t), []);
    }
  }
});

test("spawn validation rejects water, timed ground (even when visible), and hazard volumes", () => {
  const tile = COURSE.find(o => o.type === "disappearing-tiles");
  const spring = COURSE.find(o => o.type === "spring-pads");
  const clock = COURSE.find(o => o.type === "shot-clock-platform");
  const net = COURSE.find(o => o.type === "swinging-nets");
  for (const site of [
    { x: 0, z: spring.z + spring.gapZ + 1 },
    { x: -4.5, z: tile.z + 1 },
    { x: 0, z: clock.z + 1 },
    { x: 0, z: net.z },
    { x: SIM.laneHalfWidth, z: C.spawn.z },
  ]) assert.equal(isSafeRespawnPoint(site), false);
  assert.ok(groundAt(-4.5, tile.z + 1, 0), "tile is visible at time zero but still unsafe for respawn");
  assert.equal(isSafeRespawnPoint(C.spawn, [...COURSE, { type: "fire", z: C.spawn.z - 1, length: 3 }]), false);
  assert.equal(isSafeRespawnPoint(C.spawn, [...COURSE, { type: "fire", z: C.spawn.z + 4, length: 1 }]), false);
});

test("running or jumping through the ribbon saves once; proximity and falling do not", () => {
  const p = makePlayerState("bloop");
  p.z = C.ribbonZ - 1;
  assert.ok(!stepPlayer(p, IDLE, 0).includes("checkpoint"));
  assert.equal(p.checkpointReached, false);
  Object.assign(p, { z: C.ribbonZ - 0.04, y: 1.2, vz: PLAYER.baseSpeed, grounded: false, falling: true });
  assert.ok(!stepPlayer(p, IDLE, SIM.dt).includes("checkpoint"));
  assert.equal(p.checkpointReached, false);
  Object.assign(p, { z: C.ribbonZ - 0.04, y: 1.2, vz: PLAYER.baseSpeed, grounded: false, falling: false });
  assert.ok(stepPlayer(p, IDLE, SIM.dt * 2).includes("checkpoint"));
  assert.equal(p.checkpointReached, true);
  assert.ok(!reachRibbon(p, SIM.dt * 3).includes("checkpoint"));
  assert.equal(makePlayerState("bloop").checkpointReached, false);
});

test("falling into the spring gap or a missing tile before the ribbon returns to the start", () => {
  const p = makePlayerState("bloop");
  const spring = COURSE.find(o => o.type === "spring-pads");
  drop(p, spring.z + spring.gapZ + 2, 0, 4.1);
  assert.deepEqual({ x: p.x, z: p.z }, START_SPAWN);
  assert.equal(p.checkpointReached, false);
  const tiles = COURSE.find(o => o.type === "disappearing-tiles");
  drop(p, tiles.z + 1.5, -4.5, 2.2);
  assert.deepEqual({ x: p.x, z: p.z }, START_SPAWN);
  assert.equal(p.falls, 2);
});

test("a lowered half-court holds the kart without benching or resetting the checkpoint", () => {
  const p = makePlayerState("bloop");
  assert.ok(reachRibbon(p).includes("checkpoint"));
  const deck=COURSE.find(o=>o.type==="shot-clock-platform"&&o.z>C.ribbonZ);
  Object.assign(p,{x:0,y:0,z:deck.z+9,vx:0,vy:0,vz:PLAYER.baseSpeed,grounded:true});
  const t=deck.cycle-deck.dropFor;
  assert.deepEqual(stepPlayer(p,IDLE,t+.02),["court-lift-wait"]);
  const heldAt=p.z;
  for(let i=2;i<deck.dropFor*60;i++){
    const e=stepPlayer(p,{...IDLE,x:1,jump:true},t+i*SIM.dt);
    assert.equal(p.z,heldAt);
    assert.ok(!e.includes("fall")&&!e.includes("respawn"));
  }
  assert.equal(p.falls,0);
  assert.equal(p.checkpointReached,true);
  assert.deepEqual(stepPlayer(p,IDLE,deck.cycle),["court-lift-up"]);
  assert.equal(p.y,0);assert.equal(p.courtLiftId,null);
  stepPlayer(p,IDLE,deck.cycle+SIM.dt);
  assert.ok(p.z>heldAt);
});

test("the finish still fires once at the same finish plane", () => {
  const p = makePlayerState("bloop");
  assert.ok(reachRibbon(p).includes("checkpoint"));
  Object.assign(p, { z: FINISH_Z - 0.03, vz: PLAYER.baseSpeed });
  const t = 39;
  assert.deepEqual(stepPlayer(p, IDLE, t), ["finish"]);
  assert.equal(p.z, FINISH_Z);
  assert.equal(p.finishTime, t + SIM.dt);
  assert.deepEqual(stepPlayer(p, IDLE, t + SIM.dt), []);
});
