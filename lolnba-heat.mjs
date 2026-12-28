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

export function makeHeat(entries, startedAt, seed = randomInt(0x100000000)) {
  let tick = 0;
  const racers = entries.map(({ uid, seat, avatar }) => ({
    uid, seat, avatar, id: String(seat), sim: makePlayerState(avatar, seed), input: sanitiseInput(),
    seq: -1, impactUntil: 0, slowUntil: 0, collected: new Set(), hits: 0, dnf: false, last: -1,
  }));
  const seats = new Map(racers.map(p => [p.uid, p]));
  const ids = new Map(racers.map(p => [p.id, p]));
  function hit(shooter) {
    const p = ids.get(shooter);
    if (p && !p.dnf) p.hits++;
  }
  const impact = (target, kind, shooter) => {
    if (applyItemImpact(target, tick)) hit(shooter);
  };
  const items = makeRaceItems({ finishZ: FINISH_Z, sites: layout.items, bench:impact,
    slow(target, until, shooter) { if (tick >= target.impactUntil) { target.slowUntil = until; hit(shooter); } } });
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
    p.input = sanitiseInput(m);
    p.last = tick;
    return true;
  }

  function step() {
    for (const p of racers) {
      const s = p.sim;
      if (p.dnf || s.finished) continue;
      const z0 = s.z;
      if (tick - p.last > 30) p.input = sanitiseInput();
      if (tick < p.slowUntil && s.grounded && !s.rocketTicks && !s.purpleDashTicks)
        s.vz = Math.min(s.vz, PLAYER.baseSpeed * .56);
      stepPlayer(s, p.input, tick * SIM.dt, tick < p.impactUntil);
      if (s.purpleFlight) s.purpleUsed = true;
      if (s.falling) p.slowUntil = 0;
      if (!s.grounded || s.falling || s.finished || s.z <= z0) continue;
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
    tick++;
    rockets.resolve(racers, tick);
    items.advance(racers, tick);
  }

  function ranked() {
    return racers.filter(p => !p.dnf && p.sim.finished)
      .sort((a, b) => a.sim.finishTime - b.sim.finishTime || a.seat - b.seat);
  }

  // One shared packet for the field. No account identifiers or server ledger.
  function frame() {
    const visible = items.visible(tick);
    return {
      tick,
      pos: racers.filter(p => !p.dnf).map(p =>
        [p.seat, cm(p.sim.x), cm(p.sim.y), cm(p.sim.z), p.sim.finished ? 1 : 0, ...(tick < p.impactUntil ? [p.impactUntil] : [])]),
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
      return { seat: p.seat, seq: p.seq, held: rockets.has(p.id) ? 'rocket' : items.held(p.id),
        marks: [...p.collected], tokens: p.hits + p.collected.size, slowUntil: p.slowUntil, impactUntil: p.impactUntil, sim: p.sim };
    },
    advance(now) {
      const target = Math.min(tick + 30, Math.floor((Math.min(HEAT_MS, now - startedAt)) * 60 / 1000));
      while (tick < target) step();
    },
  };
}
