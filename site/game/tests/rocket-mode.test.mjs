import test from "node:test";
import assert from "node:assert/strict";
import { PLAYER, SIM } from "../shared/constants.js";
import { COURSE, FINISH_Z, HALFWAY_CHECKPOINT, groundAt, obstacleState } from "../shared/course.js";
import { ROCKET_TRIGGER_Z, ROCKET_TICKS, ROCKET_RAMP, ROCKET_LAUNCH_SPEED, ROCKET_BLOCKS, getsRocketForCrossing } from "../shared/rocket-mode.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";

const IDLE = { x: 0, forward: 0, jump: false, dive: false };
const clock = COURSE.find(({ type }) => type === "shot-clock-platform");
const firstDrop = clock.cycle - clock.dropFor;
const crossing = (properties = {}) => Object.assign(makePlayerState("bloop"), {
  z: 311.95, vz: PLAYER.baseSpeed, checkpointReached: true, ...properties,
});

test("automatic Rocket Mode fires at 312 m after a safe crossing and lasts exactly 90 physics ticks", () => {
  assert.equal(ROCKET_TRIGGER_Z, 312);
  assert.ok(ROCKET_TRIGGER_Z > clock.z && ROCKET_TRIGGER_Z < clock.z + clock.length);
  const p = crossing({ z: 311.4 });
  assert.deepEqual(stepPlayer(p, IDLE, 31), []);
  assert.equal(p.rocketTicks, 0);
  assert.equal(p.rocketUsed, false);
  p.z = 311.95;
  const t = 32;
  assert.deepEqual(stepPlayer(p, IDLE, t), ["rocket"]);
  assert.equal(p.rocketTicks, 90);
  assert.equal(p.rocketUsed, true);
  assert.equal(ROCKET_TICKS * SIM.dt, 1.5);
  assert.equal(p.vz, PLAYER.maxSpeed, "the crossing immediately slingshots the kart to the cap");
  assert.equal(p.vy, ROCKET_LAUNCH_SPEED);
  assert.equal(p.y, ROCKET_RAMP.height);
  assert.equal(p.grounded, false);
  let apex = 0, lowestOverBlockers = Infinity, landings = 0;
  for (let i = 1; i <= ROCKET_TICKS; i++) {
    assert.equal(p.rocketTicks, ROCKET_TICKS + 1 - i);
    const events = stepPlayer(p, IDLE, t + i * SIM.dt);
    assert.ok(events.every(e => e === "land"));
    landings += events.length;
    assert.equal(p.vz, 16, "full rocket speed throughout the 90 assisted ticks");
    apex = Math.max(apex, p.y);
    if (ROCKET_BLOCKS.some(b => Math.abs(p.z - b.z) < b.halfDepth + PLAYER.radius)) {
      lowestOverBlockers = Math.min(lowestOverBlockers, p.y);
    }
  }
  assert.equal(landings, 1);
  assert.ok(apex > 3 && apex < 4, "credible ramp launch height with normal gravity");
  assert.ok(lowestOverBlockers < Infinity && lowestOverBlockers > 1.5, "clear both blockers with comfortable air margin");
  assert.equal(p.rocketTicks, 0);
  stepPlayer(p, IDLE, t + (ROCKET_TICKS + 1) * SIM.dt);
  assert.ok(p.vz < PLAYER.maxSpeed, "normal acceleration rules resume on expiry");
});

test("the launch also works on a jump crossing without changing jump input, gravity, steering or dive rules", () => {
  const p = crossing();
  assert.deepEqual(stepPlayer(p, { ...IDLE, jump: true }, 32), ["jump", "rocket"]);
  const y = p.y;
  assert.deepEqual(stepPlayer(p, { ...IDLE, jump: true, dive: true, x: 1 }, 32 + SIM.dt), []);
  assert.equal(p.vy, ROCKET_LAUNCH_SPEED + PLAYER.gravity * SIM.dt);
  assert.equal(p.y, y + p.vy * SIM.dt);
  assert.equal(p.vx, PLAYER.accel * 0.6 * SIM.dt);
  assert.equal(p.dive, 0, "the air rules still forbid a dive");
  for (let i = 2; i <= 96; i++) {
    const t = 32 + i * SIM.dt;
    const input = { ...IDLE, x: i <= 16 ? 1 : i <= 48 ? -1 : i <= 64 ? 1 : 0, dive: i === 74 };
    const events = stepPlayer(p, input, t);
    if (i === 74) assert.ok(events.includes("dive"), "grounded dive remains available during the boost");
    assert.ok(Math.hypot(p.vx, p.vz) <= PLAYER.maxSpeed + 1e-9);
  }
  assert.equal(p.falls, 0);
});

