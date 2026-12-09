// Fixed-step 24-second side challenge. Keep the adjudicator on the trusted
// shot-physics side; don't expose it directly as a multiplayer command.
export const SHOT_CLOCK_TICKS = 24 * 60;
export const SHOT_SETTLE_TICKS = 90;
const validTick = t => Number.isSafeInteger(t) && t >= 0;
const validId = id => typeof id === "string" && /^[A-Za-z0-9_-]{1,48}$/.test(id);
export function makeShotClock({ goal = 3 } = {}) {
  if (!Number.isSafeInteger(goal) || goal < 1 || goal > 12) throw new RangeError("Invalid Shot Clock goal");
  let phase = "ready", generation = 0, now = 0, started = 0, made = 0, stopped = 0;
  const seen = new Set(), pending = new Set();
  function settle() {
    if (phase !== "active" && phase !== "buzzer") return;
    const elapsed = now - started;
    if (elapsed > SHOT_CLOCK_TICKS + SHOT_SETTLE_TICKS || (elapsed >= SHOT_CLOCK_TICKS && !pending.size)) {
      phase = "expired";
      pending.clear();
    } else if (elapsed >= SHOT_CLOCK_TICKS) phase = "buzzer";
  }
  function advance(tick) {
    if (!validTick(tick) || tick < now) return false;
    now = tick;
    settle();
    return true;
  }
  function getSnapshot() {
    const remainingTicks = phase === "ready" ? SHOT_CLOCK_TICKS :
      phase === "passed" ? stopped :
      phase === "active" ? SHOT_CLOCK_TICKS - (now - started) : 0;
    return Object.freeze({ phase, generation, goal, made, remainingTicks, pending: pending.size });
  }
  function start(tick) {
    if (!advance(tick)) return null;
    generation++;
    started = now;
    made = 0;
    stopped = 0;
    pending.clear();
    seen.clear();
    phase = "active";
    return generation;
  }
  function onRelease(run, id, tick) {
    if (run !== generation || !validId(id) || !advance(tick) || phase !== "active" ||
        pending.size >= 16 || seen.size >= 256 || seen.has(id)) return false;
    seen.add(id);
    pending.add(id);
    return true;
  }
  function onVerifiedResult(run, id, tick, scored) {
    if (run !== generation || typeof scored !== "boolean" || !pending.has(id) ||
        !advance(tick) || !pending.delete(id)) return false;
    if (scored && ++made === goal) {
      stopped = Math.max(0, SHOT_CLOCK_TICKS - (now - started));
      phase = "passed";
      pending.clear();
    }
    settle();
    return true;
  }
  return Object.freeze({
    clock: Object.freeze({ start, advance, getSnapshot }),
    adjudicator: Object.freeze({ onRelease, onVerifiedResult }),
  });
}
