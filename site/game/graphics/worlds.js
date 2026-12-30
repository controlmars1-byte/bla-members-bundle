// What stands around the court on each level: 1 is the city (built in trackside.js), 2 the marina, 3 the desert, 4 the ice.
// Drawing only. Every kind is one shape drawn many times, so a whole world costs a phone about six draws.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { box, orb, part, rod } from "./track-life.js";
import { ARRIVED } from "./arrived.js";
import { loadShape } from "./race-models.js";

const TAU = Math.PI * 2, cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n), ring = (r, t, arc = TAU, a = 6, b = 16) => new THREE.TorusGeometry(r, t, a, b, arc);
const around = (n, fn) => Array.from({ length: n }, (_, i) => fn(TAU * i / n, i));
// Eyes and a smile for anything with a face. Everything looks towards -z, at the racer coming up.
const eyes = (x, y, z, r) => [-1, 1].flatMap((s) => [part(orb(r, 9, 7), "#ffffff", s * x, y, z, [0, 0, 0], [0.85, 1.1, 0.5]), part(orb(r * 0.5, 7, 5), "#10131a", s * x * 0.88, y, z - r * 0.45)]);
const smile = (y, z, r) => part(ring(r, r * 0.15, Math.PI, 5, 12), "#3a0a10", 0, y, z, [0, 0, Math.PI]);
const crown = (y, r) => [part(rod(r * 1.06, r, r * 0.45, 12), "#ffc531", 0, y, 0), ...around(6, (a) => part(cone(r * 0.3, r * 0.8, 5), "#ffd75a", Math.sin(a) * r * 0.9, y + r * 0.55, Math.cos(a) * r * 0.9))];

