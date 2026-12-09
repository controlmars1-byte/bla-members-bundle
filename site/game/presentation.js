// LOLNBA race presentation. Race time drives only visual effects, never movement or results.

const RIBBON_BREAK_SECONDS = 0.48;
const DEATH_HOLD_SECONDS = 0.2;
const DEATH_REVEAL_SECONDS = 0.18;
const FULL_RIBBON = Object.freeze({ visible: true, spread: 0, drop: 0, tilt: 0 });
const NO_RIBBON = Object.freeze({ visible: false });
const NO_DEATH = Object.freeze({ phase: "hidden", opacity: 0 });
const FALLING = Object.freeze({ phase: "falling", opacity: 1 });
const COVERED = Object.freeze({ phase: "recovering", opacity: 1 });

export function makeRacePresentation() {
  return { checkpointAt: null, fallAt: null, respawnAt: null };
}

// Returns true only on the respawn frame; the caller snaps the camera behind the grey cover.
export function recordRacePresentationEvent(state, event, raceTime) {
  if (event === "checkpoint" && state.checkpointAt === null) {
    state.checkpointAt = raceTime;
  } else if (event === "fall") {
    state.fallAt = raceTime;
    state.respawnAt = null;
  } else if (event === "respawn" && state.fallAt !== null) {
    state.respawnAt = raceTime;
    return true;
  } else if (event === "finish") {
    state.fallAt = null;
    state.respawnAt = null;
  }
  return false;
}

export function ribbonPose(state, raceTime, reduceMotion) {
  if (state.checkpointAt === null) return FULL_RIBBON;
  const progress = Math.max(0, (raceTime - state.checkpointAt) / RIBBON_BREAK_SECONDS);
  if (reduceMotion || progress >= 1) return NO_RIBBON;
  return { visible: true, spread: 1.6 * progress, drop: 1.3 * progress ** 2, tilt: 0.48 * progress };
}

export function deathPose(state, raceTime, reduceMotion) {
  if (state.fallAt === null) return NO_DEATH;
  if (state.respawnAt === null) return FALLING;
  const elapsed = raceTime - state.respawnAt;
  if (elapsed < DEATH_HOLD_SECONDS) return COVERED;
  if (reduceMotion || elapsed >= DEATH_HOLD_SECONDS + DEATH_REVEAL_SECONDS) return NO_DEATH;
  return { phase: "revealing", opacity: Math.min(1, 1 - (elapsed - DEATH_HOLD_SECONDS) / DEATH_REVEAL_SECONDS) };
}

// Wall-clock playback after the race timer has stopped. No game state is owned here.
export const FINISH_REEL_MS = 4200;

export function finishReelPlan(finishTime, dnf, reduceMotion) {
  if (dnf || !Number.isFinite(finishTime) || finishTime <= 0) return null;
  return reduceMotion
    ? { motion: "still", dismissAfter: null, action: "View results" }
    : { motion: "reel", dismissAfter: FINISH_REEL_MS, action: "Skip to results" };
}
