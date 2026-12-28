// Life around the court: ball characters that wave, a crowd that jumps, and loose balls that bounce off the racer.
// Drawing only. The race rules never hear about any of it, so a loose ball can't slow or stop anyone. Original art, no real marks.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import { KINDS, knock, looseBalls, restingBall } from "./loose-balls.js";

const TAU = Math.PI * 2, mod = (n, m) => ((n % m) + m) % m;
function skin(kind) {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128; const g = c.getContext("2d");
  const base = { basketball: "#ee7d2b", tennis: "#d3ee3a", baseball: "#fbf7ee", golf: "#f7f9fc", soccer: "#f4f6f8" }[kind];
  if (g) {
    g.fillStyle = base; g.fillRect(0, 0, 256, 128); g.lineCap = "round";
    const wave = (mid, size, color, w) => { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); for (let x = 0; x <= 256; x += 4) g.lineTo(x, mid + Math.sin(x / 256 * TAU * 2) * size); g.stroke(); };
    if (kind === "basketball") { g.strokeStyle = "#2a130d"; g.lineWidth = 5; for (const x of [0, 64, 128, 192, 256]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 128); g.stroke(); } g.beginPath(); g.moveTo(0, 64); g.lineTo(256, 64); g.stroke(); wave(64, 34, "#2a130d", 4); }
    if (kind === "tennis") wave(64, 34, "#ffffff", 8);
    if (kind === "baseball") { wave(64, 36, "#d2202f", 2); g.strokeStyle = "#d2202f"; g.lineWidth = 3; for (let x = 4; x < 256; x += 11) { const y = 64 + Math.sin(x / 256 * TAU * 2) * 36; g.beginPath(); g.moveTo(x - 3, y - 7); g.lineTo(x, y); g.lineTo(x + 3, y - 7); g.stroke(); } }
    if (kind === "golf") { g.fillStyle = "#c3ccda"; for (let y = 6, row = 0; y < 128; y += 10, row++) for (let x = (row % 2) * 6; x < 256; x += 12) { g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill(); } }
    if (kind === "soccer") { g.fillStyle = "#15181f"; for (const [y, n, off] of [[4, 1, 0], [42, 5, 0], [86, 5, 25], [124, 1, 0]]) for (let i = 0; i <= n; i++) { const cx = n === 1 ? 128 : off + i * 256 / n, w = n === 1 ? 300 : 13; g.beginPath(); for (let k = 0; k < 5; k++) g.lineTo(cx + Math.sin(TAU * k / 5) * w, y - Math.cos(TAU * k / 5) * (n === 1 ? 8 : 13)); g.fill(); } }
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.wrapS = THREE.RepeatWrapping; return map;
}
// Paint a simple shape one colour and move it, ready to be merged with the others.
function part(geometry, color, x = 0, y = 0, z = 0, turn = [0, 0, 0], size = [1, 1, 1]) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry; g.deleteAttribute("uv");
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size)));
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g;
}
const orb = (r, a = 10, b = 7) => new THREE.SphereGeometry(r, a, b), rod = (r0, r1, h, n = 8) => new THREE.CylinderGeometry(r0, r1, h, n), box = (...s) => new THREE.BoxGeometry(...s);
// The ball sits at y 3.4 with a radius of 2. Everything else is drawn around it, facing the racer (towards -z).
function outfit(kind) {
  const shoe = { basketball: "#c9152b", tennis: "#ffffff", baseball: "#1c3f94", golf: "#6b3d22", soccer: "#19c46b" }[kind], g = [];
  for (const s of [-1, 1]) {
    g.push(part(rod(0.22, 0.24, 1.3), "#2a2f3d", s * 0.8, 1.05, 0), part(orb(0.62), shoe, s * 0.85, 0.36, -0.25, [0, 0, 0], [0.8, 0.62, 1.35]), part(box(0.9, 0.14, 1.6), "#f2f2f2", s * 0.85, 0.07, -0.25));
    g.push(part(orb(0.52, 12, 9), "#ffffff", s * 0.66, 3.95, -1.6, [0, 0, 0], [0.85, 1.15, 0.6]), part(orb(0.24, 8, 6), "#10131a", s * 0.58, 3.92, -1.94), part(orb(0.08, 6, 4), "#ffffff", s * 0.5, 4.04, -2.15));
    g.push(part(box(0.75, 0.16, 0.2), "#1d1410", s * 0.7, 4.78, -1.5, [0, 0, -s * 0.22]));
  }
  g.push(part(new THREE.TorusGeometry(0.75, 0.13, 6, 14, Math.PI), "#3a0a10", 0, 3.05, -1.88, [0.25, 0, Math.PI]), part(orb(0.34, 8, 6), "#ff6f7d", 0, 2.42, -1.88, [0, 0, 0], [1.1, 0.5, 0.5]));
  g.push(part(rod(0.18, 0.18, 1.6), "#2a2f3d", -2.35, 2.75, 0, [0, 0, -0.75]), part(orb(0.45), "#ffffff", -2.95, 2.15, 0)); // the arm that stays down
  if (kind === "basketball") { g.push(part(rod(1.15, 1, 0.5, 14), "#ffc531", 0, 5.4, 0)); for (let i = 0; i < 7; i++) { const a = TAU * i / 7; g.push(part(new THREE.ConeGeometry(0.34, 0.85, 5), "#ffd75a", Math.sin(a) * 1.05, 6, Math.cos(a) * 1.05), part(orb(0.13, 6, 4), "#e8283f", Math.sin(a) * 1.13, 5.42, Math.cos(a) * 1.13)); } }
  if (kind === "tennis") g.push(part(rod(1.92, 1.92, 0.42, 20), "#ffffff", 0, 4.75, 0, [0.06, 0, 0], [0.8, 1, 0.8]), part(rod(1.94, 1.94, 0.12, 20), "#e02a3c", 0, 4.75, 0, [0.06, 0, 0], [0.8, 1, 0.8]), part(new THREE.TorusGeometry(0.85, 0.12, 6, 18), "#ffb52e", -3.35, 0.85, 0), part(rod(0.1, 0.12, 1.1), "#1c1f29", -3.05, 1.75, 0, [0, 0, -0.25]));
  if (kind === "baseball") g.push(part(new THREE.SphereGeometry(1.7, 14, 6, 0, TAU, 0, Math.PI / 2), "#1c3f94", 0, 4.5, 0, [0, 0, 0], [1, 0.8, 1]), part(rod(1.2, 1.2, 0.12, 14), "#d2202f", 0, 4.62, -1.5, [0.12, 0, 0], [1, 1, 0.9]), part(orb(0.16, 6, 4), "#d2202f", 0, 5.86, 0), part(rod(0.34, 0.13, 3), "#c98b4b", -3.2, 1.6, 0, [0, 0, 0.15]));
  if (kind === "golf") g.push(part(new THREE.SphereGeometry(1.45, 14, 6, 0, TAU, 0, Math.PI / 2), "#c23b4b", 0, 4.75, 0.1, [0, 0, 0], [1.05, 0.5, 1.05]), part(orb(0.3, 8, 6), "#ffd75a", 0, 5.55, 0.1), part(rod(0.07, 0.07, 2.9, 6), "#d5dbe6", -3.05, 1.45, 0), part(box(0.8, 0.35, 0.3), "#aab3c4", -3.35, 0.18, 0));
  if (kind === "soccer") g.push(part(rod(1.6, 1.9, 0.5, 18), "#19c46b", 0, 4.95, 0, [0, 0, 0], [0.8, 1, 0.8]), ...[-0.5, 0, 0.5].map((x) => part(new THREE.ConeGeometry(0.32, 1.1, 6), "#ffb52e", x, 5.7, 0, [0, 0, -x * 0.7])));
  return mergeGeometries(g);
}
const fanBody = () => mergeGeometries([part(new THREE.CapsuleGeometry(0.3, 0.42, 2, 8), "#ffffff", 0, 0.5, 0), ...[-1, 1].map((s) => part(rod(0.09, 0.1, 0.5, 5), "#ffffff", s * 0.4, 0.95, 0, [0, 0, -s * 0.5]))]);
const fanSkin = () => mergeGeometries([part(orb(0.27, 8, 6), "#ffffff", 0, 1.18, 0), ...[-1, 1].map((s) => part(orb(0.11, 5, 4), "#ffffff", s * 0.56, 1.26, 0))]);
const fanHair = () => mergeGeometries([part(new THREE.SphereGeometry(0.3, 8, 4, 0, TAU, 0, Math.PI / 2), "#ffffff", 0, 1.22, 0.03)]);
const SHIRTS = ["#ff4b4b", "#ffb52e", "#3fa1ff", "#3fdc91", "#b26bff", "#ffffff", "#ff6fb1"], FACES = ["#7a4a2e", "#a86a44", "#d79c74", "#53321f", "#efc09a"], HAIR = ["#17120f", "#3b2314", "#a8742f", "#e8432f", "#241a4a"];

