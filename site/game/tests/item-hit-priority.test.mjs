import test from "node:test";
import assert from "node:assert/strict";
import { COURSE, FINISH_Z, HALFWAY_CHECKPOINT, START_SPAWN, obstacleState } from "../shared/course.js";
import { SIM } from "../shared/constants.js";
import { makePlayerState, sanitiseInput, stepPlayer } from "../shared/sim.js";
import { ROCKET_PLATFORM_ID } from "../shared/rocket-mode.js";
import { makeLeaderPickupRound } from "../tournament/leader-pickup.js";
import { makeRaceItems } from "../tournament/race-items.js";
import { benchRaceItemTarget } from "../tournament/pilot.js";

const idle = sanitiseInput();
const court = (type, after) => COURSE.find(d => d.id !== ROCKET_PLATFORM_ID &&
  d.type === type && (d.z > HALFWAY_CHECKPOINT.ribbonZ) === after);

function enterMode(mode, after) {
  const p = makePlayerState("bloop", 0x1245);
  p.checkpointReached = after;
  let t;
  if (mode === "lift") {
    const deck = court("shot-clock-platform", after);
    t = deck.cycle - deck.dropFor + SIM.dt;
    p.x = 0; p.z = deck.z + 9;
    assert.ok(stepPlayer(p, idle, t).includes("court-lift-wait"));
    assert.equal(p.courtLiftId, deck.id);
  } else {
    const section = court("spring-pads", after);
    t = 1;
    const green = obstacleState(section, t, p.padSeed).pads.find(pad => pad.role === "green");
    assert.ok(green);
    p.x = green.x; p.z = green.z;
    // If the seed placed green over the gap, start on the bank within its
    // true pad radius instead, using a different validated seed.
    if (!stepPlayer(p, idle, t).includes("spring-shortcut")) {
      for (let seed = 1; seed < 64; seed += 1) {
        Object.assign(p, makePlayerState("bloop", seed), { checkpointReached: after });
        const pad = obstacleState(section, t, seed).pads.find(g => g.role === "green");
        p.x = pad.x; p.z = pad.z;
        if (stepPlayer(p, idle, t).includes("spring-shortcut")) break;
      }
    }
    assert.ok(p.springShortcut);
  }
  assert.equal(p.falling, false);
  return { p, t };
}

function hitWith(kind, p) {
  const target = { id: "target", sim: p };
  const shooter = { id: "shooter", sim: { x: p.x, y: 0, z: p.z - 1, grounded: true }, input: idle };
  const racers = [target, shooter];
  let accepted;
  const bench = (victim, item) => {
    assert.equal(victim.id, target.id);
    accepted = item;
    benchRaceItemTarget(victim);
  };
  if (kind === "leader-rocket") {
    const rocket = makeLeaderPickupRound({ bench });
    assert.equal(rocket.collect(shooter, 1), true);
    const flight = rocket.fire(shooter, racers, 0);
    assert.equal(flight.target, target.id);
    rocket.resolve(racers, flight.at);
  } else {
    const items = makeRaceItems({ bench, slow() {}, finishZ: FINISH_Z,
      sites: [{ kind: "turtle", x: p.x, z: shooter.sim.z }] });
    assert.equal(items.collect(shooter, shooter.sim.z - 1, 0), true);
    assert.equal(items.fire(shooter, racers, "turtle", 0), true);
    items.advance(racers, 1);
  }
  return accepted;
}

for (const kind of ["leader-rocket", "turtle"]) {
  for (const mode of ["lift", "shortcut"]) {
    for (const after of [false, true]) {
      test(kind + " interrupts " + mode + " and uses " + (after ? "checkpoint" : "start") + " respawn", () => {
        const { p, t: entryTime } = enterMode(mode, after);
        let t = entryTime;
        if (kind === "leader-rocket") {
          // Rockets can reach a target already deep in the lift or high in
          // the spring arc. Turtles still require a near-surface collision.
          for (let tick = 1; tick <= 10; tick += 1) stepPlayer(p, idle, entryTime + tick * SIM.dt);
          t += 10 * SIM.dt;
          if (mode === "lift") assert.ok(p.courtLiftId);
          else { assert.ok(p.springShortcut); assert.ok(p.y > 1.25); }
        }
        assert.equal(hitWith(kind, p), kind);
        assert.equal(p.falling, true);
        assert.equal(p.courtLiftId, null);
        assert.equal(p.springShortcut, null);
        let events;
        for (let tick = 1; tick < 180; tick += 1) {
          events = stepPlayer(p, idle, t + tick * SIM.dt);
          if (events.includes("respawn")) break;
        }
        assert.ok(events?.includes("respawn"));
        const spawn = after ? HALFWAY_CHECKPOINT.spawn : START_SPAWN;
        assert.deepEqual({ x: p.x, z: p.z }, spawn);
        assert.equal(p.checkpointReached, after);
        assert.equal(p.falls, 1);
      });
    }
  }
}

test("ordinary court lift movement still rides up without benching or resetting", () => {
  const { p, t } = enterMode("lift", false);
  const heldZ = p.z;
  for (let tick = 1; tick < 250; tick += 1) {
    const events = stepPlayer(p, idle, t + tick * SIM.dt);
    assert.equal(p.falling, false);
    assert.equal(p.z, heldZ);
    if (events.includes("court-lift-up")) break;
  }
  assert.equal(p.courtLiftId, null);
  assert.equal(p.falls, 0);
});

test("a turtle crossing under a high shortcut kart is still not a valid impact", () => {
  const { p, t } = enterMode("shortcut", false);
  for (let tick = 1; tick <= 10; tick += 1) stepPlayer(p, idle, t + tick * SIM.dt);
  assert.ok(p.y > 1.25);
  assert.equal(hitWith("turtle", p), undefined);
  assert.ok(p.springShortcut);
  assert.equal(p.falling, false);
});
