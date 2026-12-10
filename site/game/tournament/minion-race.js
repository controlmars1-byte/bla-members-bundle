import { COURSE } from "../shared/course.js";
import { PLAYER, SIM } from "../shared/constants.js";
import { stepPlayer } from "../shared/sim.js";

export const ONLINE_RACE_TARGET = 100;
const spring = COURSE.filter(o => o.type === "spring-pads");
const sneakers = COURSE.filter(o => o.type === "sneaker-cannon");

// Server policy only. The pilot still uses a lower cap until load-proven.
export function minionCount(humans, capacity = ONLINE_RACE_TARGET) {
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > ONLINE_RACE_TARGET ||
      !Number.isSafeInteger(humans) || humans < 1 || humans > capacity) {
    throw new RangeError("Invalid race size");
  }
  const wanted = humans >= 50 ? 40
    : humans >= 20 ? 30 + Math.round((humans - 20) / 3)
    : 50 - Math.round((humans - 1) * 20 / 19);
  return Math.max(0, Math.min(wanted, capacity - humans));
}

// A first "steady" difficulty: read the course, then use the same inputs
// and physics as a player. No position or checkpoint writes.
export function minionInput(p, tick, laneOffset = 0) {
  const bridge = spring.find(o => p.z >= o.z - 18 && p.z < o.z + o.gapZ);
  const inCannons = sneakers.some(o => p.z >= o.z - 4 && p.z < o.z + o.length + 1);
  const delta = -11.65 + laneOffset - p.x;
  return {
    x: Math.abs(delta) < .13 ? 0 : Math.sign(delta),
    jump: Boolean(bridge && p.grounded && p.z >= bridge.z - 3),
    dive: inCannons && !bridge && p.grounded && p.diveCd < .01 && tick % 12 === 0,
  };
}

export function stepMinion(p, tick, { slower = false, laneOffset = 0 } = {}) {
  if (slower && p.grounded && !p.rocketTicks && !p.purpleDashTicks) {
    p.vz = Math.min(p.vz, PLAYER.baseSpeed * .92);
  }
  return stepPlayer(p, minionInput(p, tick, laneOffset), tick * SIM.dt);
}

// Server-only contact decision. Never choose a target from a client-supplied
// hit, and never alter distance, steering, health or respawn state directly.
const grounded = p => p.grounded && !p.finished && !p.falling;
export function tryMinionBump(bot, human, tick) {
  if (!grounded(bot.sim) || !grounded(human.sim) ||
      bot.bumpReadyTick > tick || human.bumpImmuneUntil > tick ||
      human.sim.rocketTicks || human.sim.purpleDashTicks ||
      Math.abs(bot.sim.z - human.sim.z) > 1.4 ||
      Math.abs(bot.sim.x - human.sim.x) > 1.45) return false;
  bot.bumpReadyTick = tick + 120;
  human.bumpImmuneUntil = tick + 120;
  human.slowUntil = tick + 36;
  return true;
}

export function stepBumpedRacer(racer, input, tick) {
  const p = racer.sim;
  if (racer.slowUntil > tick && grounded(p) && !p.rocketTicks && !p.purpleDashTicks) {
    p.vz = Math.min(p.vz, PLAYER.baseSpeed * .70);
  }
  return stepPlayer(p, input, tick * SIM.dt);
}