const BUILD = {
  sailboat: () => [part(rod(1.7, 1.1, 1.3, 7), "#e8404f", 0, 0.55, 0, [0, 0, 0], [2, 1, 1]), part(rod(1.74, 1.68, 0.3, 7), "#ffffff", 0, 1.15, 0, [0, 0, 0], [2, 1, 1]), part(rod(0.1, 0.1, 8, 6), "#e9d3a8", 0, 5, 0), part(cone(2.5, 6.6, 4), "#fff8ea", 1.25, 5, 0, [0, 0, -0.16], [0.95, 1, 0.05]), part(cone(1.6, 5, 4), "#ffb52e", -1.25, 4.2, 0, [0, 0, 0.2], [0.9, 1, 0.05]), part(box(0.9, 0.5, 0.08), "#ff5fae", 0.45, 9, 0)],
  lighthouse: () => [part(orb(3.8, 9, 6), "#55607c", 0, 0, 0, [0, 0.4, 0], [1.15, 0.42, 1]), ...[0, 1, 2, 3].map((i) => part(rod(1.75 - i * 0.2, 1.95 - i * 0.2, 2.5, 14), i % 2 ? "#ffffff" : "#e2273c", 0, 2.4 + i * 2.5, 0)), part(rod(1.7, 1.5, 0.35, 14), "#26304a", 0, 11.3, 0), part(rod(0.95, 0.95, 1.5, 10), "#fff3a0", 0, 12.2, 0), part(cone(1.35, 1.4, 12), "#e2273c", 0, 13.6, 0), part(box(0.8, 1.5, 0.3), "#3a2418", 0, 1.9, -1.95), ...eyes(0.55, 7.6, -1.42, 0.42), smile(6.7, -1.5, 0.5)],
  palm: () => [...[0, 1, 2, 3, 4].map((i) => part(rod(0.26, 0.36, 1.45, 7), i % 2 ? "#a86f3c" : "#8d5a2e", 0.1 * i * i * 0.5, 0.7 + i * 1.3, 0, [0, 0, -0.07 * i])), ...around(8, (a) => part(cone(0.62, 3.6, 4), a > 3 ? "#2fc46f" : "#23a45b", 0.95 + Math.sin(a) * 1.5, 6.75, Math.cos(a) * 1.5, [Math.cos(a) * 1.9, 0, -Math.sin(a) * 1.9], [1, 1, 0.3])), ...around(3, (a) => part(orb(0.28, 7, 5), "#6b3d22", 0.9 + Math.sin(a) * 0.35, 6.3, Math.cos(a) * 0.35))],
  dolphin: () => [part(orb(1, 14, 9), "#4fa8e8", 0, 0, 0, [0, 0, 0], [0.62, 0.68, 1.75]), part(orb(0.95, 12, 8), "#eaf7ff", 0, -0.2, -0.12, [0, 0, 0], [0.55, 0.56, 1.55]), part(cone(0.3, 1, 8), "#4fa8e8", 0, 0, -2, [-Math.PI / 2, 0, 0]), part(cone(0.42, 0.95, 4), "#3a8fd0", 0, 0.85, 0.15, [0.5, 0, 0], [0.35, 1, 1]), part(cone(0.75, 1.1, 3), "#3a8fd0", 0, 0.1, 2.05, [-Math.PI / 2, 0, 0], [1.5, 1, 0.3]), ...[-1, 1].flatMap((s) => [part(cone(0.32, 1, 4), "#3a8fd0", s * 0.75, -0.35, -0.4, [0, 0, s * 2.1], [1, 1, 0.35]), part(orb(0.12, 7, 5), "#10131a", s * 0.5, 0.18, -1.2)])],
  volcano: () => [part(rod(2.3, 8.6, 11, 10), "#6b2f28", 0, 5, 0), part(rod(2.45, 2.3, 0.8, 10), "#3d1a1c", 0, 10.7, 0), part(rod(2.05, 2.05, 0.2, 10), "#ffd23a", 0, 11.1, 0), ...[[0.2, 9], [-1.1, 6.5], [1.5, 7.5]].map(([a, h]) => { const r = 5.4; return part(rod(0.32, 0.75, h, 5), a ? "#ff6a1f" : "#ffa22e", Math.sin(a + Math.PI) * r * 0.86, 10.7 - h * 0.45, Math.cos(a + Math.PI) * r * 0.86, [-0.52 * Math.cos(a), 0, 0.52 * Math.sin(a)]); }), ...[[0, 13, 1.5], [1.2, 14.6, 1.9], [-0.7, 16.4, 1.5]].map(([x, y, r]) => part(orb(r, 8, 6), "#c98d86", x, y, 0))],
  cactus: () => [part(rod(0.78, 0.86, 4, 10), "#3fb35f", 0, 2, 0), part(orb(0.78, 10, 7), "#3fb35f", 0, 4, 0), ...[-1, 1].flatMap((s) => { const y = s > 0 ? 2.4 : 1.8; return [part(rod(0.34, 0.34, 1.1, 8), "#37a055", s * 1.15, y, 0, [0, 0, Math.PI / 2]), part(rod(0.34, 0.34, 1.2, 8), "#37a055", s * 1.65, y + 0.55, 0), part(orb(0.34, 8, 6), "#37a055", s * 1.65, y + 1.15, 0)]; }), ...[-1, 1].map((s) => part(box(0.62, 0.4, 0.14), "#12141c", s * 0.38, 3.5, -0.8)), part(box(0.3, 0.1, 0.14), "#12141c", 0, 3.6, -0.82), smile(2.95, -0.84, 0.32), ...around(5, (a) => part(orb(0.24, 6, 5), "#ff5fae", 0.25 + Math.sin(a) * 0.27, 4.85, Math.cos(a) * 0.27)), part(orb(0.18, 6, 5), "#ffd75a", 0.25, 4.95, 0)],
  pyramid: () => [part(cone(7.4, 8.6, 4), "#eda84a", 0, 4.3, 0, [0, Math.PI / 4 + 0.12, 0]), part(cone(1.65, 1.95, 4), "#fff0a0", 0, 7.75, 0, [0, Math.PI / 4 + 0.12, 0]), part(box(1.7, 2.2, 0.5), "#7a4420", 0, 1, -5)],
  "sun-statue": () => [part(box(3, 1.2, 2.4), "#a35a2c", 0, 0.6, 0), part(box(2.1, 1.6, 1.6), "#c9743a", 0, 1.9, 0), part(rod(2.1, 2.1, 0.7, 22), "#ffc531", 0, 5, 0, [Math.PI / 2, 0, 0]), ...around(12, (a, i) => part(cone(0.42, i % 2 ? 1 : 1.5, 5), i % 2 ? "#ff8a2b" : "#ffe17a", Math.sin(a) * 2.75, 5 + Math.cos(a) * 2.75, 0, [0, 0, -a])), ...eyes(0.72, 5.45, -0.42, 0.42), smile(4.7, -0.42, 0.8)],
  "ice-castle": () => [part(box(9, 4.6, 4), "#8fd4f4", 0, 2.3, 0), ...[-3.9, -1.3, 1.3, 3.9].map((x) => part(box(1.2, 0.9, 4.1), "#c9f1ff", x, 5, 0)), ...[[-4.6, 8, 1.5], [4.6, 8, 1.5], [0, 11, 1.9]].flatMap(([x, h, r]) => [part(rod(r * 0.92, r, h, 9), "#a9e3fb", x, h / 2, x ? -0.6 : 0.8), part(cone(r * 1.35, r * 2.1, 9), "#5aa9f0", x, h + r, x ? -0.6 : 0.8), part(orb(0.3, 6, 5), "#ffd75a", x, h + r * 2.15, x ? -0.6 : 0.8), part(box(0.6, 1, 0.25), "#2a5f9c", x, h * 0.72, (x ? -0.6 : 0.8) - r)]), part(box(2, 2.8, 0.4), "#2a5f9c", 0, 1.4, -2.05)],
  penguin: () => [part(orb(1, 13, 10), "#1e2944", 0, 1.35, 0, [0, 0, 0], [0.92, 1.28, 0.82]), part(orb(0.9, 12, 9), "#ffffff", 0, 1.2, -0.17, [0, 0, 0], [0.78, 1.08, 0.8]), part(orb(0.62, 12, 9), "#1e2944", 0, 2.55, 0), part(orb(0.5, 10, 8), "#ffffff", 0, 2.5, -0.16, [0, 0, 0], [0.9, 0.85, 0.95]), ...eyes(0.24, 2.66, -0.55, 0.15), part(cone(0.17, 0.5, 7), "#ff9a2e", 0, 2.42, -0.86, [-Math.PI / 2, 0, 0]), part(ring(0.6, 0.17), "#ff3f6e", 0, 2.06, 0, [Math.PI / 2, 0, 0]), part(box(0.3, 0.85, 0.16), "#ff3f6e", 0.32, 1.65, -0.78, [0.1, 0, -0.1]), ...[-1, 1].flatMap((s) => [part(orb(0.8, 8, 6), "#1e2944", s * 1.02, 1.45, 0, [0, 0, s * 0.55], [0.2, 0.95, 0.5]), part(orb(0.36, 8, 5), "#ff9a2e", s * 0.42, 0.1, -0.35, [0, 0, 0], [1, 0.4, 1.4])])],
  snowman: () => [part(orb(1.35, 13, 9), "#ffffff", 0, 1.1, 0), part(orb(1, 12, 9), "#f4fbff", 0, 2.75, 0), part(orb(0.72, 12, 9), "#ffffff", 0, 4, 0), ...[-1, 1].map((s) => part(orb(0.11, 6, 5), "#10131a", s * 0.25, 4.15, -0.66)), part(cone(0.15, 0.85, 7), "#ff7a2e", 0, 3.98, -1.05, [-Math.PI / 2, 0, 0]), smile(3.85, -0.62, 0.28), part(ring(0.72, 0.18), "#19c46b", 0, 3.4, 0, [Math.PI / 2, 0, 0]), ...[2.4, 2.85].map((y) => part(orb(0.12, 6, 5), "#c9152b", 0, y, -0.98)), ...[-1, 1].map((s) => part(rod(0.07, 0.09, 1.7, 5), "#6b3d22", s * 1.55, 3.05, 0, [0, 0, -s * 1.05])), ...crown(4.75, 0.52)],
  pine: () => [part(rod(0.34, 0.45, 1.3, 7), "#6b4326", 0, 0.6, 0), ...[[2.2, 2.7, 2.3], [1.75, 2.4, 4], [1.25, 2.1, 5.6]].flatMap(([r, h, y]) => [part(cone(r, h, 9), "#2c8a78", 0, y, 0), part(cone(r * 0.62, h * 0.62, 9), "#f2fbff", 0, y + h * 0.21, 0)]), part(orb(0.24, 6, 5), "#ffd75a", 0, 6.8, 0)],
  iceberg: () => [part(cone(4.2, 7.4, 6), "#a7e2ff", 0, 3, 0, [0, 0.3, 0.05]), part(cone(2.6, 4.8, 5), "#d4f4ff", 2.8, 1.8, -1, [0, 0.9, -0.12]), part(cone(2.1, 3.6, 5), "#7fcdf5", -2.9, 1.3, -0.8, [0, 0.2, 0.14])],
};
// big: the far row, one every few places. small: the near row. size: how much each may vary.
const WORLDS = {
  2: { big: ["lighthouse", "sailboat", "sailboat", "sailboat"], small: ["palm", "dolphin", "palm"], ground: ["#0f4f86", "#2f8fc4", "#8fe6ff"], deck: [1.15, 1.45, 2.3], water: true },
  3: { big: ["volcano", "pyramid", "sun-statue", "pyramid"], small: ["cactus", "cactus", "sun-statue"], ground: ["#c9793a", "#e39a52", "#f7c47c"], deck: [2.9, 1.55, 1.15] },
  4: { big: ["ice-castle", "iceberg", "pine", "iceberg"], small: ["penguin", "pine", "snowman", "penguin"], ground: ["#cfeefc", "#ffffff", "#9fd4ee"], deck: [2.1, 2.7, 3.1] },
};
const CITY = { ground: ["#2b1f49", "#372a5c", "#4a3a78"], deck: [1.6, 1.6, 1.6] };

