import { SIM } from "./constants.js";
import { COURSE } from "./course.js";
import { advancePurpleFlight, PURPLE_PAD_Z, tryPurpleLaunch } from "./purple-bank.js";
import { HALF_COURT_PLATFORM_ID, halfCourtPlan } from "../graphics/shot-clock-half-court.js";
import { makeShotClock } from "./shot-clock-challenge.js";

const deck = COURSE.find(o => o.id === HALF_COURT_PLATFORM_ID);
export const PRACTICE_HOOP_Z = deck.z + halfCourtPlan(deck).hoopZ;
export const PRACTICE_STEP = SIM.dt;
const LANES = [0, .8, -.8];
const RESET_TICKS = 36;

// Offline drill only. Deck is held up at its normal raised pose (t=0).
// Score comes from the real pad simulation, never a UI claim.
export function makeShotClockPractice() {
  const { clock, adjudicator } = makeShotClock();
  let tick = 0, run = 0, attempt = 0, released = null, readyAt = 0, last = "";
  let kart = atPad();
  function atPad() {
    return { x: LANES[attempt % LANES.length], y: 0, z: PURPLE_PAD_Z, grounded: true,
      falling: false, purpleUsed: false, purpleFlight: null };
  }
  function start() {
    run = clock.start(tick);
    attempt = 0;
    released = null;
    readyAt = tick;
    last = "";
    kart = atPad();
  }
  function step({ steer = 0, launch = false } = {}) {
    tick++;
    clock.advance(tick);
    const phase = clock.getSnapshot().phase;
    if (phase !== "active" && phase !== "buzzer") return;
    if (!released && phase === "active" && tick >= readyAt) {
      if (launch && tryPurpleLaunch(kart, 0)) {
        released = "shot-" + (++attempt);
        if (!adjudicator.onRelease(run, released, tick)) {
          kart = atPad();
          released = null;
          return;
        }
        last = "purple-launch";
      }
    }
    if (!released) return;
    const input = Number.isFinite(steer) ? Math.max(-1, Math.min(1, steer)) : 0;
    const event = advancePurpleFlight(kart, { x: input });
    if (event) last = event;
    if (event === "purple-score" || event === "purple-miss") {
      adjudicator.onVerifiedResult(run, released, tick, event === "purple-score");
      released = null;
      readyAt = tick + RESET_TICKS;
      if (clock.getSnapshot().phase === "active") kart = atPad();
    }
  }
  function read() {
    const s = clock.getSnapshot();
    return { ...s, attempts: attempt, last, canLaunch: s.phase === "active" && !released && tick >= readyAt,
      position: { x: kart.x, y: kart.y, z: kart.z }, airborne: !!released };
  }
  return { start, step, read };
}