export function makeTrackLife({ segments, course, half, finishZ, fans = [], guests = [] }) {
  const root = new THREE.Group(); root.name = "Track characters, crowd and loose balls";
  const still = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true }); paint.color.setScalar(2.1);
  const cloth = new THREE.MeshLambertMaterial({ vertexColors: true }); cloth.color.setScalar(2.2);
  const add = (name, geometry, material, n) => { const m = new THREE.InstancedMesh(geometry, material, n); m.name = name; m.count = 0; m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); return m; };
  const LOOSE = 8, GUESTS = 4, FANS = 90, round = orb(1, 18, 12);
  const looks = Object.fromEntries(KINDS.map((k) => { const map = skin(k), m = new THREE.MeshLambertMaterial({ map, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.42 }); return [k, { loose: add(`Loose ${k}s`, round, m, LOOSE), ball: add(`${k} character`, round, m, GUESTS), kit: add(`${k} character kit`, outfit(k), paint, GUESTS) }]; }));
  const wave = add("Waving arms", mergeGeometries([part(rod(0.18, 0.18, 1.7), "#2a2f3d", 0, 0.8, 0), part(orb(0.5), "#ffffff", 0, 1.8, 0)]), paint, GUESTS * KINDS.length);
  const crowd = [add("Crowd shirts", fanBody(), cloth, FANS), add("Crowd faces", fanSkin(), cloth, FANS), add("Crowd hair", fanHair(), cloth, FANS)];
  const tint = [SHIRTS, FACES, HAIR].map((list) => list.map((c) => new THREE.Color(c)));
  const balls = looseBalls(segments, course, half, finishZ).map((b) => ({ ...b, fly: null }));
  const people = [...fans].sort((a, b) => a.z - b.z), stars = [...guests].sort((a, b) => a.z - b.z);
  const m4 = new THREE.Matrix4(), turn = new THREE.Matrix4(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(), size = new THREE.Vector3(1, 1, 1), done = new Set();
  let clock = null, lastZ = null;
  const put = (mesh, i = mesh.count++) => mesh.setMatrixAt(i, m4);
  function update(raceTime, p, light = false) {
    const now = performance.now() / 1000, dt = clock === null ? 0 : Math.min(0.05, now - clock); clock = now;
    const calm = !!still?.matches, z = p.z, ahead = light ? 60 : 125;
    if (lastZ !== null && z < lastZ - 60) for (const b of balls) b.fly = null; // a new race
    const speed = dt && lastZ !== null ? Math.max(0, Math.min(60, (z - lastZ) / dt)) : 0; lastZ = z;
    done.clear(); for (const m of root.children) m.count = 0;
    for (const b of balls) {
      if (b.z < z - 40 || b.z > z + ahead) { if (b.z > z + ahead) b.fly = null; continue; }
      let at;
      if (b.fly) {
        const f = b.fly; f.t += dt; if (f.t > 3) continue;
        f.vy -= 22 * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; if (f.y < b.r && Math.abs(f.x) < half + 1) { f.y = b.r; f.vy = Math.abs(f.vy) * 0.6; }
        at = f; e.set(f.t * 9, 0, -f.t * 6 * Math.sign(f.vx));
      } else {
        at = restingBall(b, now, calm); const hit = p.finished ? null : knock(at, b.r, p, speed);
        if (hit) b.fly = { ...at, vx: hit.x, vy: hit.y, vz: hit.z, t: 0 };
        e.set(calm ? 0 : now * 0.6 + b.seed, 0, b.x + b.seed);
      }
      const mesh = looks[b.kind].loose; if (mesh.count >= LOOSE) continue;
      m4.compose(pos.set(at.x, at.y, at.z), q.setFromEuler(e), size.setScalar(b.r * (b.fly ? Math.min(1, 3 - b.fly.t) : 1))); put(mesh);
    }
    for (const g of stars) {
      if (g.z < z - 25 || g.z > z + ahead + 45) continue;
      const look = looks[KINDS[mod(g.seed, KINDS.length)]]; if (look.kit.count >= GUESTS) continue;
      const beat = calm ? 0 : Math.abs(Math.sin(now * 3 + g.seed)), sway = calm ? 0 : Math.sin(now * 1.7 + g.seed) * 0.1;
      turn.compose(pos.set(g.x, beat * 0.55, g.z), q.setFromEuler(e.set(0, Math.sign(g.x) * 0.55 + sway, sway * 0.6)), size.setScalar(1.55));
      m4.copy(turn); put(look.kit);
      m4.compose(pos.set(0, 3.4, 0), q.setFromEuler(e.set(0, 0, 0)), size.setScalar(2)).premultiply(turn); put(look.ball);
      m4.compose(pos.set(1.75, 4, 0), q.setFromEuler(e.set(0, 0, -0.6 + (calm ? 0 : Math.sin(now * 7 + g.seed) * 0.38))), size.setScalar(1)).premultiply(turn); put(wave);
    }
    if (!light) for (const f of people) {
      if (f.z < z - 12 || f.z > z + 85) continue; if (crowd[0].count >= FANS) break;
      const up = calm ? 0 : Math.max(0, Math.sin(now * (4 + f.seed % 3) + f.seed)) * 0.34, i = crowd[0].count;
      m4.compose(pos.set(f.x, f.y + up, f.z), q.setFromEuler(e.set(0, Math.sign(f.x) * 1.2, up * 0.3)), size.setScalar(1.05 + (f.seed % 4) * 0.06));
      crowd.forEach((mesh, k) => { put(mesh, i); mesh.count = i + 1; mesh.setColorAt(i, tint[k][(f.seed * (k + 1) + k) % tint[k].length]); });
    }
    for (const m of root.children) { m.visible = m.count > 0; if (m.count) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } }
  }
  return { root, update, balls };
}
