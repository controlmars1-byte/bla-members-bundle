// Deterministic, local-only finish flair. This module does not resolve the race,
// validate tournament results, persist scores, or use browser/time/network APIs.
export const SHOT_RULES = Object.freeze({
  tickRate: 60,
  targetTick: 36,          // 0.60 seconds after the finish-shot overlay opens
  windowTicks: 90,         // accepted through tick 90, inclusive
  perfectTolerance: 3,     // within 50 ms of the target
  madeTolerance: 10,       // within 167 ms of the target
  maxFlickTicks: 18,       // completed in 300 ms or less
  minFlickPower: 0.12,     // less than 12% of the smaller pad dimension is not a shot
  normal: Object.freeze({ minPower: 0.24, maxPower: 0.88, maxAim: 0.48, points: 2 }),
  perfect: Object.freeze({ minPower: 0.38, maxPower: 0.76, maxAim: 0.27, points: 3 }),
  dunk: Object.freeze({ minPower: 0.30, maxPower: 0.90, maxAim: 0.38, points: 4, cost: 100 }),
  meter: Object.freeze({
    cap: 100,
    maxSources: 32,
    sameKindInterval: 6,
    events: Object.freeze({
      jump: Object.freeze({ outcome: "landed-clear", charge: 20 }),
      dodge: Object.freeze({ outcome: "avoided-hazard", charge: 25 }),
      trick: Object.freeze({ outcome: "completed-trick", charge: 35 }),
    }),
  }),
});

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const validTick = tick => Number.isSafeInteger(tick) && tick >= 0 && tick <= Number.MAX_SAFE_INTEGER - SHOT_RULES.windowTicks;
const validId = id => typeof id === "string" && /^[a-zA-Z0-9:_-]{1,64}$/.test(id);
const finite = value => typeof value === "number" && Number.isFinite(value);
const rejected = reason => Object.freeze({ accepted: false, reason });

/**
 * Convert touch/mouse flick or accessible button/keyboard input to comparable
 * power and angular error. Both use the same evaluator and release tick.
 * Flicks aim up the pad; buttons submit a chosen aim offset (0 = centred)
 * and chosen power. The caller supplies the current simulation tick.
 */
export function normaliseShotInput(input, tick) {
  if (!validTick(tick) || !input || typeof input !== "object") return rejected("invalid-input");
  if (input.type === "button") {
    if (!finite(input.aim) || !finite(input.power)) return rejected("invalid-input");
    const power = clamp(input.power, 0, 1);
    if (power < SHOT_RULES.minFlickPower) return rejected("too-small");
    return Object.freeze({ accepted: true, forward: true, power, aim: Math.abs(clamp(input.aim, -2, 2)) });
  }
  if (input.type !== "flick") return rejected("invalid-input");
  const { dx, dy, width, height, pressedAt } = input;
  if (![dx, dy, width, height].every(finite) || width < 32 || height < 32 || width > 10000 || height > 10000) {
    return rejected("invalid-input");
  }
  if (!validTick(pressedAt) || pressedAt > tick || tick - pressedAt > SHOT_RULES.maxFlickTicks) {
    return rejected("invalid-flick-duration");
  }
  const span = Math.min(width, height); // same displacement scale on each axis
  const x = dx / span, y = -dy / span; // negative browser Y is forward
  const power = Math.min(1, Math.hypot(x, y));
  if (power < SHOT_RULES.minFlickPower) return rejected("too-small");
  return Object.freeze({
    accepted: true,
    forward: y > 0,
    power,
    aim: y > 0 ? Math.min(2, Math.abs(x / y)) : 2,
  });
}

function timingAt(tick, openTick) {
  const error = tick - openTick - SHOT_RULES.targetTick;
  if (Math.abs(error) <= SHOT_RULES.perfectTolerance) return "perfect";
  if (Math.abs(error) <= SHOT_RULES.madeTolerance) return "normal";
  return error < 0 ? "early" : "late";
}

function fits(input, rule) {
  return input.forward && input.aim <= rule.maxAim && input.power >= rule.minPower && input.power <= rule.maxPower;
}

/**
 * Make one controller per solo run. Award hooks must be called by local
 * simulation outcome code with a canonical ID for the physical opportunity
 * (obstacle/checkpoint + trick slot), never by key or pointer handlers.
 *
 * Open the optional shot once AFTER recording a successful ordinary finish.
 * Do not call it for DNF. Declining, missing or making the shot must not
 * change finishing time, finish order or the game's normal results.
 */
