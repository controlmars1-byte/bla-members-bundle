// Automatic final-stretch boost. Count fixed simulation ticks, not wall time.
import { PLAYER, SIM } from "./constants.js";

// Keep the launch and a genuine dropped-floor landing risk on the final deck.
export const ROCKET_PLATFORM_ID = "d10-o8";
export const ROCKET_PLATFORM_Z = 3770;
export const ROCKET_PLATFORM_LENGTH = 48;
export const ROCKET_TRIGGER_Z = ROCKET_PLATFORM_Z + 8;
export const ROCKET_TICKS = Math.round(1.5 / SIM.dt);
export const ROCKET_FORWARD_SPEED = 39;

export function rocketForwardLimit(vx) {
  // Leave steering alone; use the remaining horizontal speed budget for forward motion.
  return Math.sqrt(Math.max(0, ROCKET_FORWARD_SPEED ** 2 - vx ** 2));
}

// The physical takeoff and the rendered ramp share their position and height.
export const ROCKET_RAMP = Object.freeze({ start: ROCKET_TRIGGER_Z - 4.0, crest: ROCKET_TRIGGER_Z, end: ROCKET_TRIGGER_Z + 4.0, height: 0.82 });
export const ROCKET_LAUNCH_SPEED = 12.4;
export const ROCKET_BLOCKS = Object.freeze([
  Object.freeze({ x: 0, z: ROCKET_TRIGGER_Z + 18, halfWidth: 0.88, halfDepth: 0.47, height: 0.48 }),
  Object.freeze({ x: 2.2, z: ROCKET_TRIGGER_Z + 28, halfWidth: 0.77, halfDepth: 0.44, height: 0.41 }),
]);

export function rocketRampRise(z) {
  const { start, crest, end, height } = ROCKET_RAMP;
  if (z <= start || z >= end) return 0;
  return height * (z < crest ? (z - start) / (crest - start) : (end - z) / (end - crest));
}

export function hitsRocketBlock(x, y, z, p) {
  if (z < ROCKET_PLATFORM_Z && p.z < ROCKET_PLATFORM_Z) return false;
  const dx = p.x - x, dy = p.y - y, dz = p.z - z;
  const minZ = z < p.z ? z : p.z, maxZ = z > p.z ? z : p.z;
  for (let i = 0; i < ROCKET_BLOCKS.length; i++) {
    const b = ROCKET_BLOCKS[i];
    const w = b.halfWidth + PLAYER.radius, d = b.halfDepth + PLAYER.radius;
    if (minZ > b.z + d || maxZ < b.z - d) continue;
    let enter = 0, exit = 1;
    if (dx === 0) { if (x < b.x - w || x > b.x + w) continue; }
    else {
      const s0 = (b.x - w - x) / dx, s1 = (b.x + w - x) / dx;
      enter = Math.max(enter, s0 < s1 ? s0 : s1); exit = Math.min(exit, s0 > s1 ? s0 : s1);
      if (enter > exit) continue;
    }
    if (dz === 0) { if (z < b.z - d || z > b.z + d) continue; }
    else {
      const s0 = (b.z - d - z) / dz, s1 = (b.z + d - z) / dz;
      enter = Math.max(enter, s0 < s1 ? s0 : s1); exit = Math.min(exit, s0 > s1 ? s0 : s1);
      if (enter > exit) continue;
    }
    if (dy === 0) { if (y > b.height) continue; }
    else {
      const s0 = -Infinity, s1 = (b.height - y) / dy;
      enter = Math.max(enter, dy > 0 ? s0 : s1); exit = Math.min(exit, dy > 0 ? s1 : Infinity);
      if (enter > exit) continue;
    }
    return true;
  }
  return false;
}

// Future multiplayer policy only. Supply a server-assigned, 1-based ordinal
// for unique eligible racers in a race. Never trust a client value or reuse
// a slot after respawn, and do not apply this policy in the solo time trial.
export function getsRocketForCrossing(ordinal) {
  return Number.isSafeInteger(ordinal) && ordinal > 0 && ordinal % 10 !== 0;
}
