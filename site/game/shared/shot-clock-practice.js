import { SIM, PLAYER } from "./constants.js";
import { COURSE } from "./course.js";
import { advancePurpleFlight, PURPLE_PAD_Z, tryPurpleLaunch } from "./purple-bank.js";
import { HALF_COURT_PLATFORM_ID, halfCourtPlan } from "../graphics/shot-clock-half-court.js";
import { makeShotClock } from "./shot-clock-challenge.js";
import { PRACTICE_STYLES, practiceScore } from "./shot-clock-style-score.js";

const deck = COURSE.find(o => o.id === HALF_COURT_PLATFORM_ID);
export const PRACTICE_HOOP_Z = deck.z + halfCourtPlan(deck).hoopZ;
export const PRACTICE_STEP = SIM.dt;
const LANES = [0, .8, -.8];
const RESET_TICKS = 36, GATE_TICK = 16, GATE_X = .55;

// The practice-only direct arc never reaches the backboard. Crossover must
// touch the steering gate early in flight, then return to the rim window.
function directStep(kart, flight, steer) {
  const t = ++flight.tick;
  const crossover = flight.style === "crossover";
  const maxTicks = crossover ? 56 : 48;
  const u = t/maxTicks;
  kart.x = Math.max(-5,Math.min(5,kart.x + steer*PLAYER.strafeSpeed*.52*SIM.dt));
  kart.z = PURPLE_PAD_Z + (PRACTICE_HOOP_Z-PURPLE_PAD_Z)*u;
  kart.y = 2.15*u + Math.sin(Math.PI*u)*(crossover?2.1:2.55);
  if (crossover && t === GATE_TICK) { flight.gate = kart.x >= GATE_X; return flight.gate ? "gate-clear" : "gate-miss"; }
  if (t < maxTicks) return null;
  return (!crossover || flight.gate) && Math.abs(kart.x) < (crossover?.36:.48) ? "purple-score" : "purple-miss";
}

// Offline drill only. No race record, wallet or other persistent side effect.
export function makeShotClockPractice() {
  const { clock, adjudicator } = makeShotClock();
  const styles = new Set();
  let tick = 0, run = 0, attempt = 0, released = null, readyAt = 0, last = "";
  let style = "bank", flight = null;
  let kart = atPad();
  function atPad() {
    const x = style === "bank" ? LANES[attempt % LANES.length] : style === "crossover" ? -.8 : 0;
    return { x, y: 0, z: PURPLE_PAD_Z, grounded: true, falling: false, purpleUsed: false, purpleFlight: null };
  }
  function start() {
    run = clock.start(tick);
    attempt = 0;
    released = null;
    flight = null;
    readyAt = tick;
    last = "";
    styles.clear();
    kart = atPad();
  }
  function selectStyle(next) {
    if (released || !Object.hasOwn(PRACTICE_STYLES,next)) return false;
    style = next;
    kart = atPad();
    return true;
  }
  function step({ steer = 0, launch = false } = {}) {
    tick++;
    clock.advance(tick);
    const phase = clock.getSnapshot().phase;
    if (phase !== "active" && phase !== "buzzer") return;
    if (!released && phase === "active" && tick >= readyAt && launch) {
      if (style !== "bank" || tryPurpleLaunch(kart, 0)) {
        released = "shot-" + (++attempt);
        if (!adjudicator.onRelease(run, released, tick)) {
          kart = atPad();
          released = null;
          return;
        }
        flight = { style, tick:0, gate:false };
        last = "purple-launch";
      }
    }
    if (!released) return;
    const input = Number.isFinite(steer) ? Math.max(-1, Math.min(1, steer)) : 0;
    const event = flight.style === "bank" ? advancePurpleFlight(kart, { x: input }) : directStep(kart,flight,input);
    if (event) last = event;
    if (event === "purple-score" || event === "purple-miss") {
      const made = event === "purple-score";
      if (adjudicator.onVerifiedResult(run, released, tick, made) && made) styles.add(flight.style);
      released = null;
      flight = null;
      readyAt = tick + RESET_TICKS;
      if (clock.getSnapshot().phase === "active") kart = atPad();
    }
  }
  function read() {
    const s = clock.getSnapshot();
    return { ...s, style, rank:practiceScore(styles,s.remainingTicks,s.phase==="passed"),
      attempts: attempt, last, canLaunch: s.phase === "active" && !released && tick >= readyAt,
      position: { x: kart.x, y: kart.y, z: kart.z }, airborne: !!released };
  }
  return { start, selectStyle, step, read };
}
