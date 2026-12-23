// Private local Bot Race: only ordinary steering/jump/dive inputs are passed
// to the existing simulation. No network state, contact or rewards.
import { COURSE, clamp } from "../shared/course.js";
import { SIM } from "../shared/constants.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";

export const BOT_COUNTS = Object.freeze([0, 5, 10, 20]);
const springs = COURSE.filter(o => o.type === "spring-pads");
const sneakers = COURSE.filter(o => o.type === "sneaker-cannon");
const layer = [-9, -6, -3, 3, 6, 9];
const stopTick = Math.round(SIM.raceLimit / SIM.dt);

export function localBotCount(raw) {
  const n = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
  return BOT_COUNTS.includes(n) ? n : 0;
}

function hash(seed, n) {
  let x = Math.imul((seed ^ (n + 1)) >>> 0, 0x9e3779b1);
  x = Math.imul((x ^ (x >>> 16)) >>> 0, 0x85ebca6b);
  return (x ^ (x >>> 13)) >>> 0;
}

export function makeLocalBotField(count, seed) {
  const slots = localBotCount(count);
  if (!slots) return null;
  const bots = Array.from({ length: slots }, (_, i) => {
    const rng = hash(seed, i);
    const sim = makePlayerState("bloop", seed);
    sim.x = layer[i % layer.length];
    // Start on the same court line. Extra rows use short reaction delays;
    // avoid launching any bot in front of the human or inside a hazard.
    return {
      sim, order: i + 1, label: "Bot " + (i + 1),
      lane: -11.5 + ((rng % 9) - 4) * .08,
      delay: Math.floor(i / layer.length) * 9 + (rng % 22) + 2,
      release: 2.0 + ((rng >>> 5) % 10) * .16,
      stride: 11 + ((rng >>> 13) % 8),
    };
  });
  return { bots, tick: 0, complete: false };
}

// The project's steady minion prototype uses the safe outside lane and a jump
// at each spring bridge; bots use the same idea with reactions and lane offsets.
function drive(bot, tick) {
  const p = bot.sim;
  const bridge = springs.find(o => p.z >= o.z - 18 && p.z < o.z + o.gapZ + o.gapLength);
  const cannon = sneakers.some(o => p.z >= o.z - 4 && p.z < o.z + o.length + 1);
  const correct = (bot.lane - p.x) * .46 - p.vx * .035;
  return {
    x: clamp(correct, -1, 1),
    jump: Boolean(bridge && p.grounded && p.z >= bridge.z - bot.release),
    dive: cannon && !bridge && p.grounded && p.diveCd < SIM.dt && tick % bot.stride === 0,
  };
}

export function stepLocalBotField(field) {
  if (!field || field.complete) return;
  const tick = field.tick++, t = tick * SIM.dt;
  for (const bot of field.bots) {
    const p = bot.sim;
    if (p.finished || tick < bot.delay) continue;
    stepPlayer(p, drive(bot, tick), t);
  }
  if (field.tick >= stopTick || field.bots.every(bot => bot.sim.finished)) field.complete = true;
}

export function localBotStandings(field, human, humanDnf = false) {
  const classify = (sim, done = false) => Number.isFinite(sim.finishTime)
    ? { state: "finished", time: sim.finishTime, z: sim.z }
    : { state: done || sim.finished ? "dnf" : "racing", time: null, z: sim.z };
  const scores = [
    { order: 0, label: "You", ...classify(human, humanDnf) },
    ...field.bots.map(bot => ({ order: bot.order, label: bot.label, ...classify(bot.sim, field.complete) })),
  ];
  const bucket = {finished:0, racing:1, dnf:2};
  scores.sort((a,b) => bucket[a.state] - bucket[b.state] ||
    (a.state === "finished" ? a.time - b.time : b.z - a.z) || a.order - b.order);
  return scores;
}
