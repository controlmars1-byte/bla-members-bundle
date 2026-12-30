// The rules of a race with other people. The server and every phone work them out from this same file, so they agree without waiting for each other.
import { PLAYER, SIM } from "./constants.js";
import { COURSE, DISTRICT_LENGTH, DISTRICT_NAMES, START_SPAWN, clamp, groundAt } from "./course.js";
import { HIT_TICKS, SLOW_TICKS } from "./item-impact.js";
import { stepPlayer } from "./sim.js";

export const isHit = (tick, until) => tick < until && tick >= until - HIT_TICKS;
const isSlow = (tick, until) => tick < until && tick >= until - SLOW_TICKS;

// One step for one racer: the normal rules, the slow-downs from being hit, and a moment after coming back when nobody can bump them.
// In a race with others a fall costs a few seconds: a racer comes back at the start of the last of the ten sections they reached.
export const BACK_TICKS = 90;
export function raceStep(p, input, tick, slowUntil = 0, impactUntil = 0) {
  if (isSlow(tick, slowUntil) && p.grounded && !p.rocketTicks && !p.purpleDashTicks) p.vz = Math.min(p.vz, PLAYER.baseSpeed * 0.56);
  const events = stepPlayer(p, input, tick * SIM.dt, isHit(tick, impactUntil));
  if (p.purpleFlight) p.purpleUsed = true;
  const section = Math.min(DISTRICT_NAMES.length - 1, Math.floor(p.z / DISTRICT_LENGTH));
  if (events.length && events.includes("respawn")) { p.clearUntil = tick + 1 + BACK_TICKS; p.z = Math.max(p.z, (p.section ?? 0) * DISTRICT_LENGTH); }
  else if (!p.falling && section > (p.section ?? 0)) { p.section = section; return events.length ? (events.push("section"), events) : ["section"]; }
  return events;
}

// Where racer number `i` of `n` waits for the start: side by side, from the middle outwards, with more rows only when there are too many for one line.
export function startPlace(i, n) {
  const across = n <= 7 ? n : 11, gap = n <= 7 ? 3 : 2.3, row = Math.floor(i / across), even = Math.min(across, n - row * across) % 2 === 0, k = i % across;
  return { x: START_SPAWN.x + (k % 2 ? 1 : -1) * (even ? Math.floor(k / 2) + 0.5 : Math.ceil(k / 2)) * gap, z: START_SPAWN.z + row * 3.1 };
}

// A pick-up is taken the moment any part of the kart reaches it.
const REACH = 1.9;
export const reaches = (thing, z0, p) => p.y < 1.5 && Math.abs(thing.x - p.x) < REACH && z0 < thing.z + REACH && p.z >= thing.z - REACH;

// ---------- bumping ----------
export const KART = Object.freeze({ wide: 2.1, long: 2.9, high: 1.2 });
const SPARE = 0.8; // the gap left between two karts after a bump
export const canTouch = (p, tick) => !p.falling && !p.finished && !p.courtLiftId && !p.purpleFlight && !p.springShortcut && !(tick < (p.clearUntil ?? 0));

const pace = (p) => (p.hit && p.grounded ? 0.25 : 1), brake = (p) => PLAYER.accel * (p.grounded ? 1 : 0.6);
const shove = (p, far) => (far > 0 ? Math.sqrt(2 * brake(p) * far / pace(p)) + 0.6 : 0);
// Every ten metres of the course: is there a hole here or in the next stretch? Most of it is solid from wall to wall.
const HOLES = Array.from({ length: Math.ceil(SIM.courseLength / 10) + 1 }, (_, i) => COURSE.some((o) => ["spring-pads", "disappearing-tiles", "shot-clock-platform"].includes(o.type) && o.z < i * 10 + 32 && o.z + Math.max(o.length ?? 0, (o.rows ?? 0) * (o.tileSize ?? 0), (o.gapZ ?? 0) + (o.gapLength ?? 0)) > i * 10 - 2));
// How far a racer can be pushed sideways, up to `want`: never into the wall, and never off a piece of track they would have stayed on.
function room(p, way, want, tick) {
  const wall = Math.max(0, SIM.laneHalfWidth - way * p.x), most = Math.min(want, wall); if (!HOLES[Math.floor(Math.max(0, p.z) / 10)]) return most;
  const pc = pace(p), br = brake(p), vzPos = Math.max(0, p.vz) * pc;
  for (let pass = 0; pass < 2; pass++) {
    const far = pass === 0 ? most : Math.min(want / 2, wall);
    if (!(far > 0.05)) continue;
    const v = shove(p, far), stop = v / br;
    let ok = true;
    for (let k = 2; k <= 16; k += 2) {
      const s = k * SIM.dt, z = p.z + vzPos * s, t = (tick + k) * SIM.dt, st = s < stop ? s : stop;
      const x = p.x + way * ((v * st - br * st * st / 2) * pc);
      if (groundAt(p.x, z, t) && !(groundAt(x, z, t) && groundAt(x + way * 0.3, z, t))) { ok = false; break; }
    }
    if (ok) return far;
  }
  return 0;
}

