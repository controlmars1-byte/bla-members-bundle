// The court deck, city and trackside scenery, built in short pieces so only what is near gets drawn.
// Split the road from optional stands, skyline and painted boards. Original art, no real marks.
import * as THREE from "three";
import { NIGHT } from "./night-court-art.js";
import { loopBend } from "./loop-track.js";

const PIECE = 120, CUT = 4, TAU = Math.PI * 2;
const tones = new Map();
const tone = (hex, dim = 1) => { const key = hex + dim; if (!tones.has(key)) tones.set(key, new THREE.Color(hex).multiplyScalar(dim)); return tones.get(key); };

class Shape {
  constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; }
  // Four corners, anticlockwise from the side you see.
  quad(a, b, c, d, color) {
    const u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (const q of [a, b, c, a, c, d]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.c.push(color.r, color.g, color.b); }
    this.uv.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  top(x0, x1, z0, z1, y, color) { this.quad([x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0], color); }
  // A wall that faces the court: standing on the left (side 1) it faces -x, on the right (side -1) +x.
  facing(side, x, z0, z1, y0, y1, color) { side < 0 ? this.quad([x, y0, z1], [x, y0, z0], [x, y1, z0], [x, y1, z1], color) : this.quad([x, y0, z0], [x, y0, z1], [x, y1, z1], [x, y1, z0], color); }
  // A wall that faces the racer coming at it.
  front(x0, x1, y0, y1, z, color) { this.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], color); }
  // A box without the two sides nobody sees: underneath and the far end.
  box(x0, x1, y0, y1, z0, z1, color) {
    this.front(x0, x1, y0, y1, z0, color); this.top(x0, x1, z0, z1, y1, color);
    this.facing(-1, x1, z0, z1, y0, y1, color); this.facing(1, x0, z0, z1, y0, y1, color);
  }
  ball(x, y, z, r, seg, rings, paint) {
    const at = (i, j) => { const a = TAU * i / seg, b = Math.PI * j / rings; return [x + r * Math.sin(b) * Math.cos(a), y - r * Math.cos(b), z + r * Math.sin(b) * Math.sin(a)]; };
    for (let i = 0; i < seg; i++) for (let j = 0; j < rings; j++) this.quad(at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), paint(i, j));
  }
  geometry(withUv = false) {
    const g = new THREE.BufferGeometry(), set = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    set("position", this.p, 3); set("normal", this.n, 3); set("color", this.c, 3); if (withUv) set("uv", this.uv, 2);
    return g;
  }
}

