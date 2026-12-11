// Deterministic, round-local training feedback. Never reads raw controls or mutates a kart.
export const CROSSOVER_COMBO = Object.freeze({
  windowSeconds: 1.1,
  minimumSpacingSeconds: 0.22,
  maxChain: 5,
  maxMultiplier: 2,
});

const validDodge = (dodge) => (
  Number.isSafeInteger(dodge?.id) && dodge.id > 0 &&
  (dodge.direction === "left" || dodge.direction === "right")
);
const interruptsCombo = (kind) => kind === "fall" || kind === "crash";

export function createCrossoverCombo({ tickRate }) {
  if (!Number.isInteger(tickRate) || tickRate < 10 || tickRate > 120) {
    throw new RangeError("Crossover tickRate must be an integer from 10 through 120");
  }
  const windowTicks = Math.ceil(tickRate * CROSSOVER_COMBO.windowSeconds);
  const spacingTicks = Math.ceil(tickRate * CROSSOVER_COMBO.minimumSpacingSeconds);
  const recent = {
    tick: -1,
    latestDodgeId: 0,
    acceptedAtTick: -1,
    expiresAtTick: null,
    chain: 0,
    direction: null,
  };

  const view = () => ({
    chain: recent.chain,
    direction: recent.direction,
    expiresAtTick: recent.expiresAtTick,
    cosmeticMultiplier: Math.min(CROSSOVER_COMBO.maxMultiplier, 1 + Math.max(0, recent.chain - 1) * 0.25),
  });
  const reset = () => {
    recent.chain = 0;
    recent.direction = null;
    recent.expiresAtTick = null;
  };

  // One call per server simulation tick. Only a completed dodge emitted by the
  // simulation can enter the chain. A fall/crash must win the whole tick.
  function step(tick, { completedDodge, interrupt } = {}) {
    if (!Number.isSafeInteger(tick) || tick <= recent.tick) {
      throw new RangeError("Crossover simulation tick must increase");
    }
    recent.tick = tick;
    if (recent.expiresAtTick !== null && tick >= recent.expiresAtTick) reset();

    const fresh = validDodge(completedDodge) && completedDodge.id > recent.latestDodgeId;
    if (fresh) recent.latestDodgeId = completedDodge.id;
    if (interruptsCombo(interrupt)) {
      reset();
      return { ...view(), changed: "reset" };
    }
    if (!fresh) return { ...view(), changed: null };
    if (recent.acceptedAtTick >= 0 && tick - recent.acceptedAtTick < spacingTicks) {
      return { ...view(), changed: null };
    }
    if (recent.direction === completedDodge.direction) return { ...view(), changed: null };

    recent.acceptedAtTick = tick;
    recent.expiresAtTick = tick + windowTicks;
    recent.chain = Math.min(CROSSOVER_COMBO.maxChain, recent.chain + 1);
    recent.direction = completedDodge.direction;
    return { ...view(), changed: "dodge" };
  }

  return Object.freeze({ step, view });
}
