// LOL NBA Street — scoring, Trick Chain multiplier with anti-spam, Hype / Cagebreaker (pure, DOM-free).
import { TRICKS, trickHype } from "./tricks.js";

export const RULES = Object.freeze({
  target: 21,
  winBy: 2,
  clockSeconds: 180,
  onFireAt: 50,        // Level 1 Hype
  cagebreakerAt: 100,  // Level 2 Max Hype
  maxHype: 100,
  cagebreakerBonus: 2,
  cagebreakerPenalty: 1,
  chainStep: 0.25,     // each distinct trick in a chain adds +0.25x
  maxMultiplier: 3,
  repeatDecay: [1, 0.5, 0.25, 0], // back-to-back repeats of the same trick give less, then nothing
});

export const POINTS = Object.freeze({
  street:  Object.freeze({ inside: 1, outside: 2 }),
  classic: Object.freeze({ inside: 2, outside: 3 }),
});

export function createChain() {
  return { tricks: [], lastId: null, repeatRun: 0, pending: 0 };
}

export function chainMultiplier(chain) {
  const distinct = new Set(chain.tricks).size;
  return Math.min(RULES.maxMultiplier, 1 + RULES.chainStep * Math.max(0, distinct - 1));
}

// Add a trick to the unbanked chain. Returns the hype it is worth (already anti-spam decayed).
export function addTrick(chain, id) {
  if (!TRICKS[id]) return 0;
  chain.repeatRun = chain.lastId === id ? chain.repeatRun + 1 : 0;
  chain.lastId = id;
  const decay = RULES.repeatDecay[Math.min(chain.repeatRun, RULES.repeatDecay.length - 1)];
  const gain = trickHype(id) * decay;
  chain.tricks.push(id);
  chain.pending += gain;
  return gain;
}

export function wipeChain(chain) {
  const lost = chain.pending;
  chain.tricks = []; chain.lastId = null; chain.repeatRun = 0; chain.pending = 0;
  return lost;
}

export function createMatch(opts = {}) {
  const mode = opts.mode === "classic" ? "classic" : "street";
  return {
    mode,
    target: opts.target ?? RULES.target,
    winBy: opts.winBy ?? RULES.winBy,
    clock: opts.clockSeconds ?? RULES.clockSeconds,
    score: [0, 0],
    hype: [0, 0],
    chains: [createChain(), createChain()],
    overtime: false,
    winner: null,
    log: [],
  };
}

export function hypeLevel(h) {
  if (h >= RULES.cagebreakerAt) return 2;
  if (h >= RULES.onFireAt) return 1;
  return 0;
}
export const HYPE_LABELS = Object.freeze(["", "On Fire", "Cagebreaker"]);

export function recordTrick(match, team, id) {
  return addTrick(match.chains[team], id);
}

// A made basket banks the chain: hype += pending * multiplier. Cagebreaker fires on the scoring basket
// when the team was already at Max Hype: +2 bonus to them, -1 to the opponent, then hype resets.
export function scoreBasket(match, team, { outside = false } = {}) {
  if (match.winner !== null) return null;
  const opp = 1 - team;
  const chain = match.chains[team];
  const mult = chainMultiplier(chain);
  let points = POINTS[match.mode][outside ? "outside" : "inside"];
  let cagebreaker = false;
  if (hypeLevel(match.hype[team]) === 2) {
    cagebreaker = true;
    points += RULES.cagebreakerBonus;
    match.score[opp] = Math.max(0, match.score[opp] - RULES.cagebreakerPenalty);
    match.hype[team] = 0;
  } else {
    match.hype[team] = Math.min(RULES.maxHype, match.hype[team] + chain.pending * mult);
  }
  match.score[team] += points;
  const banked = { tricks: chain.tricks.slice(), multiplier: mult };
  wipeChain(chain);
  wipeChain(match.chains[opp]);
  const ev = { type: "score", team, points, cagebreaker, ...banked };
  match.log.push(ev);
  checkWinner(match);
  return ev;
}

// Misses and blocks wipe the shooter's unbanked chain.
export function missOrBlocked(match, team, kind = "miss") {
  const lost = wipeChain(match.chains[team]);
  match.log.push({ type: kind, team, lost });
  return lost;
}

export function stripHype(match, team, amount) {
  const opp = 1 - team;
  const taken = Math.min(match.hype[opp], amount);
  match.hype[opp] -= taken;
  return taken;
}

export function checkWinner(match) {
  const [a, b] = match.score;
  if (match.overtime) {
    if (a !== b) match.winner = a > b ? 0 : 1;
  } else if (Math.max(a, b) >= match.target && Math.abs(a - b) >= match.winBy) {
    match.winner = a > b ? 0 : 1;
  }
  return match.winner;
}

export function tickClock(match, dt) {
  if (match.winner !== null || match.overtime) return match.winner;
  match.clock = Math.max(0, match.clock - dt);
  if (match.clock === 0) {
    const [a, b] = match.score;
    if (a === b) match.overtime = true; // sudden death: next basket wins
    else match.winner = a > b ? 0 : 1;
  }
  return match.winner;
}
