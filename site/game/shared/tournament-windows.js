// Private server policy only. This file starts no timers and opens no rooms.
const WINDOW_ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/;
const timestamp = (value) => Number.isSafeInteger(value) && value >= 0;

function phases(window, nowMs) {
  if (nowMs < window.checkInAtMs) return "upcoming";
  if (nowMs < window.startAtMs) return "check-in";
  if (nowMs < window.endAtMs) return "in-progress";
  return "elapsed";
}

/**
 * Fixed UTC epoch-ms windows, not rolling brackets. endAtMs is an advertised
 * end; it never stops a race. The adapter owns actual start, recovery and IDs.
 */
export function createTournamentWindows(windows = [], { now = Date.now } = {}) {
  if (!Array.isArray(windows) || typeof now !== "function") {
    throw new TypeError("Expected tournament windows and a server clock");
  }

  const ids = new Set();
  const schedule = windows.map(({ id, checkInAtMs, startAtMs, endAtMs } = {}) => {
    if (typeof id !== "string" || !WINDOW_ID.test(id) || ids.has(id)) {
      throw new TypeError("Invalid or duplicate tournament window ID");
    }
    if (![checkInAtMs, startAtMs, endAtMs].every(timestamp) ||
        !(checkInAtMs < startAtMs && startAtMs < endAtMs)) {
      throw new RangeError("Tournament timestamps must be increasing UTC epoch milliseconds");
    }
    ids.add(id);
    return Object.freeze({ id, checkInAtMs, startAtMs, endAtMs });
  }).sort((a, b) => a.checkInAtMs - b.checkInAtMs);
  for (let index = 1; index < schedule.length; index++) {
    if (schedule[index].checkInAtMs < schedule[index - 1].endAtMs) {
      throw new RangeError("Tournament windows must not overlap");
    }
  }

  const windowsByID = new Map(schedule.map((window) => [window.id, window]));
  const sampleClock = () => {
    const nowMs = now();
    if (!timestamp(nowMs)) throw new RangeError("Server clock must return UTC epoch milliseconds");
    return nowMs;
  };

  function snapshot() {
    const nowMs = sampleClock();
    const current = schedule.find((window) => window.checkInAtMs <= nowMs && nowMs < window.endAtMs);
    const next = schedule.find((window) => nowMs < window.checkInAtMs);
    const view = (window) => window ? { ...window, phase: phases(window, nowMs) } : null;
    return { nowMs, current: view(current), next: view(next) };
  }

  function classifyJoin({ mode, windowId } = {}) {
    // Casual queue is not coupled to schedule state or even clock availability.
    if (mode === "casual") return { eligible: true, route: "casual" };
    if (mode !== "tournament") return { eligible: false, reason: "unknown-mode" };
    // No default ID: a retry for a closed window must never join a later one.
    const window = windowsByID.get(windowId);
    if (!window) return { eligible: false, reason: "unknown-window" };
    const nowMs = sampleClock();
    const phase = phases(window, nowMs);
    if (phase !== "check-in") {
      return { eligible: false, reason: phase === "upcoming" ? "not-open" : "check-in-closed", phase };
    }
    return { eligible: true, route: "tournament", windowId: window.id, startAtMs: window.startAtMs };
  }

  return Object.freeze({ snapshot, classifyJoin });
}
