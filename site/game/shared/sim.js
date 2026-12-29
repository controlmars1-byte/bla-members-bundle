// LOLNBA — player simulation step. SHARED by client (M1 solo, M3 prediction) and
// game-server (M2 authority). Fixed timestep, deterministic for the same inputs.

import { advanceSpringShortcut, makeSpringShortcut, SPRING_SHORTCUT_INITIAL_SPEED } from "./spring-shortcut.js";
import { tryPurpleLaunch, advancePurpleFlight, PURPLE_DASH_SPEED } from "./purple-bank.js";
import { SIM, PLAYER } from "./constants.js";
import { ROCKET_TRIGGER_Z, ROCKET_TICKS, ROCKET_FORWARD_SPEED, ROCKET_LAUNCH_SPEED,
  ROCKET_RAMP, rocketForwardLimit, hitsRocketBlock } from "./rocket-mode.js";
import { resolveObstacles, groundAt, courtLiftAt, clamp, FINISH_Z, START_SPAWN, HALFWAY_CHECKPOINT, ROCKET_PLATFORM } from "./course.js";

export function makePlayerState(characterId, padSeed = null) {
  return {
    characterId, padSeed, springShortcut: null, purpleFlight: null, purpleDashTicks: 0, purpleUsed: false,
    x: START_SPAWN.x, y: 0, z: START_SPAWN.z,
    vx: 0, vy: 0, vz: 0,
    grounded: true, falling: false, courtLiftId: null,
    dive: 0, diveCd: 0, stun: 0,
    jumpHeld: false, diveHeld: false,
    checkpointReached: false,
    rocketUsed: false, rocketTicks: 0,
    finished: false, finishTime: null,
    hits: 0, falls: 0,
    facing: 0,
  };
}

export function sanitiseInput(raw) {
  const f = (v) => (Number.isFinite(v) ? clamp(v, -1, 1) : 0);
  return { x: f(raw?.x), forward: f(raw?.forward), jump: raw?.jump === true, dive: raw?.dive === true };
}

// M1 is one continuous course. Progressively reduce the jump assist across it,
// rather than adding difficulty steps. Measure it once, at takeoff.
export function jumpVelocityAt(z) {
  const progress = clamp(z / FINISH_Z, 0, 1);
  return PLAYER.jumpStartVelocity + progress * (PLAYER.jumpEndVelocity - PLAYER.jumpStartVelocity);
}

const NO_EVENTS = Object.freeze([]);

