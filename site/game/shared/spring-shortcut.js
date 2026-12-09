import { SIM, PLAYER } from "./constants.js";
import { COURSE, FINISH_Z, isSafeRespawnPoint } from "./course.js";

export const SPRING_SHORTCUT_TICKS = 105; // 1.75 seconds at 60 Hz.
export const SPRING_SHORTCUT_INITIAL_SPEED = 291 // keep the tested spring-pad peak; normal pace only;

export function makeSpringShortcut(id, x, z) {
  const index = COURSE.findIndex(o => o.id === id && o.type === "spring-pads");
  if (index < 0) return null;
  // Reserve the final Shot-Clock/Rocket route. Elsewhere bypass up to two
  // hazards and only land on ordinary floor between course sections.
  for (let skipped = 2; skipped >= 0; skipped--) {
    const last = COURSE[index + skipped];
    const next = COURSE[index + skipped + 1];
    if (!last || !next || last.id === COURSE.at(-1).id) continue;
    const low = last.z + last.length + 7;
    const high = Math.min(next.z - 7, FINISH_Z - 7);
    if (low > high) continue;
    const targetZ = (low + high) / 2;
    if (!isSafeRespawnPoint({ x, z: targetZ }) || targetZ <= z) continue;

    const duration = SPRING_SHORTCUT_TICKS * SIM.dt;
    const average = (targetZ - z) / duration;
    const cruise = Math.min(PLAYER.baseSpeed, average * .68);
    const peak = SPRING_SHORTCUT_INITIAL_SPEED - cruise;
    const power = peak / (average - cruise) - 1;
    if (power <= 0) continue;
    return { id, startZ: z, targetZ, cruise, peak, power, tick: 0, skipped };
  }
  return null;
}

export function advanceSpringShortcut(p) {
  const f = p.springShortcut;
  const q = Math.min(1, ++f.tick / SPRING_SHORTCUT_TICKS);
  const duration = SPRING_SHORTCUT_TICKS * SIM.dt;
  const oldZ = p.z, oldY = p.y;
  // A 10× takeoff immediately tapers so it doesn't skip half the course.
  const area = (1 - (1 - q) ** (f.power + 1)) / (f.power + 1);
  p.z = q === 1 ? f.targetZ : f.startZ + duration * (f.cruise * q + f.peak * area);
  const wave = Math.sin(Math.PI * q);
  p.y = q === 1 ? 0 : 16 * wave ** .67;
  p.vz = (p.z - oldZ) / SIM.dt;
  p.vy = (p.y - oldY) / SIM.dt;
  p.vx = 0; p.facing = 0; p.grounded = q === 1;
  if (q === 1) {
    p.springShortcut = null; p.vz = PLAYER.baseSpeed; p.vy = 0;
    return true;
  }
  return false;
}
