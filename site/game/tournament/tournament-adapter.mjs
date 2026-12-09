import { createTournamentWindows } from "../shared/tournament-windows.js";

// Prototype composition: off by construction. No default window dates,
// environment toggle, client route, timers, or room side effects.
export const privateTournamentLobby = createTournamentLobby();

export function createTournamentLobby({ enabled = false, windows = [], now = Date.now, capacity = 100 } = {}) {
  if (typeof enabled !== "boolean") throw new TypeError("Expected a boolean tournament feature flag");
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 100) {
    throw new RangeError("Tournament capacity must be between 1 and 100");
  }
  if (typeof now !== "function") throw new TypeError("Expected a server clock");
  let clockHighWater = 0;
  const schedule = createTournamentWindows(windows, { now: () => {
    const sampled = now();
    if (!Number.isSafeInteger(sampled) || sampled < 0) return sampled;
    // An NTP adjustment must not reopen a window already observed closed.
    clockHighWater = Math.max(clockHighWater, sampled);
    return clockHighWater;
  } });
  const entries = new Map();
  const disabled = Object.freeze({ ok: false, reason: "tournament-disabled" });

  function status() {
    return enabled ? { enabled, ...schedule.snapshot() } : { enabled };
  }

  // racerId must come from the existing trusted server identity, not a payload
  // or a display name. Only a new tournament check-in goes through this API.
  function checkIn({ windowId, racerId } = {}) {
    if (!enabled) return disabled;
    if (typeof racerId !== "string" || racerId.trim() !== racerId || !racerId || racerId.length > 128) {
      return { ok: false, reason: "invalid-racer" };
    }
    const admission = schedule.classifyJoin({ mode: "tournament", windowId });
    if (!admission.eligible) return { ok: false, reason: admission.reason };
    const state = entries.get(windowId) ?? { roster: new Set(), start: null };
    // Reject if the wall clock stepped back after issuing the start ticket.
    if (state.start) return { ok: false, reason: "check-in-closed" };
    const alreadyCheckedIn = state.roster.has(racerId);
    if (!alreadyCheckedIn && state.roster.size >= capacity) return { ok: false, reason: "roster-full" };
    state.roster.add(racerId);
    entries.set(windowId, state);
    return { ok: true, windowId, alreadyCheckedIn, rosterSize: state.roster.size };
  }

  // Internal server tick only. Returns the same immutable ticket on retries.
  // The actual race creator must use roomKey as its idempotency key.
  function claimStart(windowId) {
    if (!enabled) return disabled;
    const state = entries.get(windowId);
    if (state?.start) return { ok: true, claimed: false, ticket: state.start };
    const { current } = schedule.snapshot();
    if (!current || current.id !== windowId || current.phase !== "in-progress") {
      return { ok: false, reason: "start-window-inactive" };
    }
    if (!state?.roster.size) return { ok: false, reason: "empty-roster" };
    state.start = Object.freeze({
      windowId,
      roomKey: "tournament:" + windowId,
      startAtMs: current.startAtMs,
      roster: Object.freeze([...state.roster]),
    });
    return { ok: true, claimed: true, ticket: state.start };
  }

  return Object.freeze({ status, checkIn, claimStart });
}
