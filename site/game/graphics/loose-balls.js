// Loose sports balls on the court. They bounce off a racer and nothing else happens: the race rules never see them.
export const KINDS = ["basketball", "tennis", "baseball", "golf", "soccer"];
export const LOOSE_SIZE = { basketball: 0.75, tennis: 0.58, baseball: 0.56, golf: 0.46, soccer: 0.72 };
const TAU = Math.PI * 2, noise = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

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
  return { x: side * (4 + Math.abs(dx) * 4), y: 6 + r * 4, z: Math.max(6, speed * 1.15) };
}
