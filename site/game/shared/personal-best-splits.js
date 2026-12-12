// BL-16A / GD-04 — personal-best split board for the ordinary Solo time trial.
// Pure, read-only with respect to the race: it only observes the player's z and the
// race clock. Reference splits live in this browser's localStorage under their own key;
// nothing is sent to a server and the Solo best-time record is never written here.
import { FINISH_Z, COURSE_RECORD_KEY } from "./course.js";

export const SPLIT_FRACTIONS = Object.freeze([0.25, 0.5, 0.75]);
export const SPLIT_Z = Object.freeze(SPLIT_FRACTIONS.map(f => FINISH_Z * f));
export const SPLIT_COUNT = SPLIT_Z.length + 1; // three intermediate splits + the finish
export const SPLIT_STORAGE = "lolnba.splits." + COURSE_RECORD_KEY.replace(/^lolnba\.best\./, "") + ".v1";
const MAX_TIME = 600;

export function makeSplitTracker() {
  const times = [];
  return {
    get times() { return times.slice(); },
    reset() { times.length = 0; },
    /** Records the first crossing of the next split. Returns its index, or -1. */
    sample(z, raceTime) {
      const i = times.length;
      if (i >= SPLIT_Z.length || !(z >= SPLIT_Z[i]) || !Number.isFinite(raceTime)) return -1;
      times.push(raceTime);
      return i;
    },
    /** All splits plus the finish, or null when the run did not pass every split. */
    complete(finishTime) {
      if (times.length !== SPLIT_Z.length || !Number.isFinite(finishTime)) return null;
      const all = [...times, finishTime];
      return isValidSplits(all) ? all : null;
    },
  };
}

export function isValidSplits(times) {
  return Array.isArray(times) && times.length === SPLIT_COUNT &&
    times.every((t, i) => Number.isFinite(t) && t > 0 && t < MAX_TIME && (i === 0 || t > times[i - 1]));
}

export function decodeSplits(raw) {
  try {
    const v = JSON.parse(raw);
    if (!v || v.v !== 1 || v.course !== COURSE_RECORD_KEY || !isValidSplits(v.times)) return null;
    return { times: v.times.slice(), pb: v.pb === true };
  } catch { return null; }
}

export function encodeSplits(times, pb) {
  return JSON.stringify({ v: 1, course: COURSE_RECORD_KEY, times, pb: !!pb });
}

/** New reference when this run is the new Solo best, or when no reference exists yet. */
export function shouldSaveSplits({ times, isBest, stored }) {
  if (!isValidSplits(times)) return false;
  return !!isBest || !stored;
}

export function splitDelta(current, reference, i) {
  const a = current?.[i], b = reference?.[i];
  return Number.isFinite(a) && Number.isFinite(b) ? a - b : null;
}

export function formatDelta(d) {
  if (!Number.isFinite(d)) return "";
  const r = Math.round(d * 100) / 100;
  if (r === 0) return "±0.00s";
  return (r < 0 ? "-" : "+") + Math.abs(r).toFixed(2) + "s";
}

export function deltaTone(d) {
  if (!Number.isFinite(d)) return "neutral";
  const r = Math.round(d * 100) / 100;
  return r < 0 ? "ahead" : r > 0 ? "behind" : "neutral";
}
