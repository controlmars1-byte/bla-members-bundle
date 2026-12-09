import { createCrossoverCombo } from "../../shared/crossover-combo.js";

export const STEP_HZ = 60;
export const GATE_COUNT = 8;
const FIRST_GATE = 60;
const GAP = 52;
const TARGET = 0.68;
export const CROSSOVER_TIERS = Object.freeze([
  Object.freeze({ name: "Street Basics", chainTarget: 3, halfGate: 0.18 }),
  Object.freeze({ name: "Crosscourt", chainTarget: 4, halfGate: 0.14 }),
  Object.freeze({ name: "Kingz Handles", chainTarget: 5, halfGate: 0.11 }),
]);
const MIN_TRAVEL = 0.56;
const SPEED_PER_TICK = 3.1 / STEP_HZ;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const centerFor = (gate) => gate % 2 === 0 ? -TARGET : TARGET;

export function createCrossoverDrill(tier = 1) {
  if (!Number.isInteger(tier) || tier < 1 || tier > CROSSOVER_TIERS.length) {
    throw new RangeError("Unknown Crossover training tier");
  }
  const settings = CROSSOVER_TIERS[tier - 1];
  const combo = createCrossoverCombo({ tickRate: STEP_HZ });
  let tick = 0;
  let gate = 0;
  let clears = 0;
  let x = 0;
  let lastGateX = 0;
  let result = null;
  let best = 0;

  function view() {
    const done = gate >= GATE_COUNT;
    const approach = gate ? GAP : FIRST_GATE;
    const remaining = done ? 0 : FIRST_GATE + gate * GAP - tick;
    return {
      done,
      tier,
      tierName: settings.name,
      halfGate: settings.halfGate,
      chainTarget: settings.chainTarget,
      targetMet: best >= settings.chainTarget,
      nextUnlocked: tier < CROSSOVER_TIERS.length && best >= settings.chainTarget,
      gate,
      clears,
      best,
      x,
      target: done ? null : centerFor(gate),
      approach: 1 - remaining / approach,
      lastResult: result,
      ...combo.view(),
    };
  }

  function step(axis) {
    if (gate >= GATE_COUNT) return view();
    tick += 1;
    if (Number.isFinite(axis)) x = clamp(x + clamp(axis, -1, 1) * SPEED_PER_TICK, -1, 1);

    if (tick === FIRST_GATE + gate * GAP) {
      const target = centerFor(gate);
      const direction = target < 0 ? "left" : "right";
      const withinGate = Math.abs(x - target) <= settings.halfGate;
      const traveledSideways = (x - lastGateX) * Math.sign(target) >= MIN_TRAVEL;
      if (withinGate && traveledSideways) {
        result = "clear";
        combo.step(tick, { completedDodge: { id: gate + 1, direction } });
        clears += 1;
        best = Math.max(best, combo.view().chain);
      } else {
        result = "miss";
        combo.step(tick, { interrupt: "crash" });
      }
      lastGateX = x;
      gate += 1;
    } else {
      combo.step(tick);
    }
    return view();
  }

  return { step, view };
}

const directionForKey = new Map([
  ["ArrowLeft", -1], ["KeyA", -1], ["ArrowRight", 1], ["KeyD", 1],
]);

// One direction per held input; key repeat is idempotent, opposed inputs cancel.
export function createSteeringInput() {
  const held = new Map();
  return {
    key(code, down) {
      const direction = directionForKey.get(code);
      if (!direction) return false;
      if (down) held.set("key:" + code, direction);
      else held.delete("key:" + code);
      return true;
    },
    pointer(id, direction) {
      if (direction === -1 || direction === 1) held.set("pointer:" + id, direction);
      else held.delete("pointer:" + id);
    },
    clear() { held.clear(); },
    axis() {
      const active = [...held.values()];
      return Number(active.includes(1)) - Number(active.includes(-1));
    },
  };
}
