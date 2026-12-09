// Server-clock rules for arcade pickups. Intentionally independent of kart physics and rendering.
export const STARTER_POWER = Object.freeze({
  TURBO: "turbo-burst",
  BANANA: "banana-spin",
  SHIELD: "backboard-shield",
});

const knownPowers = new Set(Object.values(STARTER_POWER));
const rivalItems = new Set(["laser", "turtle", "leader-rocket"]);
const MAX_PICKUPS = 300;
const validId = (id) => typeof id === "string" && id.length > 0 && id.length <= 128;
const plainPosition = (position) => position && Number.isFinite(position.x) && Number.isFinite(position.z);
const neutralModifiers = () => ({ speedFactor: 1, bananaSpin: false, shieldReady: false });

export function createStarterPowerRound({ tickRate, pickups = [] }) {
  if (!Number.isInteger(tickRate) || tickRate < 10 || tickRate > 120) {
    throw new RangeError("Starter power-up tickRate must be an integer from 10 through 120");
  }
  if (!Array.isArray(pickups) || pickups.length > MAX_PICKUPS) {
    throw new RangeError("Too many starter power-up placements");
  }

  const available = new Map();
  for (const pickup of pickups) {
    if (!validId(pickup?.id) || !knownPowers.has(pickup?.kind) || available.has(pickup.id)) {
      throw new TypeError("Invalid or duplicate starter power-up placement");
    }
    available.set(pickup.id, pickup.kind);
  }

  const racers = new Map();
  const traps = new Map();
  let now = 0;
  let sequence = 0;
  const duration = (seconds) => Math.ceil(tickRate * seconds);
  const advance = (tick) => {
    if (!Number.isSafeInteger(tick) || tick < now) {
      throw new RangeError("Starter power-up tick must not go backwards");
    }
    now = tick;
    for (const [id, trap] of traps) {
      if (trap.expiresAtTick <= now) traps.delete(id);
    }
    for (const [id, racer] of racers) {
      if (racer.shieldUntil <= now) racer.shieldUntil = 0;
      if (!racer.held && !racer.shieldUntil && racer.turboUntil <= now && racer.spinUntil <= now) {
        racers.delete(id);
      }
    }
  };
  const get = (id) => {
    if (!racers.has(id)) racers.set(id, { held: null, turboUntil: 0, spinUntil: 0, shieldUntil: 0 });
    return racers.get(id);
  };
  const active = (racer) => racer?.active === true && validId(racer.id);
  const canHold = (racer) => active(racer) && racer.human === true;

  return Object.freeze({
    advance,

    // Called only after the server confirmed physical overlap with a registered placement.
    collect(racer, pickupId) {
      if (!canHold(racer)) return { ok: false, reason: "ineligible" };
      const kind = available.get(pickupId);
      if (!kind) return { ok: false, reason: "unavailable" };
      const state = racers.get(racer.id);
      if (state?.held) return { ok: false, reason: "slot-full" };
      available.delete(pickupId);
      get(racer.id).held = kind;
      return { ok: true, kind };
    },

    // The server supplies the drop position behind the kart, after checking the course surface.
    use(racer, { dropPosition } = {}) {
      if (!canHold(racer)) return { ok: false, reason: "ineligible" };
      const state = racers.get(racer.id);
      if (!state?.held) return { ok: false, reason: "empty" };
      const kind = state.held;
      if (kind === STARTER_POWER.TURBO && state.turboUntil > now) {
        return { ok: false, reason: "already-active" };
      }
      if (kind === STARTER_POWER.SHIELD && state.shieldUntil > now) {
        return { ok: false, reason: "already-active" };
      }
      if (kind === STARTER_POWER.BANANA && !plainPosition(dropPosition)) {
        return { ok: false, reason: "unsafe-drop" };
      }

      state.held = null;
      if (kind === STARTER_POWER.TURBO) {
        state.turboUntil = now + duration(1.25);
        return { ok: true, kind, expiresAtTick: state.turboUntil };
      }
      if (kind === STARTER_POWER.SHIELD) {
        state.shieldUntil = now + duration(8);
        return { ok: true, kind, expiresAtTick: state.shieldUntil };
      }
      const trap = {
        id: "banana-" + sequence++,
        ownerId: racer.id,
        x: dropPosition.x,
        z: dropPosition.z,
        expiresAtTick: now + duration(12),
      };
      traps.set(trap.id, trap);
      return { ok: true, kind, trap: { ...trap } };
    },

    // Called only after confirming overlap/hit. A shield suppresses a rival item hit once,
    // not a course hazard, a lift or a kart bump. Existing real effects remain in the caller.
    contact(racer, { kind, trapId } = {}) {
      const unchanged = { blocked: false, applyOriginal: true };
      if (!active(racer)) return unchanged;
      if (kind !== STARTER_POWER.BANANA && !rivalItems.has(kind)) return unchanged;

      let banana = null;
      if (kind === STARTER_POWER.BANANA) {
        banana = traps.get(trapId);
        if (!banana || banana.ownerId === racer.id) return { blocked: false, applyOriginal: false };
        traps.delete(trapId);
      }

      const state = racers.get(racer.id);
      if (state?.shieldUntil > now) {
        state.shieldUntil = 0;
        return { blocked: true, applyOriginal: false };
      }
      if (!banana) return unchanged;
      const affected = get(racer.id);
      affected.spinUntil = Math.max(affected.spinUntil, now + duration(1));
      return { blocked: false, applyOriginal: false, bananaSpin: true };
    },

    kartModifiers(racer) {
      if (!active(racer)) return neutralModifiers();
      const state = racers.get(racer.id);
      if (!state) return neutralModifiers();
      const bananaSpin = state.spinUntil > now;
      return {
        speedFactor: bananaSpin ? 0.55 : state.turboUntil > now ? 1.28 : 1,
        bananaSpin,
        shieldReady: state.shieldUntil > now,
      };
    },

    // After (not instead of) the existing authoritative reset.
    clearKart(racerId) { racers.delete(racerId); },

    // Copies let tests/previews inspect the rule state without changing it.
    heldBy(racerId) { return racers.get(racerId)?.held ?? null; },
    remainingPickupIds() { return [...available.keys()]; },
    activeBananas() { return [...traps.values()].map((trap) => ({ ...trap })); },
  });
}