// Advances p by one SIM.dt using `input`. `t` is raceTime at the START of the step.
// Returns an array of events for feedback (sfx/camera shake/HUD).
export function stepPlayer(p, input, t, impact = false) {
  if (p.finished) return NO_EVENTS;
  const dt = SIM.dt;
  let events = null;
  const emit = (e) => { if (events) events.push(e); else events = [e]; };
  const previousX = p.x, previousY = p.y, previousZ = p.z;

  if (p.courtLiftId) {
    const lift=courtLiftAt(p.x,p.z,t);
    if (lift?.id===p.courtLiftId && lift.dropped) {
      rideCourtLift(p,lift,dt);
      return NO_EVENTS;
    }
    p.courtLiftId=null;
    p.y=0;p.vy=0;p.grounded=true;
    p.jumpHeld=input.jump;p.diveHeld=input.dive;
    return ["court-lift-up"];
  }

  // A hit in the air slows the whole jump down, so the racer still lands where they were going to.
  // On the ground the speed is cut instead, further down.
  const flying = !p.falling && (!!p.purpleFlight || !!p.springShortcut || !p.grounded);
  if (impact && flying && Math.round(t / dt) % 4 !== 0) return NO_EVENTS;
  const slow = impact && !flying && !p.falling ? 0.25 : 1;
  if (p.purpleFlight) {
    const e = advancePurpleFlight(p, input);
    return e ? [e] : NO_EVENTS;
  }

  if (p.springShortcut) {
    const landed = advanceSpringShortcut(p);
    if (!p.checkpointReached && previousZ < HALFWAY_CHECKPOINT.ribbonZ && p.z >= HALFWAY_CHECKPOINT.ribbonZ) {
      p.checkpointReached = true;
      emit("checkpoint");
    }
    if (landed) emit("land");
    return events || NO_EVENTS;
  }

  if (p.stun > 0) p.stun = Math.max(0, p.stun - dt);
  if (p.diveCd > 0) p.diveCd = Math.max(0, p.diveCd - dt);

  const canAct = p.stun <= 0 && !p.falling;
  const boosting = p.rocketTicks > 0 && !p.falling;

  // ----- dive -----
  if (canAct && input.dive && !p.diveHeld && p.diveCd <= 0 && p.grounded) {
    p.dive = PLAYER.diveDuration; p.diveCd = PLAYER.diveCooldown; emit("dive");
  }
  p.diveHeld = input.dive;
  if (p.dive > 0) p.dive = Math.max(0, p.dive - dt);

  // ----- jump -----
  if (canAct && input.jump && !p.jumpHeld && p.grounded && p.dive <= 0) {
    p.vy = jumpVelocityAt(p.z); p.grounded = false; emit("jump");
  }
  p.jumpHeld = input.jump;

  // ----- horizontal -----
  let targetVx = 0, targetVz = 0;
  if (canAct) {
    if (p.dive > 0) {
      targetVz = PLAYER.diveSpeed; targetVx = input.x * PLAYER.strafeSpeed * 0.35;
    } else {
      targetVx = input.x * PLAYER.strafeSpeed;
      targetVz = PLAYER.baseSpeed; // auto-run: always moving forward (LOLBeans-style); player only steers + jumps
    }
  }
  if (canAct && boosting) targetVz = ROCKET_FORWARD_SPEED;
  if (canAct && !boosting && p.purpleDashTicks>0) targetVz = PURPLE_DASH_SPEED;
  const air = p.grounded ? 1 : 0.6;
  p.vx += clamp(targetVx - p.vx, -PLAYER.accel * dt * air, PLAYER.accel * dt * air);
  p.vz += clamp(targetVz - p.vz, -PLAYER.accel * dt * air, PLAYER.accel * dt * air);
  if (boosting) p.vz = Math.min(p.vz, rocketForwardLimit(p.vx));
  else if (!p.purpleDashTicks && p.vz > PLAYER.maxSpeed && p.rocketUsed) p.vz = PLAYER.maxSpeed;

  // ----- vertical -----
  p.vy += PLAYER.gravity * dt;
  p.x = clamp(p.x + p.vx * dt * slow, -SIM.laneHalfWidth, SIM.laneHalfWidth);
  p.z = Math.max(0, p.z + p.vz * dt * slow);
  p.y += p.vy * dt;

  if (Math.abs(p.vx) > 0.2 || Math.abs(p.vz) > 0.2) p.facing = Math.atan2(p.vx, p.vz);

  // ----- ground -----
  if (!p.falling) {
    const lift=p.y<=0 ? courtLiftAt(p.x,p.z,t) : null;
    if (lift?.dropped) {
      p.courtLiftId=lift.id;
      rideCourtLift(p,lift,dt);
      emit("court-lift-wait");
      return events;
    }
    const solid = groundAt(p.x, p.z, t);
    if (p.y <= 0) {
      // The precise touchdown and endpoint must both be supported. Don't
      // skip a drop if the kart crosses a deck edge in the landing tick.
      const touchdown = boosting && !p.grounded && previousY > 0
        ? previousY / (previousY - p.y) : 1;
      if (solid && (touchdown === 1 || groundAt(
        previousX + touchdown * (p.x - previousX), previousZ + touchdown * (p.z - previousZ), t,
      ))) {
        if (!p.grounded) emit("land");
        p.y = 0; p.vy = 0; p.grounded = true;
      } else {
        p.grounded = false; p.falling = true; emit("fall");
      }
    } else {
      p.grounded = false;
    }
  }

  if (!p.falling && tryPurpleLaunch(p,t)) { emit("purple-launch"); return events; }

  // ----- obstacles -----
  if (!p.falling) {
    const obsEvents = resolveObstacles(p, t);
    for (let i = 0; i < obsEvents.length; i++) {
      const e = obsEvents[i];
      if (e === "hoop-contact" || e === "red-pad-contact") {
        // No knockback: keep the old view at the contact point and use the same
        // BENCHED/fall progression, safe spawn selection and race clock as water.
        p.hits += 1;
        p.falling = true; p.grounded = false; p.dive = 0; p.vy = Math.min(0, p.vy);
        emit(e === "red-pad-contact" ? "hit:red-pad" : "hit:hoop");
        emit("fall");
      } else if (e.startsWith("green-pad:")) {
        const id = e.slice("green-pad:".length);
        const route = makeSpringShortcut(id, p.x, p.z);
        if (route) {
          p.springShortcut = route;
          p.vz = SPRING_SHORTCUT_INITIAL_SPEED; p.vy = 0; p.vx = 0;
          p.grounded = false; p.dive = 0;
          emit("spring-shortcut");
        } else {
          p.vy = 15; p.grounded = false;
          emit("spring");
        }
      } else {
        emit(e);
        if (e === "fall") p.falling = true;
      }
    }
  }

  // Crossing this full-width gate counts whether running or jumping. Falling, restarting,
  // re-crossing it and spawning behind it must not award a second checkpoint.
  if (!p.falling && !p.checkpointReached && previousZ < HALFWAY_CHECKPOINT.ribbonZ && p.z >= HALFWAY_CHECKPOINT.ribbonZ) {
    p.checkpointReached = true;
    emit("checkpoint");
  }

  // These basketball racks sit on the final Shot-Clock deck. Its usual
  // ground and drop checks run first; bypass bridges are separate from the ramp.
  if (!p.falling && p.stun <= 0 && hitsRocketBlock(previousX, previousY, previousZ, p) && groundAt(p.x, p.z, t)) {
    p.stun = PLAYER.stunDuration;
    p.dive = 0;
    p.hits += 1;
    p.z = Math.max(0, p.z - PLAYER.knockback);
    p.vx = 0; p.vz = 0;
    emit("hit:rocket-block");
  }

  if (p.falling) {
    p.rocketTicks = 0;
  } else if (boosting) {
    p.rocketTicks -= 1;
  } else if (!p.rocketUsed && previousZ < ROCKET_TRIGGER_Z && p.z >= ROCKET_TRIGGER_Z) {
    const crossedAtX = previousX + (p.x - previousX) * (ROCKET_TRIGGER_Z - previousZ) / (p.z - previousZ);
    if (Math.abs(crossedAtX) < ROCKET_PLATFORM.platformHalf && groundAt(crossedAtX, ROCKET_TRIGGER_Z, t)) {
      p.rocketUsed = true;
      p.rocketTicks = ROCKET_TICKS;
      p.vz = rocketForwardLimit(p.vx);
      p.y = Math.max(p.y, ROCKET_RAMP.height);
      p.vy = Math.max(p.vy, ROCKET_LAUNCH_SPEED);
      p.grounded = false;
      emit("rocket");
    }
  }

  if (p.falling) p.purpleDashTicks=0;
  else if (p.purpleDashTicks>0) p.purpleDashTicks--;

  // ----- falling / respawn -----
  if (p.falling) {
    p.vx = 0; p.vz = 0;
    if (p.y < PLAYER.fallY) {
      p.falls += 1;
      const spawn = p.checkpointReached ? HALFWAY_CHECKPOINT.spawn : START_SPAWN;
      p.x = spawn.x; p.z = spawn.z; p.y = PLAYER.respawnHeight;
      p.vy = 0; p.dive = 0; p.falling = false; p.grounded = false; p.stun = 0.4;
      emit("respawn");
    }
  }

  // ----- finish -----
  if (p.z >= FINISH_Z && !p.finished) {
    p.finished = true; p.finishTime = t + dt; p.z = FINISH_Z; p.vx = 0; p.vz = 0; p.rocketTicks = 0;
    emit("finish");
  }
  return events || NO_EVENTS;
}

// Server-side sanity (used in M2): the furthest a player can legally move in one step.
function rideCourtLift(p,lift,dt) {
  p.vx=0;p.vz=0;p.dive=0;p.grounded=false;
  p.vy=Math.max(-18,p.vy+PLAYER.gravity*dt);
  p.y=Math.max(lift.yOffset,Math.min(0,p.y+p.vy*dt));
  if (p.y===lift.yOffset) p.vy=0;
}

export function maxStepDistance(rocketActive = false) {
  return (rocketActive ? ROCKET_FORWARD_SPEED : PLAYER.maxSpeed) * SIM.dt * 1.5;
}
