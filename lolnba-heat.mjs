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
// Three rockets per race. The leading opponent at launch stays locked during flight.
const ROCKET_HOLD_TICKS = Math.round(3 / SIM.dt);
export const ROCKET_SECONDS = Object.freeze([60, 120, 180]);
// Every racer's last second, step by step. Bumps are worked out at the same step for both racers, and one of them may already be further on.
const KEEP = 64, KEEP_MASK = KEEP - 1;
const MARK_BUCKET_COUNT = ((Math.ceil(FINISH_Z) + 64) >> 5) + 1;
const MARK_BUCKETS = new Array(MARK_BUCKET_COUNT).fill(null);
for (let i = 0; i < marks.length; i++) {
  const b = Math.max(0, Math.min(MARK_BUCKET_COUNT - 1, Math.floor(marks[i].z) >> 5));
  const entry = { x: marks[i].x, z: marks[i].z, i };
  if (!MARK_BUCKETS[b]) MARK_BUCKETS[b] = [entry];
  else MARK_BUCKETS[b].push(entry);
}

function copySim(s, d) {
  d.characterId = s.characterId; d.padSeed = s.padSeed;
  d.springShortcut = s.springShortcut ? { ...s.springShortcut } : null;
  d.purpleFlight = s.purpleFlight ? { ...s.purpleFlight } : null;
  d.purpleDashTicks = s.purpleDashTicks; d.purpleUsed = s.purpleUsed;
  d.x = s.x; d.y = s.y; d.z = s.z;
  d.vx = s.vx; d.vy = s.vy; d.vz = s.vz;
  d.grounded = s.grounded; d.falling = s.falling; d.courtLiftId = s.courtLiftId;
  d.dive = s.dive; d.diveCd = s.diveCd; d.stun = s.stun;
  d.jumpHeld = s.jumpHeld; d.diveHeld = s.diveHeld;
  d.checkpointReached = s.checkpointReached;
  d.rocketUsed = s.rocketUsed; d.rocketTicks = s.rocketTicks;
  d.finished = s.finished; d.finishTime = s.finishTime;
  d.hits = s.hits; d.falls = s.falls; d.facing = s.facing;
  if (s.section !== undefined || d.section !== undefined) d.section = s.section;
  if (s.clearUntil !== undefined || d.clearUntil !== undefined) d.clearUntil = s.clearUntil;
  if (s.purplePerfect !== undefined || d.purplePerfect !== undefined) d.purplePerfect = s.purplePerfect;
  return d;
}

const bodyA = { seat: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, grounded: true, hit: false };
const bodyB = { seat: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, grounded: true, hit: false };
const xBandOf = x => { const b = Math.floor((x + 16) * 0.25); return b < 0 ? 0 : b > 7 ? 7 : b; };