const POOL = 12, NEAR = 11, FAR = 26, hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
function groundPicture([base, mid, light], water) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d");
  if (g) {
    g.fillStyle = base; g.fillRect(0, 0, 128, 128); g.lineCap = "round";
    for (let i = 0; i < 26; i++) { const x = hash(i) * 128, y = hash(i + 40) * 128, w = 8 + hash(i + 80) * 22; g.strokeStyle = i % 4 ? mid : light; g.globalAlpha = i % 4 ? 0.8 : 0.55; g.lineWidth = water ? 2.5 : 1.6 + hash(i + 9) * 2; for (const dx of [-128, 0, 128]) { g.beginPath(); g.moveTo(x + dx, y); g.quadraticCurveTo(x + dx + w / 2, y - (water ? 5 : 2), x + dx + w, y); g.stroke(); } }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// The land or sea on both sides, in strips that follow the court. The court itself stays open underneath, so a gap still looks like a drop.
function groundShape() {
  const p = [], uv = [], n = [], X = [15.2, 30, 55, 95];
  for (let i = 0; i < 64; i++) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const a = s * X[k], b = s * X[k + 1], z0 = i * 4, z1 = z0 + 4, q = s > 0 ? [[a, z0], [a, z1], [b, z1], [a, z0], [b, z1], [b, z0]] : [[a, z0], [b, z1], [a, z1], [a, z0], [b, z0], [b, z1]];
    for (const [x, z] of q) { p.push(x, 0, z); uv.push(x / 16, z / 16); n.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry(); for (const [name, a, size] of [["position", p, 3], ["normal", n, 3], ["uv", uv, 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(a, size)); return g;
}

export function makeWorlds(trackside) {
  const root = new THREE.Group(); root.name = "World around the court";
  const paint = new THREE.MeshLambertMaterial({ vertexColors: true }); paint.color.setScalar(1.75);
  const land = new THREE.Mesh(groundShape(), new THREE.MeshLambertMaterial({ color: "#ffffff" })); land.position.y = -0.62; land.frustumCulled = false; root.add(land);
  const pictures = new Map(), pools = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3();
  let level = 0, world = CITY;
  const pool = (kind) => {
    if (!pools.has(kind)) {
      const mesh = new THREE.InstancedMesh(BUILD[kind] ? mergeGeometries(BUILD[kind]()) : new THREE.BufferGeometry(), paint, POOL); mesh.name = `World ${kind}`; mesh.count = 0; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(mesh); pools.set(kind, mesh);
      if (ARRIVED[kind]) loadShape(ARRIVED[kind]).then((s) => { mesh.geometry.dispose(); mesh.geometry = s.geometry; mesh.material = s.material; mesh.userData.turn = Math.PI; mesh.userData.ready = true; }).catch(() => {}); // finished models face the other way
      mesh.userData.ready = !!BUILD[kind];
    }
    return pools.get(kind);
  };
  function put(kind, x, y, z, turn, scale, tilt = 0) { const mesh = pool(kind); if (mesh.count < POOL) mesh.setMatrixAt(mesh.count++, m4.compose(at.set(x, y, z), q.setFromEuler(e.set(tilt, turn + (mesh.userData.turn ?? 0), 0, "YXZ")), size.setScalar(scale))); }
  return {
    root,
    get level() { return level; },
    set(next) {
      if (next === level) return; level = next; world = WORLDS[level] ?? CITY;
      if (!pictures.has(level)) pictures.set(level, groundPicture(world.ground, world.water));
      land.material.map = pictures.get(level); land.material.needsUpdate = true;
      trackside.userData.deck.color.setRGB(...world.deck);
      for (const m of trackside.children) if (m.userData.city) m.userData.off = level > 1;
    },
    update(z, light, calm, now = performance.now() / 1000) {
      const start = Math.floor(z / 4) * 4 - 48; land.position.z = start;
      const map = land.material.map; if (map) { map.offset.y = (start / 16) % 1; map.offset.x = world.water && !calm ? (now * 0.03) % 1 : 0; }
      for (const m of pools.values()) m.count = 0;
      if (world.big) {
        const reach = light ? 95 : 165;
        for (let k = Math.ceil((z - 12) / FAR); k * FAR < z + reach; k++) for (const s of [-1, 1]) {
          const n = k * 2 + (s > 0 ? 1 : 0), kind = world.big[Math.floor(hash(n) * world.big.length)], sea = kind === "sailboat";
          put(kind, s * (40 + hash(n + 7) * 9), -0.6 + (sea && !calm ? Math.sin(now * 1.3 + n) * 0.25 : 0), k * FAR + hash(n + 3) * 8, s * -0.25 + (sea && !calm ? Math.sin(now * 0.7 + n) * 0.1 : 0), 0.9 + hash(n + 5) * 0.35);
        }
        if (!light) for (let k = Math.ceil((z - 8) / NEAR); k * NEAR < z + 120; k++) {
          const s = k % 2 ? 1 : -1, kind = world.small[Math.floor(hash(k + 90) * world.small.length)], x = s * (29.5 + hash(k + 20) * 4), zz = k * NEAR + hash(k + 60) * 5, t = calm ? 0.3 : (now * 0.5 + hash(k)) % 1;
          if (kind === "dolphin") { if (t < 0.62) { const u = t / 0.62; put(kind, x, Math.sin(Math.PI * u) * 4.6 - 1.2, zz - 4 + u * 8, Math.PI, 1.25, -Math.cos(Math.PI * u) * 0.95); } }
          else put(kind, x, -0.6 + (kind === "penguin" && !calm ? Math.abs(Math.sin(now * 4 + k)) * 0.5 : 0), zz, s * -0.45, 1.15 + hash(k + 33) * 0.4);
        }
      }
      // Fans along the rail and a popcorn cart now and then, on every level.
      if (ARRIVED["cheering-fan-a"] && !light) for (let k = Math.ceil((z - 5) / 11); k * 11 < z + 64; k++) { const s = hash(k + 5) > 0.5 ? 1 : -1; put(hash(k + 8) > 0.5 ? "cheering-fan-a" : "cheering-fan-b", s * 15.4, -0.4 + (calm ? 0 : Math.abs(Math.sin(now * 5 + k * 1.7)) * 0.45), k * 11 + hash(k) * 4, s * -0.5, 1.15); }
      if (ARRIVED["popcorn-cart"] && !light) for (let k = Math.ceil((z - 8) / 150); k * 150 < z + 110; k++) put("popcorn-cart", (k % 2 ? 1 : -1) * 15.8, -0.4, k * 150 + 74, (k % 2 ? 1 : -1) * -0.6, 1.05);
      for (const m of pools.values()) { m.visible = m.count > 0 && m.userData.ready; if (m.visible) m.instanceMatrix.needsUpdate = true; }
    },
  };
}