test("normal karts hit a bumper if they drive straight, but have both steering and jump routes", () => {
  const routes = [
    { lane: 0, jump: false, hit: true },
    { lane: 0, jump: true, hit: false },
    { lane: -2.55, jump: false, hit: false },
  ];
  for (const route of routes) {
    const p = crossing({ x: route.lane, rocketUsed: true });
    const events = [];
    for (let i = 0; i < 60 * 9 && !p.finished; i++) {
      const jump = route.jump && p.z >= 316.5 && p.z < 316.75;
      events.push(...stepPlayer(p, { ...IDLE, jump }, 26 + i * SIM.dt));
    }
    assert.equal(events.includes("hit:rocket-block"), route.hit);
    assert.equal(events.includes("rocket"), false);
    if (!route.hit) {
      assert.equal(p.finished, true);
      assert.equal(p.falls, 0);
    }
  }
});

test("future multiplayer eligibility omits precisely every tenth trusted crossing, in order", () => {
  for (const input of [null, undefined, true, false, 0, -10, NaN, Infinity, 2.5, "10", 2 ** 53]) {
    assert.equal(getsRocketForCrossing(input), false);
  }
  const ordinal = Array.from({ length: 35 }, (_, i) => i + 1);
  assert.deepEqual(ordinal.filter(i => !getsRocketForCrossing(i)), [10, 20, 30]);
});

test("dropped-platform and side-water collisions keep working, including while Rocket Mode is active", () => {
  assert.equal(obstacleState(clock, firstDrop).platform.dropped, true);
  assert.equal(groundAt(0, ROCKET_TRIGGER_Z, firstDrop), false);
  const droppedAtGate = crossing();
  assert.deepEqual(stepPlayer(droppedAtGate, IDLE, firstDrop), ["fall"]);
  assert.equal(droppedAtGate.rocketUsed, false);
  assert.equal(droppedAtGate.rocketTicks, 0);

  const alreadyFalling = crossing({ y: 1.2, grounded: false, falling: true });
  assert.deepEqual(stepPlayer(alreadyFalling, IDLE, firstDrop), []);
  assert.ok(alreadyFalling.z > ROCKET_TRIGGER_Z);
  assert.equal(alreadyFalling.rocketUsed, false);

  for (const sideFall of [false, true]) {
    const p = crossing();
    assert.deepEqual(stepPlayer(p, IDLE, firstDrop - SIM.dt), ["rocket"]);
    // Place the actual airborne launch at the point of landing on missing ground.
    Object.assign(p, { y: 0.01, vy: -5, ...(sideFall ? { x: clock.platformHalf + 0.1 } : {}) });
    const t = sideFall ? firstDrop - SIM.dt / 2 : firstDrop;
    assert.deepEqual(stepPlayer(p, IDLE, t), ["fall"]);
    assert.equal(p.rocketTicks, 0);
    assert.equal(p.rocketUsed, true);
    assert.equal(p.vz, 0);
    const events = [];
    for (let i = 1; i < 90 && p.falls === 0; i++) events.push(...stepPlayer(p, IDLE, t + i * SIM.dt));
    assert.deepEqual(events, ["respawn"]);
    assert.deepEqual({ x: p.x, z: p.z }, HALFWAY_CHECKPOINT.spawn);
    Object.assign(p, { z: 311.95, y: 0, vy: 0, vz: PLAYER.baseSpeed, stun: 0, grounded: true });
    assert.ok(!stepPlayer(p, IDLE, 32).includes("rocket"), "checkpoint replay never grants another charge");
    assert.equal(p.rocketTicks, 0);
  }
});

test("the boosted stretch still finishes normally, and a whole new run earns a new charge", () => {
  for (let run = 0; run < 2; run++) {
    const p = crossing();
    assert.equal(p.rocketUsed, false);
    const events = [];
    for (let i = 0; i < 60 * 6 && !p.finished; i++) events.push(...stepPlayer(p, IDLE, 32 + i * SIM.dt));
    assert.deepEqual(events, ["rocket", "land", "finish"]);
    assert.equal(p.z, FINISH_Z);
    assert.ok(p.finishTime >= 32 && p.finishTime < 37);
    assert.equal(p.falls, 0);
    assert.equal(p.rocketTicks, 0);
    assert.deepEqual(stepPlayer(p, IDLE, 37), []);
  }
});