function boardMaterial() {
  const c = document.createElement("canvas"); c.width = 512; c.height = 160;
  const g = c.getContext("2d");
  if (g) {
    g.fillStyle = "#170509"; g.fillRect(0, 0, 512, 160); g.strokeStyle = "#ffcf5c"; g.lineWidth = 8; g.strokeRect(8, 8, 496, 144);
    g.textAlign = "center"; g.fillStyle = "#ffcf5c"; g.font = "900 66px Impact,'Arial Black',sans-serif"; g.fillText("COURT KINGZ", 256, 84, 460);
    g.fillStyle = "#fff"; g.font = "800 25px Arial,sans-serif"; g.fillText("EVERY GAME HAS A KING", 256, 126, 440);
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}

const CROWD = ["#e0453f", "#f3a93b", "#3f8fe0", "#45c08a", "#9a63dd", "#e8e4da", "#db5f9f"], SKIN = ["#7a4a2e", "#a86a44", "#d79c74", "#53321f"];
function stand({ solid }, side, z, seed) {
  for (let row = 0; row < 3; row++) {
    const a = side * (17 + row * 1.7), b = side * (18.7 + row * 1.7), y = 0.9 + row * 0.95;
    for (let j = 0; j < 4; j++) solid.box(Math.min(a, b), Math.max(a, b), 0, y, z + j * 4, z + j * 4 + 4, tone(row % 2 ? "#33415f" : "#3d4d70"));
    for (let i = 0; i < 9; i++) {
      const n = (seed * 7 + row * 5 + i * 3) % 11; if (n === 4) continue; // some empty seats
      const x = side * (17.75 + row * 1.7), pz = z + 0.9 + i * 1.72 + (n % 3) * 0.12, tall = 0.85 + (n % 4) * 0.1;
      solid.box(x - 0.32, x + 0.32, y, y + tall, pz - 0.36, pz + 0.36, tone(CROWD[(n + i) % CROWD.length]));
      solid.box(x - 0.22, x + 0.22, y + tall, y + tall + 0.46, pz - 0.22, pz + 0.22, tone(SKIN[(n + row) % SKIN.length]));
    }
  }
}
function field(solid, glow, side, z, ground, line) {
  const a = Math.min(side * 16.4, side * 27), b = Math.max(side * 16.4, side * 27);
  solid.top(a, b, z, z + 8, 0.02, ground); solid.top(a, b, z + 8, z + 16, 0.02, ground);
  for (const zz of [z + 0.2, z + 15.7]) glow.top(a, b, zz, zz + 0.16, 0.05, line);
  for (const x of [a + 0.1, b - 0.26]) for (const zz of [z, z + 8]) glow.top(x, x + 0.16, zz, zz + 8, 0.05, line);
}
function sideCourt({ solid, glow }, side, z) {
  const far = 27, line = tone("#ffe1a0", 0.8), grey = tone("#2b3346"), red = tone("#ff5a3c");
  field(solid, glow, side, z, tone("#8a4a2c"), line);
  const arc = (k, r) => [side * (far - 1.6 - Math.sin(Math.PI * k / 14) * r), 0.05, z + 8 + Math.cos(Math.PI * k / 14) * r];
  for (let i = 0; i < 14; i++) glow.quad(arc(i, 6.4), arc(i + 1, 6.4), arc(i + 1, 6.2), arc(i, 6.2), line);
  const post = side * far, board = side * (far - 1.2);
  solid.box(post - 0.15, post + 0.15, 0, 4.1, z + 7.85, z + 8.15, grey);
  solid.box(Math.min(post, board), Math.max(post, board), 3.7, 3.9, z + 7.9, z + 8.1, grey);
  solid.facing(side, board, z + 6.6, z + 9.4, 3.2, 5, tone("#eef2ff"));
  for (const y of [3.45, 4.2]) glow.facing(side, board - side * 0.03, z + 7.45, z + 8.55, y, y + 0.1, red);
  const rim = (k, w) => [board - side * 0.62 + Math.cos(TAU * k / 10) * w, 3.3, z + 8 + Math.sin(TAU * k / 10) * w];
  for (let i = 0; i < 10; i++) glow.quad(rim(i, 0.5), rim(i + 1, 0.5), rim(i + 1, 0.38), rim(i, 0.38), tone("#ff7a2e"));
}
function soccerPitch({ solid, glow }, side, z) {
  const line = tone("#e9fff0", 0.85), x = side * 26.6;
  field(solid, glow, side, z, tone("#2f7a3f"), line);
  const box = [Math.min(side * 22.5, x), Math.max(side * 22.5, x)];
  glow.top(...box, z + 3.4, z + 3.55, 0.05, line); glow.top(...box, z + 12.5, z + 12.65, 0.05, line);
  glow.top(side * 22.5 - 0.08, side * 22.5 + 0.08, z + 3.4, z + 12.6, 0.05, line);
  for (const pz of [z + 5, z + 11]) solid.box(x - 0.1, x + 0.1, 0, 2.6, pz - 0.1, pz + 0.1, tone("#ffffff"));
  glow.facing(side, x - side * 0.1, z + 4.9, z + 11.1, 2.45, 2.65, tone("#ffffff"));
  for (let i = 1; i < 8; i++) glow.facing(side, x + side * 0.6, z + 5 + i * 0.75, z + 5.05 + i * 0.75, 0, 2.5, tone("#9fb3bd"));
  for (let i = 1; i < 4; i++) glow.facing(side, x + side * 0.6, z + 5, z + 11, i * 0.62, i * 0.62 + 0.05, tone("#9fb3bd"));
  solid.ball(side * 20, 0.62, z + 7, 0.6, 8, 6, (i, j) => tone((i + j * 2) % 5 === 0 ? "#15171d" : "#f4f6f8"));
}
function floodlight({ solid, glow }, side, z) {
  const x = side * 16.2;
  solid.box(x - 0.22, x + 0.22, 0, 13, z - 0.22, z + 0.22, tone("#39435c"));
  solid.box(x - 2.1, x + 2.1, 12.2, 14.4, z - 0.15, z + 0.15, tone("#222a3d"));
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) glow.front(x - 1.75 + i * 1.25, x - 0.75 + i * 1.25, 12.45 + j, 13.2 + j, z - 0.2, tone("#fff3cf"));
}
function billboard({ solid, boards }, side, z) {
  const x0 = Math.min(side * 15.4, side * 27), x1 = Math.max(side * 15.4, side * 27);
  for (const x of [x0 + 1.6, x1 - 1.6]) solid.box(x - 0.2, x + 0.2, 0, 4, z + 0.2, z + 0.6, tone("#39435c"));
  solid.box(x0, x1, 3.6, 7.6, z + 0.05, z + 0.5, tone("#5b1420"));
  boards.front(x0 + 0.2, x1 - 0.2, 3.8, 7.4, z, tone("#ffffff"));
}
// A giant ball on a plinth: basketball with a crown, soccer ball or tennis ball in turn.
function bigBall({ solid, glow }, side, z, seed) {
  const x = side * 20.5, y = 4.4, r = 2.9, kind = seed % 3;
  solid.box(x - 1.5, x + 1.5, 0, 1.7, z - 1.5, z + 1.5, tone("#3a2230"));
  solid.ball(x, y, z, r, 12, 8, kind === 0 ? (i, j) => tone(i % 6 === 0 || j === 4 ? "#2a1512" : "#e8792c")
    : kind === 1 ? (i, j) => tone((i % 4 === 0 && j % 3 === 1) || ((i + 2) % 4 === 0 && j % 3 === 2) ? "#15171d" : "#f1f4f7")
      : (i, j) => tone(Math.abs(j - 3.5 - 2.2 * Math.sin(TAU * i / 6)) < 0.8 ? "#ffffff" : "#c9e23a"));
  if (kind) return;
  const gold = tone("#ffc94a"), at = (k, h) => [x + 1.35 * Math.cos(TAU * k / 6), y + r - 0.35 + h, z + 1.35 * Math.sin(TAU * k / 6)];
  for (let i = 0; i < 6; i++) { glow.quad(at(i, 0), at(i + 1, 0), at(i + 1, 0.55), at(i, 0.55), gold); glow.quad(at(i, 0.5), at(i + 1, 0.5), at(i + 0.5, 1.7), at(i + 0.5, 1.7), gold); }
}
const EXTRAS = [stand, sideCourt, billboard, bigBall, floodlight, stand, soccerPitch];
// Arrow boards on the outside of a real bend, pointing the way it goes.
function arrows({ solid, glow }, z, bend) {
  const way = Math.sign(bend), x = -way * 14.9, c = tone(way > 0 ? "#ffb02e" : "#4fe3ff");
  solid.box(x - 1.35, x + 1.35, 0.9, 3.1, z, z + 0.2, tone("#10131f")); solid.box(x - 0.1, x + 0.1, 0, 0.9, z + 0.05, z + 0.2, tone("#39435c"));
  for (const off of [-0.55, 0.35]) for (const up of [1, -1]) {
    const a = x + way * (off + 0.6), b = x + way * off;
    glow.quad([a, 2, z - 0.04], [a - way * 0.32, 2, z - 0.04], [b - way * 0.32, 2 + up * 0.8, z - 0.04], [b, 2 + up * 0.8, z - 0.04], c);
  }
}

