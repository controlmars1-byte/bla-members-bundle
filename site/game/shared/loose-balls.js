// The loose sports balls on the court. Touch one and it flies off, and nothing happens to you. In a race with others that ball can then hit
// somebody else, who flips and slows down as from a turtle. The server and every phone work it out from this same file, step for step.
import { SIM } from "./constants.js";
import { COURSE, FINISH_Z } from "./course.js";

export const KINDS = ["basketball", "tennis", "baseball", "golf", "soccer"];
export const LOOSE_SIZE = { basketball: 0.75, tennis: 0.58, baseball: 0.56, golf: 0.46, soccer: 0.72 };
const TAU = Math.PI * 2, noise = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

// The pieces of court that never move or open, up to `to`. The gaps are left to the obstacles that fill them.
export function solidCourt(to, course = COURSE) {
  const pieces = []; let z0 = -60;
  for (const def of course) {
    if (def.type === "spring-pads") { pieces.push([z0, def.z + def.gapZ]); z0 = def.z + def.gapZ + def.gapLength; }
    if (def.type === "disappearing-tiles") { pieces.push([z0, def.z]); z0 = def.z + def.rows * def.tileSize; }
    if (def.type === "shot-clock-platform") { pieces.push([z0, def.z]); z0 = def.z + def.length; }
  }
  pieces.push([z0, to]); return pieces;
}
// Where the loose balls wait: on solid court only, clear of every obstacle, the start and the finish.
export function looseBalls(segments, course, half, finishZ) {
  const out = [];
  for (let i = 0, z = 26; z < finishZ - 30; i++, z += 4.5 + noise(i) * 4) {
    if (!segments.some(([a, b]) => z > a + 3 && z < b - 3) || course.some((d) => z > d.z - 9 && z < d.z + d.length + 9)) continue;
    const kind = KINDS[i % KINDS.length];
    out.push({ kind, r: LOOSE_SIZE[kind], x: (noise(i + 90) * 2 - 1) * (half - 1), z, seed: noise(i + 40) * TAU, hop: i % 3 === 0 ? 0 : 0.5 + noise(i + 7) * 1.1 });
  }
  return out;
}
export const BALLS = Object.freeze(looseBalls(solidCourt(FINISH_Z + 240), COURSE, SIM.laneHalfWidth, FINISH_Z));

// Where a ball is before anyone touches it.
export function restingBall(b, time, still) {
  const beat = still ? 0 : Math.abs(Math.sin(time * 2.6 + b.seed));
  return { x: b.x + (still ? 0 : Math.sin(time * 0.7 + b.seed) * 0.5), y: b.r + b.hop * beat, z: b.z };
}
// A racer at `p` going past at `speed`: the push the ball gets, or null if they missed each other.
export function knock(at, r, p, speed) {
  const dx = at.x - p.x, dy = at.y - (p.y + 0.8), dz = at.z - p.z;
  if (Math.abs(dz) > 1.3 + r || Math.hypot(dx, dz) > 0.75 + r || Math.abs(dy) > 1.1 + r) return null;
  const side = Math.abs(dx) < 0.08 ? (at.z % 2 < 1 ? 1 : -1) : Math.sign(dx);
  return { x: side * (1.5 + Math.abs(dx) * 4), y: 4 + r * 3, z: Math.max(6, speed * 1.5) }; // mostly ahead, so a racer in front can be aimed at
}
// The next moment of a ball in the air: it falls, and bounces on the court. Past the edge there is nothing to bounce on.
export function bounce(f, r, half, dt) {
  f.vy -= 22 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
  if (f.y < r && Math.abs(f.x) < half + 1) { f.y = r; f.vy = Math.abs(f.vy) * 0.6; }
}

// ---------- in a race with others ----------
// A ball flies for three seconds after the first touch and is then back in its place. It bounces off everybody it hits and flies on, and it can hit
// each of the others once, but never whoever knocked it away. For a moment after every touch it cannot hurt anybody, so two racers who reach the same
// ball together are both safe.
export const FLY_TICKS = 180, ARM_TICKS = 8;
const CELL = 4, NONE = [], cells = [];
BALLS.forEach((b, i) => { for (let c = Math.floor((b.z - 2.2) / CELL); c <= Math.floor((b.z + 2.2) / CELL); c++) (cells[c] ??= []).push(i); });

