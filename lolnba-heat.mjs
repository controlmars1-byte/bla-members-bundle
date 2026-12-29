// Server-owned state. Remote clients supply controls, never physics or results.
import { randomInt } from 'node:crypto';
import { FINISH_Z } from './site/game/shared/course.js';
import { SIM } from './site/game/shared/constants.js';
import { makePlayerState, sanitiseInput } from './site/game/shared/sim.js';
import { KART, canTouch, isHit, modeOf, raceStep, reaches, startPlace, touch } from './site/game/shared/race-step.js';
import { ARM_TICKS, makeBallPlay } from './site/game/shared/loose-balls.js';
import { makeRaceItems } from './site/game/tournament/race-items.js';
import { makeLeaderPickupRound } from './site/game/tournament/leader-pickup.js';
import { playtestPickupSites } from './site/game/tournament/race-layout.js';

import { HIT_TICKS, applyItemImpact } from './site/game/shared/item-impact.js';
const cm = n => Math.round(n * 100), dm = n => Math.round(n * 10);
const { items: pads, crates: rocketPlaces } = playtestPickupSites(FINISH_Z);
const marks = pads.filter((_, i) => i % 3 === 0).map(({ z }, i) => ({ x: i % 2 ? 8 : -8, z }));
export const track = Object.freeze({ items: pads, marks });
export const HEAT_MS = 240000;
// A phone's controls arrive a moment after they were pressed. Each racer is therefore driven on their own clock, step for step with their phone, and
// may run this many steps (half a second) behind the server. A racer who goes quiet for longer is driven on without them.
export const LATE = 30;
// Three rockets a race, one at each of these seconds (owner, 29 December 2026). Whoever is in first when one lands goes back to the start.
export const ROCKET_SECONDS = Object.freeze([60, 120, 180]);
// Every racer's last second, step by step. Bumps are worked out at the same step for both racers, and one of them may already be further on.
const KEEP = 64;
const copy = s => ({ ...s, springShortcut: s.springShortcut && { ...s.springShortcut }, purpleFlight: s.purpleFlight && { ...s.purpleFlight } });