const STRIPS = [[-0.5, -0.39, NIGHT.foundation], [-0.39, -0.26, NIGHT.lane], [-0.26, 0.26, NIGHT.deck], [0.26, 0.39, NIGHT.lane], [0.39, 0.5, NIGHT.foundation]];
function deck({ solid }, segments, from, to, width, half) {
  for (const [a, b] of segments) {
    const lo = Math.max(a, from), hi = Math.min(b, to); if (hi <= lo) continue;
    if (lo === a) solid.front(-width / 2, width / 2, -0.5, 0, lo, tone(NIGHT.foundation));
    const n = Math.max(1, Math.ceil((hi - lo) / CUT)), d = (hi - lo) / n;
    for (let i = 0; i < n; i++) for (const [x0, x1, color] of STRIPS) solid.top(width * x0, width * x1, lo + i * d, lo + (i + 1) * d, 0, tone(color));
  }
  const rail = tone("#27354e");
  for (let z = from; z < to; z += CUT) for (const side of [-1, 1]) {
    const x = side * (half + 1.2), z1 = Math.min(to, z + CUT);
    solid.top(x - 0.2, x + 0.2, z, z1, 0.9, rail); solid.facing(side, x - side * 0.2, z, z1, 0, 0.9, rail); solid.facing(-side, x + side * 0.2, z, z1, -0.5, 0.9, rail);
  }
}
const HOUSES = ["#a2acc8", "#d8deed", "#93aad0", "#c7d6f1"];
function skyline({ solid, glow }, from, to, step) {
  for (let i = Math.ceil(from / step); i * step < to; i++) for (const side of [-1, 1]) {
    const n = i * 2 + (side > 0 ? 1 : 0) + 400, z = i * step, h = 11 + (n * 37) % 25, w = 9 + (n * 11) % 7, x = side * (36 + (n * 5) % 9);
    solid.box(x - w / 2, x + w / 2, 0, h, z - w / 2, z + w / 2, tone("#202c42").clone().multiply(tone(HOUSES[n % 4])).multiplyScalar(1.5));
    for (let k = 0; k < 9; k++) {
      const wy = 2 + ((k * 7 + n) % Math.max(1, Math.floor(h - 3))), off = ((k * 3 + n) % Math.floor(w - 1)) - w / 2 + 0.7, c = tone((n + k) % 5 === 0 ? "#64789a" : "#c79a50", 0.8);
      if (k % 3) glow.facing(side, x - side * (w / 2 + 0.06), z + off, z + off + 0.7, wy, wy + 0.8, c);
      else glow.front(x + off, x + off + 0.7, wy, wy + 0.8, z - w / 2 - 0.06, c);
    }
  }
}

