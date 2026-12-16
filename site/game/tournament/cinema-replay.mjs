import { createHash } from "node:crypto";

const SCHEMA_VERSION = 1;
const MAX_COURSE_BYTES = 2 * 1024 * 1024;
const MAX_PARTICIPANTS = 100;
const MAX_EVENTS = 2_048;
const MAX_HIGHLIGHTS = 12;
const TECH_KEY = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const ALIAS = /^[\p{L}\p{N}][\p{L}\p{N}\p{M} _.-]*$/u;
const SCORES = new Map([
  ["dunk", 5], ["comeback-win", 4], ["photo-finish", 3],
  ["knockout", 2], ["collision", 1], ["celebration", 1],
]);
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const safeInt = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

function publicAlias(value) {
  if (typeof value !== "string" || value.length > 48 || value.trim() !== value || !ALIAS.test(value)) return null;
  return value.normalize("NFC");
}

/**
 * Server simulation only. Slots refer to an ordered server roster; neither
 * client input nor a ghost pose stream can claim one of these events.
 */
export function createCinemaRecorder({
  physicsVersion, courseBytes, seed, tickRateHz, sourceAliases = [],
  eventCap = MAX_EVENTS, highlightCap = MAX_HIGHLIGHTS,
} = {}) {
  if (typeof physicsVersion !== "string" || !TECH_KEY.test(physicsVersion)) {
    throw new TypeError("Expected a server physics version");
  }
  if (!(courseBytes instanceof Uint8Array) || !safeInt(courseBytes.byteLength, 1, MAX_COURSE_BYTES)) {
    throw new RangeError("Expected bounded course bytes");
  }
  if (!safeInt(seed, 0, 0xffffffff) || ![30, 60].includes(tickRateHz)) {
    throw new RangeError("Expected a uint32 seed and 30 or 60 Hz");
  }
  if (!Array.isArray(sourceAliases) || sourceAliases.length > MAX_PARTICIPANTS ||
      !safeInt(eventCap, 1, MAX_EVENTS) || !safeInt(highlightCap, 1, MAX_HIGHLIGHTS)) {
    throw new RangeError("Recorder configuration exceeds hard limits");
  }

  // Caller supplies only roster slots whose public aliases may appear here.
  // Object records, opted-out racers and unsafe alias text are not exported.
  const aliases = Array.from(sourceAliases, publicAlias);
  const courseHash = hash(courseBytes);
  const maxRaceTick = tickRateHz * 60 * 30;
  const keepSameKindApart = tickRateHz * 2;
  const events = [];
  let lastTick = 0;
  const seenAtTick = new Set();
  let truncated = false;
  let finished = null;

  function record(event) {
    if (finished || event === null || typeof event !== "object") return false;
    const { tick, kind, slot } = event;
    if (!safeInt(tick, lastTick, maxRaceTick) ||
        !safeInt(slot, 0, aliases.length - 1) || !SCORES.has(kind)) return false;
    if (tick !== lastTick) seenAtTick.clear();
    lastTick = tick;
    if (aliases[slot] === null) return false;
    const dedup = kind + ":" + slot;
    if (seenAtTick.has(dedup)) return false;
    if (events.length >= eventCap) {
      truncated = true;
      return false;
    }
    seenAtTick.add(dedup);
    events.push({ tick, kind, slot });
    return true;
  }

  function finish(finishTick) {
    if (finished) return finished;
    if (!safeInt(finishTick, lastTick, maxRaceTick)) throw new RangeError("Invalid race finish tick");
    // Fixed field order and event order make the digest reproducible. The
    // fixed digest base contains no usernames, slots or account identifiers.
    const replay = {
      schemaVersion: SCHEMA_VERSION, physicsVersion, courseHash, seed, tickRateHz,
      finishTick, eventCount: events.length, truncated,
    };
    // Include one-way integrity for the actual *public* exported payload, not
    // an account/session identifier and not a signed proof of a result.
    const toPublicEvent = ({ tick, kind, slot }) => Object.freeze({ tick, kind, alias: aliases[slot] });
    const publicEvents = Object.freeze(events.map(toPublicEvent));
    const digest = hash(JSON.stringify([replay, publicEvents]));
    const chosen = [];
    const candidates = events.map((event, index) => ({ event, index })).sort((a, b) =>
      SCORES.get(b.event.kind) - SCORES.get(a.event.kind) || a.index - b.index);
    for (const candidate of candidates) {
      const event = candidate.event;
      if (chosen.some(({ event: existing }) =>
        existing.slot === event.slot && existing.kind === event.kind &&
        Math.abs(existing.tick - event.tick) < keepSameKindApart)) continue;
      chosen.push(candidate);
      if (chosen.length === highlightCap) break;
    }
    const highlights = Object.freeze(chosen.sort((a, b) => a.index - b.index).map(({ event }) => toPublicEvent(event)));
    finished = Object.freeze({ manifest: Object.freeze({ ...replay, digest }), events: publicEvents, highlights });
    return finished;
  }

  return Object.freeze({ record, finish });
}
