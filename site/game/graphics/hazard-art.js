// What the hazards look like. Each fits inside the space the race already gives it, so what you see is what can hit you.
// Original art: no real shoe, team or player marks.
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { box, orb, part, rod } from "./track-life.js";

const TAU = Math.PI * 2, ring = (r, t, arc = TAU) => new THREE.TorusGeometry(r, t, 6, 18, arc), cone = (r, h, n = 8) => new THREE.ConeGeometry(r, h, n);
let paint = null;
export const hazardPaint = () => { if (!paint) { paint = new THREE.MeshLambertMaterial({ vertexColors: true }); paint.color.setScalar(1.9); } return paint; };

// A high-top flying toe first (+z), inside 1.1 x 0.7 x 2.
export const sneakerShape = () => mergeGeometries([
  part(box(1, 0.17, 1.95), "#ffffff", 0, -0.27, 0), part(box(1.02, 0.07, 1.97), "#3ad6ff", 0, -0.33, 0), part(orb(0.5, 12, 8), "#ffffff", 0, -0.12, 0.55, [0, 0, 0], [0.96, 0.5, 0.86]),
  part(orb(0.5, 12, 8), "#ff3d7f", 0, 0, 0.2, [0, 0, 0], [0.92, 0.66, 1.2]), part(box(0.9, 0.42, 0.9), "#ff3d7f", 0, 0.02, -0.42), part(rod(0.42, 0.46, 0.5, 12), "#ff3d7f", 0, 0.28, -0.52), part(rod(0.44, 0.44, 0.12, 12), "#ffd23a", 0, 0.52, -0.52), part(rod(0.33, 0.33, 0.06, 12), "#5a1130", 0, 0.57, -0.52),
  ...[0, 1, 2].map((i) => part(box(0.5, 0.06, 0.1), "#ffffff", 0, 0.33 - i * 0.06, 0.02 + i * 0.2, [0.35, 0, 0])), ...[-1, 1].map((s) => part(rod(0.17, 0.17, 0.05, 12), "#ffd23a", s * 0.47, 0.05, -0.42, [0, 0, Math.PI / 2])),
]);
// The barrel points along +y, and looks the same whichever way up it is turned.
export const cannonShape = () => mergeGeometries([
  part(rod(0.86, 1.12, 2.2, 16), "#c2182f", 0, 0, 0), part(orb(1.12, 14, 8), "#8f1022", 0, -1.05, 0, [0, 0, 0], [1, 0.55, 1]), part(rod(0.98, 0.98, 0.34, 16), "#ffc531", 0, 1.08, 0), part(rod(0.7, 0.7, 0.06, 16), "#16080c", 0, 1.26, 0),
  part(rod(1.14, 1.16, 0.2, 16), "#ffc531", 0, -0.5, 0), part(rod(1.02, 1.05, 0.12, 16), "#ffe9a8", 0, 0.25, 0), ...[0, 1, 2, 3, 4, 5].map((i) => part(cone(0.2, 0.75, 4), "#ff8a2b", Math.sin(TAU * i / 6) * 0.96, 0.62, Math.cos(TAU * i / 6) * 0.96, [0, TAU * i / 6, 0])),
]);
// A basketball swinging in a string bag. Radius 1 across and 1.6 up and down, as the race measures it.
export const netShape = () => mergeGeometries([
  part(orb(0.86, 16, 11), "#ff7a26", 0, -0.35, 0, [0, 0, 0], [1, 1.2, 1]), part(ring(0.87, 0.035), "#2a130d", 0, -0.35, 0, [0, 0, 0], [1, 1.2, 1]), part(ring(0.87, 0.035), "#2a130d", 0, -0.35, 0, [0, Math.PI / 2, 0], [1, 1.2, 1]), part(ring(0.87, 0.035), "#2a130d", 0, -0.35, 0, [Math.PI / 2, 0, 0]),
  ...Array.from({ length: 10 }, (_, i) => { const a = TAU * i / 10; return part(rod(0.025, 0.025, 1.5, 4), "#ffffff", Math.sin(a) * 0.52, 0.72, Math.cos(a) * 0.52, [-0.62 * Math.cos(a), 0, 0.62 * Math.sin(a)]); }),
  ...[0.42, -0.35, -1].map((y) => part(ring(y === 0.42 ? 0.82 : y === -0.35 ? 0.95 : 0.7, 0.03), "#ffffff", 0, y, 0, [Math.PI / 2, 0, 0])), ...[0.4, -0.4, 1.2].map((a) => part(ring(1, 0.022), "#ffffff", 0, -0.35, 0, [0, a, 0], [0.96, 1.2, 0.96])), part(orb(0.16, 7, 5), "#ffc531", 0, 1.42, 0),
]);
// Two big alien defenders with their arms up, a gap to drive between them. Each is `w` wide and `h` tall.
export const defenderShape = (w, h, shirt, trim, skin, hair) => { const g = mergeGeometries([
  ...[-1, 1].flatMap((s) => [part(rod(0.17, 0.15, 0.9, 8), skin, s * 0.42, 0.55, 0), part(box(0.42, 0.24, 0.72), "#ffffff", s * 0.44, 0.12, -0.1), part(rod(0.3, 0.27, 0.55, 9), trim, s * 0.38, 0.95, 0),
    part(rod(0.15, 0.17, 1.25, 8), skin, s * 0.86, 2.35, 0, [0, 0, -s * 0.22]), part(orb(0.27, 9, 7), skin, s * 1, 3.08, 0, [0, 0, 0], [0.95, 1.15, 0.55]), part(rod(0.19, 0.19, 0.16, 9), trim, s * 0.94, 2.78, 0, [0, 0, -s * 0.22]),
    part(orb(0.15, 8, 6), "#ffffff", s * 0.2, 2.58, -0.44, [0, 0, 0], [0.85, 1.1, 0.5]), part(orb(0.075, 6, 5), "#10131a", s * 0.18, 2.57, -0.51), part(box(0.28, 0.07, 0.1), "#1d1410", s * 0.2, 2.78, -0.46, [0, 0, s * 0.35])]),
  part(rod(0.68, 0.6, 1.15, 12), shirt, 0, 1.62, 0, [0, 0, 0], [1, 1, 0.62]), part(rod(0.7, 0.7, 0.12, 12), trim, 0, 1.12, 0, [0, 0, 0], [0.9, 1, 0.58]), part(rod(0.24, 0.24, 0.05, 14), trim, 0, 1.68, -0.43, [Math.PI / 2, 0, 0]),
  part(orb(0.52, 14, 10), skin, 0, 2.55, 0, [0, 0, 0], [0.95, 1, 0.9]), ...[-1, 0, 1].map((i) => part(cone(0.16, 0.55, 5), hair, i * 0.3, 3.08 - Math.abs(i) * 0.1, 0, [0, 0, -i * 0.5])), part(rod(0.55, 0.55, 0.13, 14), trim, 0, 2.82, 0, [0, 0, 0], [0.92, 1, 0.88]), part(ring(0.17, 0.04, Math.PI), "#3a0a10", 0, 2.24, -0.45),
]); g.computeBoundingBox(); const b = g.boundingBox; g.scale(w / (b.max.x - b.min.x), h / b.max.y, 1); return g; };
