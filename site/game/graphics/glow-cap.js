// Glow Cap: our own mushroom racer. A tall teal and violet cap with glowing rings and open gills, a leaf scarf, and a kart
// made from a log. Drawn in code until the finished model is listed in arrived.js. Faces +z like every racer.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { box, orb, part, rod } from "./track-life.js";

const TAU = Math.PI * 2;
export function glowCapShape(far = false) {
  const n = far ? 7 : 18, m = far ? 5 : 12, ring = (r, t) => new THREE.TorusGeometry(r, t, far ? 3 : 6, far ? 12 : 26).rotateX(Math.PI / 2), g = [];
  const add = (...a) => g.push(part(...a)), cone = (r, h, k = n) => new THREE.ConeGeometry(r, h, k);
  // the log kart
  add(rod(0.6, 0.66, 2.3, n), "#8b5a35", 0, 0.66, 0, [Math.PI / 2, 0, 0], [1.12, 1, 0.82]); add(rod(0.6, 0.6, 0.08, n), "#e6bb84", 0, 0.66, 1.17, [Math.PI / 2, 0, 0], [1.1, 1, 0.8]);
  if (!far) { for (const [r, c] of [[0.44, "#b98350"], [0.36, "#e6bb84"], [0.22, "#b98350"], [0.14, "#e6bb84"]]) add(rod(r, r, 0.04, n), c, 0, 0.66, 1.2 + (0.5 - r) * 0.06, [Math.PI / 2, 0, 0], [1.1, 1, 0.8]); for (const [x, z, r] of [[0.52, 0.6, 0.3], [-0.5, 0.15, 0.34], [0.5, -0.55, 0.28]]) add(orb(r, 9, 6), "#57c65b", x, 0.98, z, [0, 0, 0], [1, 0.42, 1.3]); }
  for (const x of [-0.92, 0.92]) for (const z of [-0.78, 0.8]) { add(rod(0.4, 0.4, 0.34, far ? 8 : 16), "#4b2f1d", x, 0.4, z, [0, 0, Math.PI / 2]); add(rod(0.25, 0.25, 0.37, far ? 6 : 14), "#e6bb84", x, 0.4, z, [0, 0, Math.PI / 2]); if (!far) add(rod(0.11, 0.11, 0.4, 10), "#2fe0c8", x, 0.4, z, [0, 0, Math.PI / 2]); }
  add(cone(0.6, 1.25, 4), "#3fbf5f", 0, 1.2, -1.2, [-0.75, Math.PI / 4, 0], [1.3, 1, 0.22]);
  // the driver
  add(rod(0.36, 0.5, 0.8, m), "#e2d4ff", 0, 1.35, -0.1); add(orb(0.52, n, far ? 5 : 12), "#efe6ff", 0, 1.88, -0.05, [0, 0, 0], [1, 0.92, 0.95]);
  add(ring(0.44, 0.13), "#49c95f", 0, 1.52, -0.06); add(cone(0.2, 0.62, 4), "#2fa94b", 0.3, 1.32, 0.36, [0.25, 0, Math.PI + 0.35], [1, 1, 0.3]);
  for (const s of [-1, 1]) { add(rod(0.09, 0.09, 0.72, 6), "#e2d4ff", s * 0.44, 1.32, 0.3, [1.1, 0, s * 0.35]); add(orb(0.14, far ? 5 : 9, far ? 4 : 7), "#ffffff", s * 0.3, 1.2, 0.62); add(orb(0.2, far ? 6 : 12, far ? 4 : 9), "#ffffff", s * 0.22, 1.86, 0.36, [0, 0, 0], [0.9, 1.2, 0.6]); add(orb(0.11, far ? 5 : 10, far ? 4 : 7), "#1a1036", s * 0.19, 1.84, 0.47, [0, 0, 0], [0.9, 1.2, 0.6]); if (!far) { add(orb(0.035, 5, 4), "#ffffff", s * 0.15, 1.91, 0.54); add(orb(0.085, 7, 5), "#3fe6cf", s * 0.41, 1.66, 0.3, [0, 0, 0], [1, 0.65, 0.5]); } }
  if (!far) { add(new THREE.TorusGeometry(0.13, 0.028, 5, 12, Math.PI), "#3a1552", 0, 1.66, 0.45, [0, 0, Math.PI]); add(rod(0.28, 0.28, 0.05, 16), "#6b4326", 0, 1.22, 0.66, [1.15, 0, 0]); }
  // the cap: gills underneath, violet at the rim, teal towards a drooping tip
  add(rod(1.06, 0.44, 0.22, far ? 10 : 26), "#c5b0ff", 0, 2.27, -0.05);
  if (!far) for (let i = 0; i < 18; i++) { const a = TAU * i / 18; add(box(0.04, 0.04, 0.52), "#8c70ea", Math.sin(a) * 0.72, 2.25, Math.cos(a) * 0.72 - 0.05, [-0.34, a, 0]); }
  const dome = new THREE.SphereGeometry(1.1, far ? 10 : 26, far ? 4 : 10, 0, TAU, 0, Math.PI / 2), low = new THREE.Color("#7433ff"), high = new THREE.Color("#12d8c4"), c = new THREE.Color();
  const cap = part(dome, "#ffffff", 0, 2.36, -0.05, [0, 0, 0], [1, 0.8, 1]), pos = cap.attributes.position, col = cap.attributes.color; for (let i = 0; i < pos.count; i++) { c.copy(low).lerp(high, Math.min(1, Math.max(0, (pos.getY(i) - 2.34) / 0.85))); col.setXYZ(i, c.r, c.g, c.b); } g.push(cap);
  add(cone(0.4, 0.62, far ? 6 : 16), "#12d8c4", -0.05, 3.38, -0.06, [0, 0, 0.3]); add(orb(0.13, far ? 5 : 10, far ? 4 : 8), "#e4ff5c", -0.16, 3.68, -0.06);
  for (const [r, y, t] of [[1.1, 2.39, 0.055], [0.95, 2.8, 0.05], [0.62, 3.09, 0.045]]) add(ring(r, t), "#e4ff5c", 0, y, -0.05);
  const shape = mergeGeometries(g); shape.scale(0.93, 0.79, 0.93); return shape;
}
export function glowCapPaint() { const p = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#ffffff", emissiveIntensity: 0 }); p.color.setScalar(1.75); return p; }
