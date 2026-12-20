// A cosmetic training achievement driven only by simulation events, not input or wall-clock time.
export const AND_ONE_WINDOW_SECONDS = 2.5;
const recoverable = new Set(["opponent-bump", "opponent-item"]);
const interrupts = new Set(["fall", "bench", "finish"]);

function recognized(event) {
  if (!Number.isSafeInteger(event?.id) || event.id <= 0) return false;
  if (event.kind === "contact") return recoverable.has(event.source);
  if (event.kind === "control-restored") return Number.isSafeInteger(event.contactId) && event.contactId > 0;
  return event.kind === "trick-landed" || interrupts.has(event.kind);
}

export function createAndOneTraining({ tickRate }) {
  if (!Number.isInteger(tickRate) || tickRate < 10 || tickRate > 120) {
    throw new RangeError("And One requires a fixed tick rate from 10 through 120");
  }
  const windowTicks = Math.ceil(tickRate * AND_ONE_WINDOW_SECONDS);
  let now = -1;
  let seenId = 0;
  let count = 0;
  let contact = null;

  function view() {
    return {
      phase: contact ? contact.recoveredAt === null ? "recover" : "trick" : "idle",
      expiresAtTick: contact?.expiresAt ?? null,
      trainingCount: count,
    };
  }

  // The simulation sends an ordered batch once per tick. IDs do not reset on bench or reconnect.
  function step(tick, events = []) {
    if (!Number.isSafeInteger(tick) || tick <= now) throw new RangeError("And One tick must increase");
    if (!Array.isArray(events)) throw new TypeError("And One events must be an ordered batch");
    now = tick;
    if (contact && now >= contact.expiresAt) contact = null;
    const fresh = [];
    for (const event of events) {
      if (!recognized(event) || event.id <= seenId) continue;
      seenId = event.id;
      fresh.push(event);
    }
    const awards = [];

    // A fall, bench or finish defeats a credit anywhere in the same simulation tick.
    if (fresh.some((e) => interrupts.has(e.kind))) {
      contact = null;
      return { ...view(), awards };
    }

    for (const event of fresh) {
      if (event.kind === "contact") {
        contact = { id: event.id, at: now, recoveredAt: null, expiresAt: now + windowTicks };
      } else if (
        event.kind === "control-restored" && contact &&
        event.contactId === contact.id && contact.recoveredAt === null && now > contact.at
      ) {
        contact.recoveredAt = now;
      } else if (event.kind === "trick-landed" && contact?.recoveredAt != null && now > contact.recoveredAt) {
        awards.push({ contactId: contact.id, trickId: event.id, tick: now });
        count += 1;
        contact = null;
      }
    }
    return { ...view(), awards };
  }
  return Object.freeze({ step, view });
}
