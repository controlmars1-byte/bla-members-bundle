// Race-scoped Dunk Meter v1. The race authority feeds resolved events, never raw
// inputs or client-reported successes. One immutable state per racer; replay
// from the same initial tick rate and resolved events gives identical results.
export const DUNK_METER_RULES = Object.freeze({
  version: 1,
  capacity: 100,
  charge: Object.freeze({ jump: 20, dodge: 25, trick: 35 }),
  actionCooldownMs: 500,
  collisionCooldownMs: 750,
  opportunityLimit: 256,
});

const natural = (value) => Number.isSafeInteger(value) && value >= 0;
const validId = (value) => typeof value === "string" && value.length > 0 && value.length <= 96;
const isCoolingDown = (last, tick, ticks) => last !== null && tick - last < ticks;

export function createDunkMeter({ tickRate = 30 } = {}) {
  if (!Number.isSafeInteger(tickRate) || tickRate < 1 || tickRate > 240) {
    throw new RangeError("Dunk Meter tickRate must be an integer from 1 to 240");
  }
  return {
    version: DUNK_METER_RULES.version,
    tickRate,
    charge: 0,
    lastSeq: -1,
    lastTick: -1,
    lastCollisionTick: null,
    lastChargeTick: null,
    usedOpportunities: [],
  };
}

/**
 * Each event has a stable per-racer sequence and an integer server tick. Retry
 * deliveries must keep their sequence. Serialize outcomes in resolution order;
 * when a crash invalidates a move at the same tick, emit the crash first and
 * the move as failed. A sourceId names a server-created track opportunity, not
 * an input or request ID, so alternate moves on it cannot repeatedly charge.
 *
 * - { kind: "jump" | "dodge" | "trick", outcome: "success" | "failure", sourceId }
 * - { kind: "collision" } (including a slowdown hit or BENCHED reset)
 * - { kind: "dunk", eligible: boolean } (authority checks the dunk opportunity)
 *
 * Only a "spent" result authorizes the downstream special dunk. This module
 * does not execute one. The authoritative caller must commit state once before
 * emitting gameplay effects, and should send a public meter view, not this state.
 */
export function reduceDunkMeter(state, event) {
  const rules = DUNK_METER_RULES;
  const kind = event?.kind;
  const isSkill = typeof kind === "string" && Object.hasOwn(rules.charge, kind);
  if (!natural(event?.seq) || !natural(event?.tick) ||
      (!isSkill && kind !== "collision" && kind !== "dunk") ||
      (isSkill && (!validId(event.sourceId) || !["success", "failure"].includes(event.outcome))) ||
      (kind === "dunk" && typeof event.eligible !== "boolean")) {
    return { state, status: "invalid-event" };
  }

  const { seq, tick } = event;
  if (seq <= state.lastSeq || tick < state.lastTick) return { state, status: "stale-event" };
  const next = { ...state, lastSeq: seq, lastTick: tick };
  const result = (status, fields = {}) => ({ state: { ...next, ...fields }, status });
  const ticks = (ms) => Math.ceil(ms * state.tickRate / 1000);

  if (kind === "collision") return result("collision-logged", { lastCollisionTick: tick });
  if (isSkill && event.outcome !== "success") return result("failed-skill");
  if (kind === "dunk" && !event.eligible) return result("dunk-ineligible");
  if (isCoolingDown(state.lastCollisionTick, tick, ticks(rules.collisionCooldownMs))) {
    return result("collision-lockout");
  }
  if (kind === "dunk") {
    return state.charge === rules.capacity ? result("spent", { charge: 0 }) : result("not-ready");
  }

  if (state.charge === rules.capacity) return result("already-full");
  if (state.usedOpportunities.includes(event.sourceId)) return result("opportunity-used");
  if (isCoolingDown(state.lastChargeTick, tick, ticks(rules.actionCooldownMs))) {
    return result("skill-cooldown");
  }
  if (state.usedOpportunities.length >= rules.opportunityLimit) return result("opportunity-limit");
  return result("charged", {
    charge: Math.min(rules.capacity, state.charge + rules.charge[kind]),
    lastChargeTick: tick,
    usedOpportunities: [...state.usedOpportunities, event.sourceId],
  });
}

export function dunkMeterView(state) {
  return { charge: state.charge, capacity: DUNK_METER_RULES.capacity, ready: state.charge === DUNK_METER_RULES.capacity };
}