// Two racers at the same step, each { seat, x, y, z, vx, vz, grounded, hit }. Null when they do not touch. Otherwise their new speeds:
// both are pushed apart sideways, and one who came from behind cannot drive through the one in front. Nobody is ever pushed forward.
export function touch(a, b, tick) {
  let swapped = false;
  if (a.seat > b.seat) { const tmp = a; a = b; b = tmp; swapped = true; }
  const dx = b.x - a.x, dz = b.z - a.z, wide = KART.wide - Math.abs(dx), long = KART.long - Math.abs(dz);
  if (wide <= 0 || long <= 0 || Math.abs(b.y - a.y) >= KART.high) return null;
  const pa = pace(a), pb = pace(b);
  const way = Math.abs(dx) < 0.1 ? 1 : Math.sign(dx); if (way * (b.vx * pb - a.vx * pa) > 1) return null; // already on their way apart
  const rear = dz > 0 ? a : b, front = rear === a ? b : a, pRear = rear === a ? pa : pb, pFront = front === a ? pa : pb;
  const behind = long < wide && rear.vz * pRear > front.vz * pFront + 1;
  const need = wide + SPARE, shareA = pa * (behind && a === rear ? 2 : 1), shareB = pb * (behind && b === rear ? 2 : 1);
  const first = room(a, -way, need * shareA / (shareA + shareB), tick), farB = room(b, way, need - first, tick);
  const farA = need - farB > first ? Math.max(first, room(a, -way, need - farB, tick)) : first;
  const rearVz = behind ? Math.min(rear.vz, Math.max(0, front.vz) * pFront * 0.9 / pRear) : 0;
  const outA = { vx: -way * shove(a, farA), vz: behind && a === rear ? rearVz : a.vz };
  const outB = { vx: way * shove(b, farB), vz: behind && b === rear ? rearVz : b.vz };
  return swapped ? [outB, outA] : [outA, outB];
}

// ---------- what others need to know about a racer to guess the next moment ----------
// One number: how they are moving, and above that for how many more steps they will stand still after hitting something.
export const MODE = Object.freeze({ air: 1, script: 2, still: 4, clear: 8, steady: 16, fall: 32 }), WAIT = 64;
export const modeOf = (p, tick, slowUntil = 0) => (p.grounded ? 0 : MODE.air) | (p.springShortcut || p.purpleFlight ? MODE.script : 0) | (p.courtLiftId ? MODE.still : 0)
  | (canTouch(p, tick) ? 0 : MODE.clear) | (p.rocketTicks > 0 || p.purpleDashTicks > 0 || isSlow(tick, slowUntil) ? MODE.steady : 0) | (p.falling ? MODE.fall : 0) | WAIT * Math.max(0, Math.ceil((p.stun ?? 0) / SIM.dt - 0.001));

// One step of a racer whose controls are on somebody else's phone: the same steering and speed rules, without the course. `g.wait` counts the
// steps they still have to stand.
export function coast(g, steer, mode, hit) {
  const dt = SIM.dt, most = PLAYER.accel * dt * (g.air ? 0.6 : 1), slow = hit && !g.air ? 0.25 : 1; if (g.wait > 0) g.wait--;
  if (mode & MODE.script) { g.x += g.vx * dt; g.y = Math.max(0, g.y + g.vy * dt); g.z += Math.min(g.vz, 42) * dt; return g; }
  if (mode & MODE.fall) g.vx = g.vz = 0;
  else { const go = !(g.wait > 0 || mode & MODE.still); g.vx += clamp((go ? steer * PLAYER.strafeSpeed : 0) - g.vx, -most, most); if (!go || !(mode & MODE.steady)) g.vz += clamp((go ? PLAYER.baseSpeed : 0) - g.vz, -most, most); }
  g.x = clamp(g.x + g.vx * dt * slow, -SIM.laneHalfWidth, SIM.laneHalfWidth); g.z += g.vz * dt * slow;
  if (g.air) { g.vy += PLAYER.gravity * dt; g.y += g.vy * dt; if (g.y <= 0 && !(mode & MODE.fall)) { g.y = g.vy = 0; g.air = false; } }
  return g;
}