export function makeTrackside({ segments, marks, from, to, width, half, finishZ }) {
  const root = new THREE.Group(); root.name = "Loop court and city";
  const solidMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide });
  solidMaterial.color.setScalar(1.6); // the night city stays readable on a phone in daylight
  const boards = boardMaterial();
  // Long painted stripes are cut into short ones so they follow the court.
  const cut = marks.flatMap((m) => { const n = Math.max(1, Math.ceil((m.z1 - m.z0) / CUT)), d = (m.z1 - m.z0) / n; return Array.from({ length: n }, (_, i) => ({ ...m, z0: m.z0 + i * d, z1: m.z0 + (i + 1) * d })); });
  for (let a = Math.floor(from / PIECE) * PIECE; a < to; a += PIECE) {
    const lo = Math.max(a, from), hi = Math.min(a + PIECE, to), out = { solid: new Shape(), glow: new Shape(), boards: new Shape() };
    deck(out, segments, lo, hi, width, half);
    for (const m of cut) if (m.z0 >= lo && m.z0 < hi) out.glow.top(m.x0, m.x1, m.z0, m.z1, m.y, tone(m.color));
    // Keep the road and markings in every graphics mode. Only decorative
    // geometry is skipped when the device needs a lighter scene.
    const decor = {solid:new Shape(), glow:new Shape(), boards:out.boards};
    skyline(decor, lo, hi, 24);
    for (let k = Math.ceil(lo / 24); k * 24 < hi; k++) {
      const make = EXTRAS[((k * 3 + Math.floor(k / 7)) % 7 + 7) % 7], long = make === stand || make === sideCourt || make === soccerPitch;
      if (k * 24 + 17 < to) make(decor, k % 2 ? 1 : -1, k * 24 + (long ? 0 : 8), Math.abs(k));
    }
    for (let z = Math.ceil(lo / 20) * 20; z < hi; z += 20) if (z > 20 && z < finishZ - 20 && Math.abs(loopBend(z)) > 1 / 330) arrows(out, z, loopBend(z));
    for (const [shape, material, uv] of [[out.solid, solidMaterial], [out.glow, glowMaterial], [out.boards, boards, true], [decor.solid, solidMaterial], [decor.glow, glowMaterial]]) {
      if (!shape.p.length) continue;
      const mesh = new THREE.Mesh(shape.geometry(uv), material); mesh.matrixAutoUpdate = false; mesh.userData.decoration = shape !== out.solid && shape !== out.glow;
      mesh.userData.lo=lo; mesh.userData.hi=hi;
      root.add(mesh);
    }
  }
  return root;
}