export function makeHeat(entries, startedAt, seed = randomInt(0x100000000), { turtleRoll = () => randomInt(10), wildRoll = () => randomInt(1000) / 1000 } = {}) {
  let tick = 0;
  const N = entries.length, crowd = N > 1, bumps = [], shaken = new Set(), rocketsOut = [], ballHits = [], balls = makeBallPlay();
  const WORDS = (N + 31) >> 5;
  // Who was where at each of the last steps, as plain numbers: 8 lanes across and 8 stretches of 4 metres along (used again every 32 metres), one bit for
  // each racer. Most pairs are ruled out by two ANDs, so a hundred racers cost little more than a few. (Carbon, 29 December 2026)
  const slotTick = crowd ? new Int32Array(KEEP * N).fill(-1) : null;
  const slotZ = crowd ? new Float64Array(KEEP * N) : null;
  const slotX = crowd ? new Float64Array(KEEP * N) : null;
  const slotXLane = crowd ? new Int8Array(KEEP * N).fill(-1) : null;
  const slotZCell = crowd ? new Int8Array(KEEP * N).fill(-1) : null;
  const xLaneBits = crowd ? new Uint32Array(KEEP * 8 * WORDS) : null;
  const zCellBits = crowd ? new Uint32Array(KEEP * 8 * WORDS) : null;

  function clearSlot(slot, rIdx) {
    const idx = slot * N + rIdx, xl = slotXLane[idx];
    if (xl >= 0) {
      const w = rIdx >> 5, mask = ~(1 << (rIdx & 31));
      xLaneBits[(slot * 8 + xl) * WORDS + w] &= mask;
      zCellBits[(slot * 8 + slotZCell[idx]) * WORDS + w] &= mask;
      slotXLane[idx] = -1;
    }
    slotTick[idx] = -1;
  }

  const racers = entries.map(({ uid, seat, avatar, live }, i) => ({
    uid, seat, avatar, idx: i, id: String(seat), sim: Object.assign(makePlayerState(avatar, seed), startPlace(i, N)), input: sanitiseInput(),
    seq: -1, impactUntil: 0, slowUntil: 0, collected: new Set(), hits: 0, dnf: false, last: -1,
    // `tick` counts this racer's own steps. `heard` is how far their phone says it has got; without it they simply keep the server's time.
    tick: 0, goal: 0, heard: live ? 0 : Infinity, queue: [], qHead: 0,
    log: crowd ? new Array(KEEP) : [],
    pool: crowd ? new Array(KEEP) : null,
    bumpedAt: 0, blastedAt: 0,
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
    p.impactUntil = p.slowUntil = 0; p.blastedAt = p.tick;
    if (crowd) {
      p.log.fill(undefined);
      for (let s = 0; s < KEEP; s++) clearSlot(s, p.idx);
    } else p.log = [];
    shaken.add(p.uid);
  }
  const items = makeRaceItems({ finishZ: FINISH_Z, sites: pads, bench:impact, takes:reaches, aimed:true, turtleRoll,
    slow(target, until, shooter) { if (target.tick >= target.impactUntil) { target.slowUntil = target.tick + until - tick; hit(shooter); } } });
  const rockets = makeLeaderPickupRound({ bench:impact, always:true, wild:true, wildRoll });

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
    if (p.queue.length - p.qHead > 120) p.qHead++;
    if (p.qHead > 64) { p.queue.splice(0, p.qHead); p.qHead = 0; }
    return true;
  }

  function drive(p) {
    const s = p.sim, z0 = s.z, n = p.tick + 1, slot = n & KEEP_MASK, again = crowd ? p.log[slot] : undefined;
    if (again?.n === n) p.input = again.input; // the same moment once more, after a bump: the same controls
    else {
      while (p.qHead < p.queue.length && p.queue[p.qHead].at <= p.tick) p.input = p.queue[p.qHead++].input;
      if (p.qHead === p.queue.length && p.qHead > 0) { p.queue.length = 0; p.qHead = 0; }
      if (p.tick - p.last > 30) p.input = sanitiseInput();
    }
    raceStep(s, p.input, p.tick, p.slowUntil, p.impactUntil);
    p.tick = n;
    if (crowd) {
      let entry = p.pool[slot];
      if (!entry) entry = p.pool[slot] = { n: 0, input: null, sim: makePlayerState(p.avatar, seed) };
      entry.n = n; entry.input = p.input; copySim(s, entry.sim);
      p.log[slot] = entry;
      const rIdx = p.idx, idx = slot * N + rIdx;
      clearSlot(slot, rIdx);
      if (canTouch(s, n)) {
        const xl = xBandOf(s.x), zc = Math.floor(s.z * 0.25) & 7, w = rIdx >> 5, bit = 1 << (rIdx & 31);
        slotTick[idx] = n;
        slotZ[idx] = s.z;
        slotX[idx] = s.x;
        slotXLane[idx] = xl;
        slotZCell[idx] = zc;
        xLaneBits[(slot * 8 + xl) * WORDS + w] |= bit;
        zCellBits[(slot * 8 + zc) * WORDS + w] |= bit;
      }
    }
    if (s.falling) p.slowUntil = 0;
    if (s.falling || s.finished || s.z <= z0) return;
    if (s.grounded && !rockets.has(p.id) && !items.held(p.id) && !items.collect(p, z0, tick)) {
      for (let i = 0; i < rocketsOut.length; i++) {
        const r = rocketsOut[i];
        if (rockets.available(r.id) && reaches(r, z0, s)) { rockets.collect(p, r.id, tick + 1 + ROCKET_HOLD_TICKS); break; }
      }
    }
    if (s.y < 1.5) {
      const b0 = Math.max(0, Math.floor(z0 - 2) >> 5), b1 = Math.min(MARK_BUCKET_COUNT - 1, Math.floor(s.z + 2) >> 5);
      for (let b = b0; b <= b1; b++) {
        const list = MARK_BUCKETS[b];
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const mark = list[i];
          if (reaches(mark, z0, s)) p.collected.add(mark.i);
        }
      }
    }
  }

  // Racer p has just reached a step. Compare it with everybody who has been there too. Someone further on is taken back to that step, bumped there,
  // and driven forward again with the controls already received, so both racers are bumped at the same moment of the race whoever's news was late.
  function meet(p) {
    const n = p.tick, ps = p.sim;
    if (!canTouch(ps, n)) return;
    const px = ps.x, py = ps.y, pz = ps.z, slot = n & KEEP_MASK, base = slot * N, pIdx = p.idx;
    const xl0 = xBandOf(px - KART.wide), xl1 = xBandOf(px + KART.wide);
    const zc0 = Math.floor((pz - KART.long) * 0.25), zc1 = Math.floor((pz + KART.long) * 0.25);
    const slotBase8 = slot * 8;
    bodyA.seat = p.seat; bodyA.x = px; bodyA.y = py; bodyA.z = pz; bodyA.grounded = ps.grounded; bodyA.hit = isHit(n, p.impactUntil);
    for (let w = 0; w < WORDS; w++) {
      let xm = 0, zm = 0;
      for (let xl = xl0; xl <= xl1; xl++) xm |= xLaneBits[(slotBase8 + xl) * WORDS + w];
      if (!xm) continue;
      for (let zc = zc0; zc <= zc1; zc++) zm |= zCellBits[(slotBase8 + (zc & 7)) * WORDS + w];
      let mask = xm & zm;
      if (w === (pIdx >> 5)) mask &= ~(1 << (pIdx & 31));
      while (mask !== 0) {
        const lsb = mask & -mask;
        const i = (w << 5) + (31 - Math.clz32(lsb));
        mask ^= lsb;
        if (slotTick[base + i] !== n || Math.abs(slotZ[base + i] - pz) >= KART.long || Math.abs(slotX[base + i] - px) >= KART.wide) continue;
        const q = racers[i];
        if (q.dnf || q.tick < n) continue;
        const then = q.log[slot];
        if (!then || then.n !== n) continue;
        const qs = then.sim;
        if (Math.abs(qs.y - py) >= KART.high) continue;
        bodyA.vx = ps.vx; bodyA.vz = ps.vz;
        bodyB.seat = q.seat; bodyB.x = qs.x; bodyB.y = qs.y; bodyB.z = qs.z; bodyB.vx = qs.vx; bodyB.vz = qs.vz; bodyB.grounded = qs.grounded; bodyB.hit = isHit(n, q.impactUntil);
        const both = touch(bodyA, bodyB, n);
        if (!both) continue;
        ps.vx = both[0].vx; ps.vz = both[0].vz;
        const pLogSim = p.log[slot].sim; pLogSim.vx = both[0].vx; pLogSim.vz = both[0].vz;
        qs.vx = both[1].vx; qs.vz = both[1].vz;
        if (q.tick === n) { q.sim.vx = both[1].vx; q.sim.vz = both[1].vz; }
        else { copySim(qs, q.sim); q.tick = n; }
        // Two karts rubbing along together are one bump, not sixty a second.
        const fp = !p.bumpedAt || n - p.bumpedAt > 10, fq = !q.bumpedAt || n - q.bumpedAt > 10;
        if (!fp && !fq) continue;
        if (fp) { p.bumpedAt = n; shaken.add(p.uid); }
        if (fq) { q.bumpedAt = n; shaken.add(q.uid); }
        bumps.push({ n, seats: [p.seat, q.seat], x: [ps.x, q.sim.x], z: [ps.z, q.sim.z] }); if (bumps.length > 400) bumps.splice(0, 200);
      }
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
    const { q, k } = first; copySim(q.log[k % KEEP].sim, q.sim); q.tick = k; roll(q);
  }

  // Always the racer who is furthest back in time first, so two racers are only ever compared at the same step.
  // A bump or a ball never takes anybody further back than the step after this one, so one pass from the lowest step to the highest is enough.
  function run() {
    let min = Infinity, max = 0;
    for (let i = 0; i < N; i++) {
      const q = racers[i];
      if (q.dnf) continue;
      // Everybody counts for the last step, also those who are there already: a bump can take them back, and they have to come all the way again.
      if (q.goal > max) max = q.goal;
      if (!q.sim.finished && q.tick < q.goal && q.tick < min) min = q.tick;
    }
    for (let m = min; m < max; m++) {
      for (let i = 0; i < N; i++) {
        const p = racers[i];
        if (!p.dnf && !p.sim.finished && p.tick === m && m < p.goal) {
          drive(p);
          if (crowd) meet(p);
          roll(p);
        }
      }
    }
  }

  // It appears on the next rocket spot in front of the racer in the middle, so whoever is behind has the better chance of it. When they are too
  // near the finish for that, it appears in front of the last one.
  // A member racing alone gets them too. With nobody to hit, a launch goes up into the air and is spent.
  function bringRocket() {
    const next = ROCKET_SECONDS[rocketsOut.length];
    if (next === undefined || tick < next / SIM.dt) return;
    const going = racers.filter(r => !r.dnf && !r.sim.finished).sort((a, b) => a.sim.z - b.sim.z);
    if (!going.length) return;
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
      shots: [...visible.turtles.map(b => [0, cm(b.x), cm(b.z), cm(b.dx * 10), cm(b.dz * 10), cm(b.y), cm(b.dy * 10), b.remaining]),
        // A rocket in the air: where and when it was fired, and at whom. Each phone draws the flight to where it sees that racer.
        ...rockets.flying().map(b => [1, cm(b.from.x), cm(b.from.z), cm(b.startY), b.firedAt, Number(b.target), Number(b.shooter),
          // With nobody to hit, where it comes down.
          ...(b.land ? [cm(b.land.x), cm(b.land.z)] : [])]),
        ...visible.beams.map(b => [2, cm(b.x), cm(b.z), cm(b.toX), cm(b.toZ)])],
    };
  }

  return { startedAt, seed, racers, seats, control, ranked, frame, bumps, rocketsOut, ballHits,
    get tick() { return tick; },
    // Members who were just bumped or hit by a rocket. Their phones are told straight away.
    shaken() { const list = [...shaken]; shaken.clear(); return list; },
    self(p) {
      const rocket = rockets.has(p.id), { n, sim } = settled(p);
      return { tick: n, now: tick, seat: p.seat, seq: p.seq, held: rocket ? 'rocket' : items.held(p.id), ...(rocket ? {
          aim: rockets.canFire(p, racers), rocketSeconds: Math.ceil((rockets.deadline(p.id)-tick)*SIM.dt)
        } : {}),
        marks: [...p.collected], tokens: p.hits + p.collected.size, slowUntil: p.slowUntil, impactUntil: p.impactUntil, bumpedAt: p.bumpedAt, blastedAt: p.blastedAt, sim };
    },
    advance(now) {
      const target = Math.min(tick + 30, Math.floor((Math.min(HEAT_MS, now - startedAt)) * 60 / 1000));
      while (tick < target) step();
    },
  };
}