export function makeHeat(entries, startedAt, seed = randomInt(0x100000000)) {
  let tick = 0;
  const crowd = entries.length > 1, bumps = [], shaken = new Set(), rocketsOut = [], ballHits = [], balls = makeBallPlay();
  const racers = entries.map(({ uid, seat, avatar, live }, i) => ({
    uid, seat, avatar, id: String(seat), sim: Object.assign(makePlayerState(avatar, seed), startPlace(i, entries.length)), input: sanitiseInput(),
    seq: -1, impactUntil: 0, slowUntil: 0, collected: new Set(), hits: 0, dnf: false, last: -1,
    // `tick` counts this racer's own steps. `heard` is how far their phone says it has got; without it they simply keep the server's time.
    tick: 0, goal: 0, heard: live ? 0 : Infinity, queue: [], log: [], bumpedAt: 0, blastedAt: 0,
  }));
  const seats = new Map(racers.map(p => [p.uid, p]));
  const ids = new Map(racers.map(p => [p.id, p]));
  function hit(shooter) {
    const p = ids.get(shooter);
    if (p && !p.dnf) p.hits++;
  }
  const impact = (target, kind, shooter) => {
    if (kind === 'leader-rocket') { blast(target); hit(shooter); }
    else if (applyItemImpact(target, target.tick)) hit(shooter);
  };
  // Thrown up by the rocket, then back at the start line, as if their race had only just begun.
  function blast(p) {
    Object.assign(p.sim, { courtLiftId: null, springShortcut: null, purpleFlight: null, falling: true, grounded: false, vy: p.sim.falling ? p.sim.vy : 9, dive: 0, stun: 0,
      section: 0, checkpointReached: false, rocketUsed: false, rocketTicks: 0, purpleUsed: false, purpleDashTicks: 0 });
    p.impactUntil = p.slowUntil = 0; p.blastedAt = p.tick; p.log = [];
    shaken.add(p.uid);
  }
  const items = makeRaceItems({ finishZ: FINISH_Z, sites: pads, bench:impact, takes:reaches, aimed:true,
    slow(target, until, shooter) { if (target.tick >= target.impactUntil) { target.slowUntil = target.tick + until - tick; hit(shooter); } } });
  const rockets = makeLeaderPickupRound({ bench:impact, always:true });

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
    const s = p.sim, z0 = s.z, n = p.tick + 1, again = p.log[n % KEEP];
    if (again?.n === n) p.input = again.input; // the same moment once more, after a bump: the same controls
    else {
      while (p.queue.length && p.queue[0].at <= p.tick) p.input = p.queue.shift().input;
      if (p.tick - p.last > 30) p.input = sanitiseInput();
    }
    raceStep(s, p.input, p.tick, p.slowUntil, p.impactUntil);
    p.tick = n;
    if (crowd) p.log[n % KEEP] = { n, input: p.input, sim: copy(s) };
    if (s.falling) p.slowUntil = 0;
    if (s.falling || s.finished || s.z <= z0) return;
    if (s.grounded && !rockets.has(p.id) && !items.held(p.id) && !items.collect(p, z0, tick)) {
      const rocket = rocketsOut.find(r => rockets.available(r.id) && reaches(r, z0, s));
      if (rocket) rockets.collect(p, rocket.id);
    }
    marks.forEach((mark, i) => { if (reaches(mark, z0, s)) p.collected.add(i); });
  }

  // Racer p has just reached a step. Compare it with everybody who has been there too. Someone further on is taken back to that step, bumped there,
  // and driven forward again with the controls already received, so both racers are bumped at the same moment of the race whoever's news was late.
  const body = (p, s, n) => ({ seat: p.seat, x: s.x, y: s.y, z: s.z, vx: s.vx, vz: s.vz, grounded: s.grounded, hit: isHit(n, p.impactUntil) });
  function meet(p) {
    const n = p.tick;
    if (!canTouch(p.sim, n)) return;
    for (const q of racers) {
      if (q === p || q.dnf || q.tick < n) continue;
      const then = q.log[n % KEEP];
      if (then?.n !== n || Math.abs(then.sim.z - p.sim.z) >= KART.long || !canTouch(then.sim, n)) continue;
      const both = touch(body(p, p.sim, n), body(q, then.sim, n), n);
      if (!both) continue;
      Object.assign(p.sim, both[0]); Object.assign(p.log[n % KEEP].sim, both[0]); Object.assign(then.sim, both[1]);
      q.sim = copy(then.sim); q.tick = n;
      // Two karts rubbing along together are one bump, not sixty a second.
      const fresh = [p, q].filter(r => n - r.bumpedAt > 10 || !r.bumpedAt); if (!fresh.length) continue;
      for (const r of fresh) { r.bumpedAt = n; shaken.add(r.uid); }
      bumps.push({ n, seats: [p.seat, q.seat], x: [p.sim.x, q.sim.x], z: [p.sim.z, q.sim.z] }); if (bumps.length > 400) bumps.splice(0, 200);
    }
  }

  // Racer p has just reached a step: did it touch a loose ball, or did one that somebody else had knocked away hit it?
  const rolling = (p, s, n) => ({ seat: p.seat, x: s.x, y: s.y, z: s.z, vz: s.vz, can: canTouch(s, n), hurt: isHit(n, p.impactUntil) });
  function roll(p) {
    const n = p.tick, got = balls.step(rolling(p, p.sim, n), n, () => racers.filter(q => q !== p && !q.dnf && Math.abs(q.sim.z - p.sim.z) < 80).map(q => {
      const then = q.log[n % KEEP]; if (then?.n === n) return rolling(q, then.sim, n); // they have been there already; the others are nearly there
      const s = rolling(q, q.sim, n); s.z += s.vz * SIM.dt * (n - q.tick); return s;
    }));
    if (!got) return;
    got.flight.told = tick;
    if (got.hurt) { applyItemImpact(p, n); shaken.add(p.uid); ballHits.push({ n, seat: p.seat }); }
    // Everybody close by hears of it at once. Somebody who is already further on may have been in its way: then they go back to that moment.
    let first = null;
    for (const q of racers) {
      if (q === p || q.dnf || Math.abs(q.sim.z - p.sim.z) > 60) continue;
      if (Math.abs(q.sim.z - p.sim.z) < 20) shaken.add(q.uid);
      for (let k = n + ARM_TICKS; k <= q.tick && !(first?.k <= k); k++) { const then = q.log[k % KEEP]; if (then?.n === k && balls.hits(got.flight, rolling(q, then.sim, k), k)) first = { q, k }; }
    }
    if (!first) return;
    const { q, k } = first; q.sim = copy(q.log[k % KEEP].sim); q.tick = k; roll(q);
  }

  // Always the racer who is furthest back in time first, so two racers are only ever compared at the same step.
  function run() {
    for (;;) {
      let p = null;
      for (const q of racers) if (!q.dnf && !q.sim.finished && q.tick < q.goal && (!p || q.tick < p.tick)) p = q;
      if (!p) return;
      drive(p);
      if (crowd) meet(p);
      roll(p);
    }
  }

  // It appears on the next rocket spot in front of the racer in the middle, so whoever is behind has the better chance of it. When they are too
  // near the finish for that, it appears in front of the last one.
  function bringRocket() {
    const next = ROCKET_SECONDS[rocketsOut.length], going = racers.filter(r => !r.dnf && !r.sim.finished).sort((a, b) => a.sim.z - b.sim.z);
    if (!crowd || next === undefined || tick < next / SIM.dt || going.length < 2) return;
    const ahead = p => rocketPlaces.find(c => c.z >= p.sim.z + 65 && !rocketsOut.some(r => r.z === c.z)), place = ahead(going[Math.floor((going.length - 1) / 2)]) ?? ahead(going[0]);
    if (place) rocketsOut.push({ id: rocketsOut.length + 1, x: place.x, z: place.z });
  }

  function step() {
    for (const p of racers) p.goal = Math.max(p.tick, p.heard === Infinity ? tick + 1 : Math.max(Math.min(p.heard, tick + 1), tick + 1 - LATE));
    run();
    tick++;
    bringRocket();
    rockets.resolve(racers, tick);
    items.advance(racers, tick);
    if (tick % 30 === 0) balls.tidy(tick);
  }

  // Where a racer was at the last step that nothing can change any more: everybody close by has been driven that far too.
  function settled(p) {
    let n = p.tick;
    if (!p.sim.finished) for (const q of racers) if (q !== p && !q.dnf && !q.sim.finished && q.tick < n && Math.abs(q.sim.z - p.sim.z) < 30) n = q.tick;
    const then = n < p.tick && p.log[n % KEEP];
    return then?.n === n ? then : { n: p.tick, sim: p.sim };
  }

  // Finishers first, by their time. If the clock runs out, everybody else is placed by how far along they are at that moment, the same place
  // their screen was showing.
  function ranked() {
    const far = p => p.sim.finished ? Infinity : p.sim.z;
    return racers.filter(p => !p.dnf).sort((a, b) => (a.sim.finished && b.sim.finished ? a.sim.finishTime - b.sim.finishTime : far(b) - far(a)) || a.seat - b.seat);
  }

  // [seat, x, y, z, finished, flipping until, steps behind the server's clock, speed across, up, along, steering, how they are moving, last bump]
  function row(p) {
    const s = p.sim, at = [p.seat, cm(s.x), cm(s.y), cm(s.z)];
    if (s.finished) return [...at, 1];
    const flip = p.tick < p.impactUntil ? p.impactUntil : p.blastedAt && p.tick < p.blastedAt + HIT_TICKS ? p.blastedAt + HIT_TICKS : 0;
    const was = (s.springShortcut || s.purpleFlight) && p.log[(p.tick - 1) % KEEP], v = was?.n === p.tick - 1 ? k => (s[k] - was.sim[k]) / SIM.dt : k => s['v' + k];
    return [...at, 0, flip, tick - p.tick, dm(v('x')), dm(v('y')), dm(v('z')), Math.round(p.input.x * 20), modeOf(s, p.tick, p.slowUntil), p.bumpedAt > p.tick - 45 ? p.bumpedAt : 0];
  }
  // One shared packet for the field. No account identifiers or server ledger.
  function frame() {
    const visible = items.visible(tick);
    return {
      tick,
      pos: racers.filter(p => !p.dnf).map(row),
      out: pads.flatMap((a, i) => visible.pads.some(b => a.z === b.z) ? [] : [i]),
      rockets: rocketsOut.filter(r => rockets.available(r.id)).map(r => [r.id, r.x, r.z]),
      // Balls that were knocked away in the last second. Each phone keeps them going from there.
      balls: balls.flights.filter(f => f.told > tick - 60).map(f => f.row),
      shots: [...visible.turtles.map(b => [0, cm(b.x), cm(b.z), cm(b.dx * 10), cm(b.dz * 10)]),
        // A rocket in the air: where and when it was fired, and at whom. Each phone draws the flight to where it sees that racer.
        ...rockets.flying().map(b => [1, cm(b.from.x), cm(b.from.z), cm(b.startY), b.firedAt, Number(b.target)]),
        ...visible.beams.map(b => [2, cm(b.x), cm(b.z), cm(b.toX), cm(b.toZ)])],
    };
  }

  return { startedAt, seed, racers, seats, control, ranked, frame, bumps, rocketsOut, ballHits,
    get tick() { return tick; },
    // Members who were just bumped or hit by a rocket. Their phones are told straight away.
    shaken() { const list = [...shaken]; shaken.clear(); return list; },
    self(p) {
      const rocket = rockets.has(p.id), { n, sim } = settled(p);
      return { tick: n, now: tick, seat: p.seat, seq: p.seq, held: rocket ? 'rocket' : items.held(p.id), ...(rocket ? { aim: rockets.canFire(p, racers) } : {}),
        marks: [...p.collected], tokens: p.hits + p.collected.size, slowUntil: p.slowUntil, impactUntil: p.impactUntil, bumpedAt: p.bumpedAt, blastedAt: p.blastedAt, sim };
    },
    advance(now) {
      const target = Math.min(tick + 30, Math.floor((Math.min(HEAT_MS, now - startedAt)) * 60 / 1000));
      while (tick < target) step();
    },
  };
}