export function createSoloShotRun() {
  let meter = 0, awarded = 0, clock = -1, opportunity = null, shot = null;
  const sources = new Set();
  const lastByKind = new Map();
  const snapshot = () => Object.freeze({ meter, awarded, opportunity, shot });

  function creditCompletedMove(move, tick) {
    if (!validTick(tick) || tick < clock) return rejected("stale-tick");
    if (opportunity) return rejected("course-finished");
    if (!move || !validId(move.sourceId) || typeof move.kind !== "string" || !Object.hasOwn(SHOT_RULES.meter.events, move.kind)) {
      return rejected("invalid-move");
    }
    const rule = SHOT_RULES.meter.events[move.kind];
    if (move.outcome !== rule.outcome) return rejected("move-not-completed");
    if (sources.has(move.sourceId)) return rejected("already-credited");
    const last = lastByKind.get(move.kind);
    if (last !== undefined && tick - last < SHOT_RULES.meter.sameKindInterval) return rejected("move-too-close");
    if (sources.size >= SHOT_RULES.meter.maxSources) return rejected("credit-limit");
    sources.add(move.sourceId);
    lastByKind.set(move.kind, tick);
    clock = tick;
    const charge = Math.min(rule.charge, SHOT_RULES.meter.cap - meter);
    meter += charge;
    return Object.freeze({ accepted: true, charge, meter });
  }

  function openFinishShot(id, tick) {
    if (!validTick(tick) || tick < clock) return rejected("stale-tick");
    if (!validId(id)) return rejected("invalid-opportunity");
    if (opportunity) return rejected("already-opened");
    opportunity = Object.freeze({ id, opensAt: tick, targetAt: tick + SHOT_RULES.targetTick, closesAt: tick + SHOT_RULES.windowTicks });
    clock = tick;
    return Object.freeze({ accepted: true, opportunity, meter });
  }

  function complete(tick, result, timing, releaseCue, reason) {
    clock = tick;
    if (result === "dunk") meter -= SHOT_RULES.dunk.cost; // a miss never spends meter
    awarded = result === "miss" ? 0 : SHOT_RULES[result].points;
    shot = Object.freeze({ result, timing, releaseCue, reason, points: awarded, meter, tick });
    return Object.freeze({ accepted: true, shot });
  }

  function resolveFinishShot(id, action, input, tick) {
    if (!validTick(tick) || tick < clock) return rejected("stale-tick");
    if (!opportunity || opportunity.id !== id) return rejected("wrong-opportunity");
    if (shot) return rejected("already-resolved");
    if (tick > opportunity.closesAt) return complete(tick, "miss", "late", null, "expired");
    if (action !== "shot" && action !== "dunk") return rejected("invalid-action");
    if (action === "dunk" && meter < SHOT_RULES.dunk.cost) return rejected("meter-not-full");
    if (input?.type === "flick" && validTick(input.pressedAt) && input.pressedAt < opportunity.opensAt) {
      return rejected("flick-started-before-open");
    }
    const aim = normaliseShotInput(input, tick);
    if (!aim.accepted) return aim;

    const timing = timingAt(tick, opportunity.opensAt);
    if (timing === "early" || timing === "late") return complete(tick, "miss", timing, null, "timing");
    const isDunk = action === "dunk";
    if (!fits(aim, isDunk ? SHOT_RULES.dunk : SHOT_RULES.normal)) {
      return complete(tick, "miss", timing, null, "aim-or-power");
    }
    const green = timing === "perfect" && fits(aim, SHOT_RULES.perfect);
    return complete(tick, isDunk ? "dunk" : green ? "perfect" : "normal", timing, green ? "green-flame" : null, "made");
  }

  function advance(tick) {
    if (!validTick(tick) || tick < clock) return rejected("stale-tick");
    if (opportunity && !shot && tick > opportunity.closesAt) {
      return complete(tick, "miss", "late", null, "expired");
    }
    clock = tick;
    return Object.freeze({ accepted: true, shot });
  }

  function preview(tick) {
    if (!opportunity || shot || !validTick(tick) || tick < clock || tick > opportunity.closesAt) return null;
    return Object.freeze({ timing: timingAt(tick, opportunity.opensAt), canDunk: meter >= SHOT_RULES.dunk.cost });
  }

  return Object.freeze({ snapshot, creditCompletedMove, openFinishShot, resolveFinishShot, advance, preview });
}
