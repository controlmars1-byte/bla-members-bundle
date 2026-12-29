// Server-owned state. Remote clients supply controls, never physics or results.
import { randomInt } from 'node:crypto';
import { FINISH_Z } from './site/game/shared/course.js';
import { SIM, PLAYER } from './site/game/shared/constants.js';
import { makePlayerState, sanitiseInput, stepPlayer } from './site/game/shared/sim.js';
import { makeRaceItems } from './site/game/tournament/race-items.js';
import { makeLeaderPickupRound } from './site/game/tournament/leader-pickup.js';
import { playtestPickupSites } from './site/game/tournament/race-layout.js';

import { applyItemImpact } from './site/game/shared/item-impact.js';
const cm = n => Math.round(n * 100);
const layout = playtestPickupSites(FINISH_Z);
const marks = layout.items.filter((_, i) => i % 3 === 0).map(({ z }, i) => ({ x: i % 2 ? 8 : -8, z }));
export const track = Object.freeze({ ...layout, marks });
export const HEAT_MS = 240000;
// A phone's controls arrive a moment after they were pressed. Each racer is therefore driven on their own clock, step for step with their phone, and
// may run this many steps (half a second) behind the server. A racer who goes quiet for longer is driven on without them.
export const LATE = 30;

export function makeHeat(entries, startedAt, seed = randomInt(0x100000000)) {
  let tick = 0;
  const racers = entries.map(({ uid, seat, avatar, live }) => ({
    uid, seat, avatar, id: String(seat), sim: makePlayerState(avatar, seed), input: sanitiseInput(),
    seq: -1, impactUntil: 0, slowUntil: 0, collected: new Set(), hits: 0, dnf: false, last: -1,
    // `tick` counts this racer's own steps. `heard` is how far their phone says it has got; without it they simply keep the server's time.
    tick: 0, heard: live ? 0 : Infinity, queue: [],
  }));
  const seats = new Map(racers.map(p => [p.uid, p]));
  const ids = new Map(racers.map(p => [p.id, p]));
  function hit(shooter) {
    const p = ids.get(shooter);
    if (p && !p.dnf) p.hits++;
  }
  const impact = (target, kind, shooter) => {
    if (applyItemImpact(target, target.tick)) hit(shooter);
  };
  const items = makeRaceItems({ finishZ: FINISH_Z, sites: layout.items, bench:impact,
    slow(target, until, shooter) { if (target.tick >= target.impactUntil) { target.slowUntil = target.tick + until - tick; hit(shooter); } } });
  const rockets = makeLeaderPickupRound({ bench:impact });

  function control(uid, m) {
    const p = seats.get(uid);
    if (!p || p.dnf || p.sim.finished || !Number.isSafeInteger(m.seq) || m.seq <= p.seq) return false;
    p.seq = m.seq;
    if (m.t === 'fire') {
      if (rockets.has(p.id)) return !!rockets.fire(p, racers, tick);
      return items.fire(p, racers, items.held(p.id), tick);
    }
    if (m.t !== 'input') return false;
    if (p.heard === Infinity || !Number.isSafeInteger(m.tick)) { p.input = sanitiseInput(m); p.last = p.tick; return true; }
    // "From my step number m.tick I am pressing this." Never ahead of the server, and never back in time.
    const at = Math.min(Math.max(m.tick, 0), tick + 2);
    p.heard = p.last = Math.max(p.heard, at);
    p.queue.push({ at, input: sanitiseInput(m) });
    if (p.queue.length > 120) p.queue.shift();
    return true;
  }

  function drive(p) {
    const s = p.sim, z0 = s.z;
    while (p.queue.length && p.queue[0].at <= p.tick) p.input = p.queue.shift().input;
    if (p.tick - p.last > 30) p.input = sanitiseInput();
    if (p.tick < p.slowUntil && s.grounded && !s.rocketTicks && !s.purpleDashTicks)
      s.vz = Math.min(s.vz, PLAYER.baseSpeed * .56);
    stepPlayer(s, p.input, p.tick * SIM.dt, p.tick < p.impactUntil);
    p.tick++;
    if (s.purpleFlight) s.purpleUsed = true;
    if (s.falling) p.slowUntil = 0;
    if (!s.grounded || s.falling || s.finished || s.z <= z0) return;
    const crossed = a => z0 < a.z && a.z <= s.z && Math.abs(a.x - s.x) < 1.35;
    if (!rockets.has(p.id) && !items.held(p.id)) {
      if (!items.collect(p, z0, tick)) {
        const crate = layout.crates.find(crossed);
        if (crate) rockets.collect(p, crate.id);
      }
    }
    const mark = marks.findIndex(crossed);
    if (mark >= 0) p.collected.add(mark);
  }

  function step() {
    for (const p of racers) {
      const until = p.heard === Infinity ? tick + 1 : Math.max(Math.min(p.heard, tick + 1), tick + 1 - LATE);
      while (p.tick < until && !p.dnf && !p.sim.finished) drive(p);
    }
    tick++;
    rockets.resolve(racers, tick);
    items.advance(racers, tick);
  }

  function ranked() {
    return racers.filter(p => !p.dnf && p.sim.finished)
      .sort((a, b) => a.sim.finishTime - b.sim.finishTime || a.seat - b.seat);
  }

  const trail = p => {
    const hit = p.tick < p.impactUntil ? p.impactUntil : 0, late = p.sim.finished ? 0 : tick - p.tick;
    return late ? [hit, late] : hit ? [hit] : [];
  };
  // One shared packet for the field. No account identifiers or server ledger.
  function frame() {
    const visible = items.visible(tick);
    return {
      tick,
      pos: racers.filter(p => !p.dnf).map(p =>
        // The last number is how many steps this racer is behind the server's clock, when they are.
        [p.seat, cm(p.sim.x), cm(p.sim.y), cm(p.sim.z), p.sim.finished ? 1 : 0, ...trail(p)]),
      out: layout.items.flatMap((a, i) => visible.pads.some(b => a.z === b.z) ? [] : [i]),
      used: layout.crates.filter(c => !rockets.available(c.id)).map(c => c.id),
      shots: [...visible.turtles.map(b => [0, cm(b.x), cm(b.z)]),
        ...rockets.visible(racers, tick).map(b => [1, cm(b.x), cm(b.z), cm(b.y), cm(b.pitch)]),
        ...visible.beams.map(b => [2, cm(b.x), cm(b.z), cm(b.toX), cm(b.toZ)])],
    };
  }

  return { startedAt, seed, racers, seats, control, ranked, frame,
    get tick() { return tick; },
    self(p) {
      return { tick: p.tick, now: tick, seat: p.seat, seq: p.seq, held: rockets.has(p.id) ? 'rocket' : items.held(p.id),
        marks: [...p.collected], tokens: p.hits + p.collected.size, slowUntil: p.slowUntil, impactUntil: p.impactUntil, sim: p.sim };
    },
    advance(now) {
      const target = Math.min(tick + 30, Math.floor((Math.min(HEAT_MS, now - startedAt)) * 60 / 1000));
      while (tick < target) step();
    },
  };
}
