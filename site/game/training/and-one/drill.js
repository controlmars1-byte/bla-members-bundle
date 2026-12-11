import { createAndOneTraining } from "../../shared/and-one-training.js";

export const DRILL = Object.freeze({
  tickRate: 60, bumpAt: 65, lockFor: 18, releaseFrom: 23, releaseUntil: 41, airtime: 20,
  lane: 0.61, laneHalf: 0.19, contactDistance: 0.23,
});

const clamp = (x, min, max) => Math.min(max, Math.max(min, x));
const inLane = (x) => Math.abs(x - DRILL.lane) < DRILL.laneHalf;

export function createAndOneDrill() {
  const rule = createAndOneTraining({ tickRate: DRILL.tickRate });
  let tick = 0;
  let x = 0;
  let phase = "approach";
  let id = 0;
  let contactId = 0;
  let readyAt = null;
  let launchedAt = null;
  let reason = null;
  let awardedAt = null;
  let trickHeld = false;

  function view() {
    const travel = Math.min(tick / DRILL.bumpAt, 1);
    const jump = launchedAt === null ? 0 : clamp((tick - launchedAt) / DRILL.airtime, 0, 1);
    return {
      tick, phase, x, reason, awardedAt,
      opponentX: -0.72 * (1 - travel), opponentDepth: travel,
      meter: readyAt === null ? 0 : clamp((tick - readyAt) / (DRILL.releaseUntil + 12), 0, 1),
      jumpHeight: phase === "airborne" ? Math.sin(Math.PI * jump) : 0,
      inLane: inLane(x),
      count: rule.view().trainingCount,
      done: phase === "complete" || phase === "retry",
    };
  }
  function retry(why) {
    phase = "retry";
    reason = why;
  }

  function step({ axis = 0, trick = false } = {}) {
    if (phase === "complete" || phase === "retry") return view();
    tick += 1;
    const pressed = trick === true && !trickHeld;
    trickHeld = trick === true;
    const events = [];
    const bumpStun = phase === "recover" && tick - DRILL.bumpAt <= DRILL.lockFor;
    if (bumpStun) x = clamp(x - 0.014, -1, 1);
    else if (Number.isFinite(axis)) x = clamp(x + clamp(axis, -1, 1) * 0.047, -1, 1);

    if (phase === "approach" && tick === DRILL.bumpAt) {
      // The practice opponent has just reached the player's depth at lane center.
      if (Math.abs(x) > DRILL.contactDistance) retry("missed-bump");
      else {
        contactId = ++id;
        events.push({ kind: "contact", id: contactId, source: "opponent-bump" });
        phase = "recover";
      }
    } else if (phase === "recover" && !bumpStun && inLane(x)) {
      readyAt = tick;
      phase = "release";
      events.push({ kind: "control-restored", id: ++id, contactId });
    } else if (phase === "release") {
      const age = tick - readyAt;
      if (pressed) {
        if (age < DRILL.releaseFrom || age > DRILL.releaseUntil) retry("mistimed");
        else if (!inLane(x)) retry("left-lane");
        else {
          launchedAt = tick;
          phase = "airborne";
        }
      } else if (age > DRILL.releaseUntil) retry("mistimed");
    } else if (phase === "airborne" && tick - launchedAt === DRILL.airtime) {
      if (!inLane(x)) retry("bad-landing");
      else events.push({ kind: "trick-landed", id: ++id });
    }
    const scored = rule.step(tick, events);
    if (scored.awards.length) {
      phase = "complete";
      awardedAt = tick;
    } else if (phase === "airborne" && tick - launchedAt === DRILL.airtime) {
      retry("late");
    } else if (["recover", "release", "airborne"].includes(phase) && scored.phase === "idle") {
      retry("late");
    }
    return view();
  }

  return { step, view };
}
