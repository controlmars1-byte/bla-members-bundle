// Automatic final-stretch boost. Count fixed simulation ticks, not wall time.
import { PLAYER, SIM } from "./constants.js";

export const ROCKET_TRIGGER_Z = 312;
export const ROCKET_TICKS = Math.round(1.5 / SIM.dt);
export const ROCKET_FORWARD_SPEED = PLAYER.maxSpeed;

export function rocketForwardLimit(vx) {
  // Leave steering alone; use the remaining horizontal speed budget for forward motion.
  return Math.sqrt(Math.max(0, PLAYER.maxSpeed ** 2 - vx ** 2));
}

// The physical takeoff and the rendered ramp share their position and height.
export const ROCKET_RAMP = Object.freeze({ start: 308.5, crest: ROCKET_TRIGGER_Z, end: 315.5, height: 0.82 });
export const ROCKET_LAUNCH_SPEED = 12.4;
export const ROCKET_BLOCKS = Object.freeze([
  Object.freeze({ x: 0, z: 319.7, halfWidth: 0.88, halfDepth: 0.47, height: 0.48 }),
  Object.freeze({ x: 2.2, z: 323, halfWidth: 0.77, halfDepth: 0.44, height: 0.41 }),
]);

export function rocketRampRise(z) {
  const { start, crest, end, height } = ROCKET_RAMP;
  if (z <= start || z >= end) return 0;
  return height * (z < crest ? (z - start) / (crest - start) : (end - z) / (end - crest));
}

export function hitsRocketBlock(p) {
  return ROCKET_BLOCKS.some(b => p.y <= b.height
    && Math.abs(p.x - b.x) < b.halfWidth + PLAYER.radius
    && Math.abs(p.z - b.z) < b.halfDepth + PLAYER.radius);
}

// Future multiplayer policy only. Supply a server-assigned, 1-based ordinal
// for unique eligible racers in a race. Never trust a client value or reuse
// a slot after respawn, and do not apply this policy in the solo time trial.
export function getsRocketForCrossing(ordinal) {
  return Number.isSafeInteger(ordinal) && ordinal > 0 && ordinal % 10 !== 0;
}
