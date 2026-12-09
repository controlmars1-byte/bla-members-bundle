import test from "node:test";
import assert from "node:assert/strict";
import { PLAYER, SIM } from "../shared/constants.js";
import { COURSE, FINISH_Z, HALFWAY_CHECKPOINT, ROCKET_PLATFORM, groundAt, obstacleState } from "../shared/course.js";
import { ROCKET_TRIGGER_Z, ROCKET_TICKS, ROCKET_RAMP, ROCKET_LAUNCH_SPEED, ROCKET_BLOCKS,
  ROCKET_FORWARD_SPEED, getsRocketForCrossing, hitsRocketBlock } from "../shared/rocket-mode.js";
import { makePlayerState, maxStepDistance, stepPlayer } from "../shared/sim.js";

const IDLE = { x: 0, forward: 0, jump: false, dive: false };
const deck = ROCKET_PLATFORM;
const drop = 120 + deck.cycle - deck.dropFor;
const open = 130;
const crossing = (properties = {}) => Object.assign(makePlayerState("bloop"), {
  z: ROCKET_TRIGGER_Z - 0.18, vz: PLAYER.baseSpeed, checkpointReached: true, ...properties,
});

test("only the final Shot-Clock center ramp launches; previous clocks and the permanent side bridges do not", () => {
  const clocks = COURSE.filter(o => o.type === "shot-clock-platform");
  assert.equal(clocks.length, 10);
  assert.equal(clocks.at(-1), deck);
  const lastSpring = COURSE.filter(o => o.type === "spring-pads").at(-1);
  assert.ok(lastSpring.z + lastSpring.length < deck.z);
  assert.ok(ROCKET_RAMP.start > deck.z && ROCKET_RAMP.end < deck.z + deck.length);
  assert.ok(ROCKET_BLOCKS.every(b => b.z > ROCKET_RAMP.end && b.z < deck.z + deck.length));
  for (const early of clocks.slice(0,-1)) {
    const p = crossing({z:early.z + 7.8});
    assert.deepEqual(stepPlayer(p, IDLE, open), []);
    assert.equal(p.rocketUsed, false);
  }
  const bypass = crossing({x: -deck.bridgeStart - 0.3});
  for (let i = 0; i < 3 / SIM.dt && !bypass.finished; i++) {
    assert.ok(!stepPlayer(bypass, IDLE, drop + i * SIM.dt).includes("rocket"));
  }
  assert.equal(bypass.finished, true);
  assert.equal(bypass.falls, 0);
  assert.equal(bypass.hits, 0);
  assert.equal(bypass.rocketUsed, false);
});

test("full 90-tick slingshot accelerates 29.1 to 39 m/s, clears racks, lands on the platform, and finishes normally", () => {
  const p = crossing();
  assert.equal(PLAYER.baseSpeed, 29.1);
  assert.equal(PLAYER.diveSpeed, 33);
  assert.equal(ROCKET_FORWARD_SPEED, 39);
  assert.equal(maxStepDistance(true) / maxStepDistance(), 39/33);
  assert.deepEqual(stepPlayer(p, IDLE, open), ["rocket"]);
  assert.equal(p.rocketTicks, 90);
  assert.equal(ROCKET_TICKS * SIM.dt, 1.5);
  assert.equal(p.vz, 39);
  assert.equal(p.vy, ROCKET_LAUNCH_SPEED);
  assert.equal(p.y, ROCKET_RAMP.height);
  const launchZ = p.z;
  let apex = 0, landZ = 0;
  for (let i = 1; i <= ROCKET_TICKS; i++) {
    const events = stepPlayer(p, IDLE, open + i * SIM.dt);
    assert.ok(events.every(e => e === "land"));
    assert.equal(p.rocketTicks, ROCKET_TICKS - i);
    assert.equal(p.vz, 39);
    assert.equal(p.finished, false);
    if (events.includes("land")) landZ = p.z;
    apex = Math.max(apex, p.y);
  }
  assert.ok(apex > 3 && apex < 4);
  assert.ok(landZ > ROCKET_BLOCKS.at(-1).z && landZ < deck.z + deck.length - 1);
  assert.ok(Math.abs(p.z - launchZ - 58.5) < 1e-6);
  assert.ok(p.z < FINISH_Z);
  stepPlayer(p, IDLE, open + 91 * SIM.dt);
  assert.ok(p.vz <= PLAYER.maxSpeed);
  for (let i = 92; i < 120 && !p.finished; i++) stepPlayer(p, IDLE, open + i * SIM.dt);
  assert.equal(p.finished, true);
  assert.equal(p.z, FINISH_Z);
  assert.ok(p.finishTime <= open + 2);
  assert.deepEqual(stepPlayer(p, IDLE, open + 3), []);
});

test("boost keeps lateral control, ordinary gravity and the 39 m/s cap during a jumping crossing", () => {
  const p = crossing();
  assert.deepEqual(stepPlayer(p, { ...IDLE, jump:true }, open), ["jump", "rocket"]);
  assert.deepEqual(stepPlayer(p, { ...IDLE, jump:true, dive:true, x:1 }, open + SIM.dt), []);
  assert.equal(p.vx, PLAYER.accel * SIM.dt * 0.6);
  assert.equal(p.vy, ROCKET_LAUNCH_SPEED + PLAYER.gravity * SIM.dt);
  assert.equal(p.dive, 0);
  const peak = p.vy;
  for (let i = 2; i <= 90; i++) {
    const x = i < 12 ? 1 : i < 34 ? -1 : i < 46 ? 1 : 0;
    stepPlayer(p, { ...IDLE, x }, open + i * SIM.dt);
    assert.ok(Math.hypot(p.vx, p.vz) <= ROCKET_FORWARD_SPEED + 1e-9);
  }
  assert.ok(peak > 0);
  assert.equal(p.falls, 0);
});

