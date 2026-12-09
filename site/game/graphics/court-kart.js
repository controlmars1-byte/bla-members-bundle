// Original COURT KINGZ ride: a low-poly court kart built into one opaque draw.
// Geometry is baked once per paint/number combination, then shared by every rig.
// Nothing here changes contact radius, jump logic, steering, stats or loadout UI.
import * as THREE from "three";
import { courtKartStyle, rearJerseyStrokes } from "./kart-style.js";

const material = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.58,
  metalness: 0.12,
});
const geometryCache = new Map();
const MAX_STYLES = 24;
const PAD = "#101827";
const SHADOW = "#182335";
const RUBBER = "#080c14";
const SEAM = "#39202e";
const ORANGE = "#ff8c32";
const CREAM = "#fff3d7";
const GOLD = "#f5c451";
const AQUA = "#22d3ee";

function bakeKart(accent, number) {
  const positions = [], normals = [], colors = [];
  const shade = new THREE.Color(accent).lerp(new THREE.Color(SHADOW), 0.46);
  const bright = new THREE.Color(accent).lerp(new THREE.Color("#ffffff"), 0.32);
  function add(raw, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    const g = raw.index ? raw.toNonIndexed() : raw;
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const p = g.getAttribute("position").array;
    const n = g.getAttribute("normal").array;
    const c = new THREE.Color(color);
    positions.push(...p);
    normals.push(...n);
    for (let i = 0; i < p.length; i += 3) colors.push(c.r, c.g, c.b);
    if (g !== raw) g.dispose();
    raw.dispose();
  }

  const box = (w, h, d, c, x, y, z) => add(new THREE.BoxGeometry(w, h, d), c, x, y, z);
  const outline = new THREE.Shape();
  outline.moveTo(-0.53, -0.93);
  outline.lineTo(0.53, -0.93);
  outline.lineTo(0.65, -0.78);
  outline.lineTo(0.65, 0.48);
  outline.lineTo(0.45, 0.95);
  outline.lineTo(0.23, 1.03);
  outline.lineTo(-0.23, 1.03);
  outline.lineTo(-0.45, 0.95);
  outline.lineTo(-0.65, 0.48);
  outline.lineTo(-0.65, -0.78);
  outline.closePath();
  const shell = new THREE.ExtrudeGeometry(outline, {
    depth: 0.17, bevelThickness: 0.064, bevelSize: 0.045,
    bevelSegments: 1, curveSegments: 1, steps: 1,
  });
  add(shell, SHADOW, 0, 0.49, 0, Math.PI / 2);
  box(0.93, 0.17, 1.55, PAD, 0, 0.26, 0);
  box(0.74, 0.14, 0.86, PAD, 0, 0.58, -0.19);
  box(0.66, 0.23, 0.19, shade, 0, 0.66, -0.60);

  // Court stripes on the deck and four compact wheels with warm hub caps.
  for (const sign of [-1, 1]) {
    const x = sign * 0.53;
    box(0.12, 0.016, 1.23, accent, x, 0.554, 0.04);
    box(0.035, 0.018, 0.82, CREAM, sign * 0.46, 0.556, 0.15);
    box(0.13, 0.022, 0.18, GOLD, x, 0.557, 0.69);
    box(0.21, 0.10, 0.07, accent, sign * 0.43, 0.44, -0.943);
    box(0.19, 0.060, 0.069, AQUA, sign * 0.43, 0.35, -0.941);
    for (const z of [-0.62, 0.54]) {
      add(new THREE.CylinderGeometry(0.23, 0.23, 0.20, 12), RUBBER, sign * 0.76, 0.247, z, 0, 0, Math.PI / 2);
      add(new THREE.CylinderGeometry(0.128, 0.128, 0.035, 10), GOLD, sign * 0.872, 0.247, z, 0, 0, Math.PI / 2);
      box(0.23, 0.10, 0.48, bright, sign * 0.74, 0.505, z);
    }
  }

  // Rear basketball mark reads from the chase camera; its dark seams are geometry.
  add(new THREE.SphereGeometry(0.222, 14, 10), ORANGE, 0, 0.38, -1.012);
  for (const ry of [-0.57, 0.57]) {
    add(new THREE.TorusGeometry(0.222, 0.013, 4, 20), SEAM, 0, 0.38, -1.012, 0, ry);
  }
  add(new THREE.TorusGeometry(0.222, 0.013, 4, 20), SEAM, 0, 0.38, -1.012, Math.PI / 2);

  // Scoreboard-style jersey number, facing the camera behind the kart. No font,
  // external texture or branding asset, and still part of the same geometry.
  box(0.37, 0.27, 0.09, GOLD, 0, 0.81, -0.76);
  box(0.338, 0.234, 0.024, PAD, 0, 0.81, -0.81);
  for (const [x, y, w, h] of rearJerseyStrokes(number)) {
    box(w, h, 0.009, CREAM, x, 0.81 + y, -0.826);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export function buildCourtKart({ accent, number } = {}) {
  const { paint, jersey, key } = courtKartStyle({ accent, number });
  let geometry = geometryCache.get(key);
  if (!geometry) {
    geometry = bakeKart(paint, jersey);
    // Never keep arbitrary future paints in memory indefinitely. Extra options
    // render as normal without evicting a geometry a current racer might use.
    if (geometryCache.size < MAX_STYLES) geometryCache.set(key, geometry);
  }
  const kart = new THREE.Mesh(geometry, material);
  kart.name = "court-kart";
  return kart;
}
