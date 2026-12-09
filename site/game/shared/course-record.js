import { COURSE_RECORD_KEY } from "./course.js";

export function readCourseRecord(storage) {
  try {
    const value = Number((storage ?? globalThis.localStorage).getItem(COURSE_RECORD_KEY));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch { return null; }
}

export function recordCourseFinish(bestTime, seconds, dnf, storage) {
  if (dnf || !Number.isFinite(seconds) || seconds <= 0 || (bestTime && seconds >= bestTime)) {
    return { bestTime, isBest: false };
  }
  try { (storage ?? globalThis.localStorage).setItem(COURSE_RECORD_KEY, String(seconds)); } catch {}
  return { bestTime: seconds, isBest: true };
}