// The way from one touch to the next, as one row of whole numbers: the ball, the step it starts, whose touch it was, the step of the very first touch,
// the place in centimetres and the speed in decimetres a second. The server uses the same rounded numbers as the phones, so the ball is in the same
// place for everybody.
function flight(row) {
  const [ball, n, by, first] = row, f = { x: row[4] / 100, y: row[5] / 100, z: row[6] / 100, vx: row[7] / 10, vy: row[8] / 10, vz: row[9] / 10 }, path = new Float32Array((FLY_TICKS + 1) * 3);
  for (let k = 0; k <= FLY_TICKS; k++) { path[k * 3] = f.x; path[k * 3 + 1] = f.y; path[k * 3 + 2] = f.z; bounce(f, BALLS[ball].r, SIM.laneHalfWidth, SIM.dt); }
  return { row, ball, n, by, first, end: first + FLY_TICKS, path, sure: false, told: 0 };
}
const place = (f, n) => { const k = Math.min(FLY_TICKS, Math.max(0, n - f.n)), a = Math.floor(k), b = Math.min(FLY_TICKS, a + 1), t = k - a, v = (i) => f.path[a * 3 + i] + (f.path[b * 3 + i] - f.path[a * 3 + i]) * t; return { x: v(0), y: v(1), z: v(2) }; };

// A ball leans towards the closest racer in front of whoever knocked it away, so hitting somebody is more than luck. They can still steer clear.
const LEAN = 0.6, SIGHT = 40, SIDE = 9;
function aim(at, push, by, near) {
  let gap = SIGHT, to = null; for (const q of near) { const d = q.z - at.z; if (q.seat !== by && q.can && d > 3 && d < gap) { gap = d; to = q; } }
  if (!to) return push; const need = (to.x - at.x) * Math.max(6, push.z - to.vz) / gap;
  return { ...push, x: push.x + (Math.max(-SIDE, Math.min(SIDE, need)) - push.x) * LEAN };
}

export function makeBallPlay() {
  const up = new Map(); // ball -> its flights, the oldest first
  const add = (f) => { const list = up.get(f.ball); if (list) { list.push(f); list.sort((a, b) => a.n - b.n); } else up.set(f.ball, [f]); return f; };
  const launch = (ball, n, by, first, at, push) => add(flight([ball, n, by, first, ...[at.x, at.y, at.z].map((v) => Math.round(v * 100)), ...[push.x, push.y, push.z].map((v) => Math.round(v * 10))]));
  // Does this flight hit racer `q` at step n? A racer is { seat, x, y, z, vz, can, hurt }: `can` be touched at all, and is already `hurt`.
  const safe = (f, seat) => up.get(f.ball)?.some((g) => g.first === f.first && g.n <= f.n && g.by === seat);
  const hits = (f, q, n) => q.can && !q.hurt && n >= f.n + ARM_TICKS && n < f.end && !safe(f, q.seat) && Math.abs(f.path[(n - f.n) * 3 + 2] - q.z) < 2.2 ? knock(place(f, n), BALLS[f.ball].r, q, q.vz) : null;
  return {
    hits,
    // Racer `q` has just made step n. Null, or the new flight, with `hurt` true when a ball has hit them. `near` gives the others at that step,
    // and `allowed` can leave a flight out.
    step(q, n, near = () => NONE, allowed = () => true) {
      if (!q.can) return null;
      for (const [ball, list] of up) {
        const f = list.at(-1), push = allowed(f) && hits(f, q, n); if (!push) continue;
        return { flight: launch(ball, n, q.seat, f.first, place(f, n), push), hurt: true };
      }
      for (const i of cells[Math.floor(q.z / CELL)] ?? NONE) {
        const last = up.get(i)?.at(-1); if (last && n < last.end) continue; // somebody has it already
        const at = restingBall(BALLS[i], n * SIM.dt, false), push = knock(at, BALLS[i].r, q, q.vz);
        if (push) return { flight: launch(i, n, q.seat, n, at, aim(at, push, q.seat, near())), hurt: false };
      }
      return null;
    },
    // The server's flights. They take the place of whatever this phone had worked out for the same ball.
    hear(rows, tick) {
      for (const row of rows) {
        const list = up.get(row[0]) ?? []; if (list.some((f) => f.sure && f.n === row[1] && f.by === row[2])) continue;
        up.set(row[0], list.filter((f) => f.sure)); add(flight(row)).sure = true;
      }
      this.tidy(tick, tick - 45);
    },
    // Forget flights that are over, and guesses from before step `unsure` that the server never spoke of.
    tidy(tick, unsure = -Infinity) { for (const [ball, list] of up) { const left = list.filter((f) => f.end > tick - 64 && (f.sure || f.n > unsure)); if (left.length) up.set(ball, left); else up.delete(ball); } },
    // Where ball `i` is at step n (which may be part of the way to the next), or null when it lies in its place.
    at(i, n) { const f = up.get(i)?.findLast((g) => g.n <= n); return f && n < f.end ? { ...place(f, n), age: (n - f.n) * SIM.dt, way: Math.sign(f.row[7]) || 1, left: (f.end - n) * SIM.dt } : null; },
    get flights() { return [...up.values()].flat(); },
    clear() { up.clear(); },
  };
}