test("unboosted center approach hits the racks; a normal jump, inner bypass or permanent bridge stays clear", () => {
  assert.equal(groundAt(0, ROCKET_TRIGGER_Z, open), true);
  for (const { x, jumpAt, shouldHit } of [
    {x:0, jumpAt:Infinity, shouldHit:true},
    {x:0, jumpAt:ROCKET_BLOCKS[0].z - 7, shouldHit:false},
    {x:-3.8, jumpAt:Infinity, shouldHit:false},
    {x:10.2, jumpAt:Infinity, shouldHit:false},
  ]) {
    const p = crossing({ x, rocketUsed:true });
    const events = [];
    for (let i = 0; i < 180 && !p.finished; i++) {
      events.push(...stepPlayer(p, {...IDLE, jump:p.z >= jumpAt}, open + i * SIM.dt));
    }
    assert.equal(events.includes("hit:rocket-block"), shouldHit);
    assert.equal(events.includes("rocket"), false);
    if (!shouldHit) {
      assert.equal(p.finished, true);
      assert.equal(p.falls, 0);
      assert.equal(p.hits, 0);
    }
  }
  const b = ROCKET_BLOCKS[0];
  const corner = {x: b.x + b.halfWidth + PLAYER.radius, z: b.z - b.halfDepth - PLAYER.radius};
  assert.equal(hitsRocketBlock(corner.x - 0.06, 0, corner.z - 0.04, { x:corner.x + 0.04, y:0, z:corner.z + 0.54 }), true);
});

test("dropped deck at crossing stops launch, and genuine landing on a newly dropped deck cancels it without farming", () => {
  assert.equal(obstacleState(deck, drop).platform.dropped, true);
  const dropped = crossing();
  assert.deepEqual(stepPlayer(dropped, IDLE, drop), ["fall"]);
  assert.equal(dropped.rocketUsed, false);
  const airborne = crossing({y:1, grounded:false});
  assert.deepEqual(stepPlayer(airborne, IDLE, drop), []);
  assert.equal(airborne.rocketTicks, 0);

  const p = crossing();
  const t = drop - 0.5;
  assert.deepEqual(stepPlayer(p, IDLE, t), ["rocket"]);
  const events = [];
  for (let i = 1; i < 150 && p.falls === 0; i++) {
    events.push(...stepPlayer(p, IDLE, t + i * SIM.dt));
    if (events.includes("fall")) assert.equal(p.rocketTicks, 0);
  }
  assert.deepEqual(events, ["fall", "respawn"]);
  assert.deepEqual({x:p.x,z:p.z}, HALFWAY_CHECKPOINT.spawn);
  assert.equal(p.rocketUsed, true);
  Object.assign(p, {z:ROCKET_TRIGGER_Z - 0.18, y:0, vy:0, vz:PLAYER.baseSpeed, grounded:true, stun:0});
  assert.ok(!stepPlayer(p, IDLE, open).includes("rocket"));
  assert.deepEqual(stepPlayer(crossing(), IDLE, open), ["rocket"]);
});

test("clean 3.84 km run reaches the final ramp and real finish after at least two minutes", () => {
  const p = makePlayerState("bloop");
  let checkpoints = 0, finishes = 0, rockets = 0;
  const previousSpring = COURSE.filter(o=>o.type==="spring-pads").at(-1);
  const sneakers = COURSE.filter(o=>o.type==="sneaker-cannon");
  for (let i = 0; i * SIM.dt < SIM.raceLimit && !p.finished; i++) {
    const spring = COURSE.find(o=>o.type==="spring-pads" && p.z>=o.z-18 && p.z<o.z+o.gapZ);
    const lane = p.z >= previousSpring.z + previousSpring.gapZ + previousSpring.gapLength + 2 ? 0 : -11.65;
    const x = Math.abs(p.x-lane) < 0.13 ? 0 : Math.sign(lane-p.x);
    const jump = !!spring && p.grounded && p.z >= spring.z - 3;
    const nearSneakers = sneakers.some(o=>p.z>=o.z-4 && p.z<o.z+o.length+1);
    const dive = nearSneakers && p.grounded && !spring && p.diveCd < 0.01 && i % 12 === 0;
    const events = stepPlayer(p, {...IDLE, x, jump, dive}, i * SIM.dt);
    checkpoints += events.filter(e=>e==="checkpoint").length;
    finishes += events.filter(e=>e==="finish").length;
    rockets += events.filter(e=>e==="rocket").length;
  }
  assert.equal(checkpoints, 1);
  assert.equal(rockets, 1);
  assert.equal(finishes, 1);
  assert.equal(p.falls, 0);
  assert.equal(p.hits, 0, "genuine projectile and rack contacts were all avoided");
  assert.equal(p.z, FINISH_Z);
  assert.ok(p.finishTime >= 120 && p.finishTime < 150, p.finishTime);
});

test("future multiplayer only: exactly every tenth eligible server-assigned crossing is unboosted", () => {
  for (const input of [null, 0, -10, NaN, 2.5, "10", 2 ** 53]) assert.equal(getsRocketForCrossing(input), false);
  const ordinal = Array.from({length:35}, (_,i)=>i+1);
  assert.deepEqual(ordinal.filter(i=>!getsRocketForCrossing(i)), [10,20,30]);
});
