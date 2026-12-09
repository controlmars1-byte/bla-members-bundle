// Original LOLNBA night-court paint. Only draw onto known, permanent court sections.
// The art is one colour-attributed mesh; there are no extra texture or CDN requests.
export const NIGHT = Object.freeze({
  foundation: "#141c32",
  deck: "#26364e",
  lane: "#30415a",
  trim: "#947143",
  gold: "#c29959",
  crown: "#dbb76e",
  cyan: "#62e4fa",
  safeLane: "#236880",
  ballShells: Object.freeze(["#ff9c43", "#ed6a74", "#f5bb59"]),
  seams: "#1b1420",
  rimInner: "#e5482e",
  rimGold: "#ffbb61",
});

const CROWN_PATH = Object.freeze([
  [-1.2, -0.53], [-1.54, 0.77], [-0.56, 0.2], [0, 0.99],
  [0.56, 0.2], [1.54, 0.77], [1.2, -0.53], [-1.2, -0.53],
]);

export function coursePaint(segments, { halfWidth, warmUp, finishZ, spring, checkpointZ }) {
  const marks = [];
  const add = (x0, x1, z0, z1, color, y = 0.012) => {
    if (x1 > x0 && z1 > z0) marks.push({ x0, x1, z0, z1, color, y });
  };
  const solidAt = (z0, z1) => segments.some(([a, b]) => z0 > a && z1 < b);
  for (const [a, b] of segments) {
    for (const sign of [-1, 1]) {
      const edge = sign * (halfWidth + 0.32);
      add(edge - 0.046, edge + 0.046, a + 0.03, b - 0.03, NIGHT.trim);
    }
  }
  // Subtle transverse marks only on solid floor; never paint a line into a gap.
  for (let z = 20; z < finishZ; z += 32) {
    if (!solidAt(z - 0.07, z + 0.07) || Math.abs(z - finishZ) < 3 || Math.abs(z - checkpointZ) < 3) continue;
    for (const sign of [-1, 1]) {
      const x = sign * (halfWidth - 0.8);
      add(x - 0.6, x + 0.6, z - 0.07, z + 0.07, NIGHT.gold);
    }
  }
  // Keep the cue inside the already-reserved safe corridor, not the rolling path.
  // Only paint it through the actual warm-up; other sidelines are not guaranteed safe.
  if (warmUp?.safeEdge > 1.25 && solidAt(warmUp.z - 7, warmUp.z + warmUp.length)) {
    const lo = halfWidth - Math.min(0.72, warmUp.safeEdge - 1.03);
    for (const sign of [-1, 1]) {
      const x0 = sign === 1 ? lo : -halfWidth + 0.05;
      const x1 = sign === 1 ? halfWidth - 0.05 : -lo;
      const a = warmUp.z - 7, b = warmUp.z + warmUp.length;
      add(x0, x1, a, b, NIGHT.safeLane, 0.018);
      for (let z = a + 0.42; z < b - 0.3; z += 2.1) {
        add(x0 + 0.035, x1 - 0.035, z, z + 0.28, NIGHT.cyan, 0.023);
      }
    }
  }
  // Two approach marks frame the spring pads without implying the water is solid.
  if (spring && solidAt(spring.z - 2.2, spring.z - 1.1)) {
    for (const pad of spring.pads.filter(({ x }) => Math.abs(x) > 1)) {
      add(pad.x - 0.6, pad.x + 0.6, spring.z - 2.2, spring.z - 2.03, NIGHT.cyan);
      add(pad.x - 0.32, pad.x + 0.32, spring.z - 1.3, spring.z - 1.13, NIGHT.cyan);
    }
  }
  return { marks, crowns: [7, 74, 278, finishZ - 17].filter((z) => solidAt(z - 2, z + 2)) };
}

export function paintGeometry(THREE, { marks, crowns }) {
  const vertices = [], palette = [], c = new THREE.Color();
  function quad(p0, p1, p2, p3, color, y) {
    c.set(color);
    for (const [x, z] of [p0, p1, p2, p0, p2, p3]) {
      vertices.push(x, y, z); palette.push(c.r, c.g, c.b);
    }
  }
  for (const { x0, x1, z0, z1, color, y } of marks) {
    quad([x0, z0], [x0, z1], [x1, z1], [x1, z0], color, y);
  }
  for (const z of crowns) {
    const stroke = 0.085;
    for (let i = 1; i < CROWN_PATH.length; i++) {
      const [ax, az] = CROWN_PATH[i - 1], [bx, bz] = CROWN_PATH[i];
      const l = Math.hypot(bx - ax, bz - az);
      const dx = (bz - az) * stroke / l, dz = -(bx - ax) * stroke / l;
      quad([ax - dx, z + az - dz], [bx - dx, z + bz - dz],
        [bx + dx, z + bz + dz], [ax + dx, z + az + dz], NIGHT.crown, 0.016);
    }
    quad([-1.18, z - 0.95], [-1.18, z - 0.8], [1.18, z - 0.8], [1.18, z - 0.95], NIGHT.gold, 0.016);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(palette, 3));
  return g;
}

// Hot and cool arcs stay on the rim itself (no particle system or extra draw).
export function heatRimGeometry(THREE) {
  const g = new THREE.TorusGeometry(1, 0.12, 8, 28);
  const positions = g.getAttribute("position");
  const hot = new THREE.Color(NIGHT.rimGold), base = new THREE.Color(NIGHT.rimInner);
  const c = new THREE.Color(), palette = [];
  for (let i = 0; i < positions.count; i++) {
    const a = Math.atan2(positions.getY(i), positions.getX(i));
    const t = Math.pow((0.5 + 0.5 * Math.cos(a * 2 - 0.5)), 3);
    c.copy(base).lerp(hot, t); palette.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(palette, 3));
  return g;
}

// One instanced mesh for all flames, not particles or individual lights. Each
// tongue uses crossed opaque shapes so it reads from either chase-camera angle.
export function flameTongueGeometry(THREE) {
  const vertices = [], colors = [], phases = [], weights = [];
  const base = new THREE.Color("#cc3b25"), ember = new THREE.Color("#ff551c");
  const gold = new THREE.Color("#ffae42"), pale = new THREE.Color("#fff2a5");
  function vertex(p, color, phase) {
    vertices.push(p[0], p[1], p[2]); colors.push(color.r, color.g, color.b);
    phases.push(phase); weights.push(p[3]);
  }
  for (let i = 0; i < 20; i++) {
    const angle = i / 20 * Math.PI * 2;
    const c = Math.cos(angle), s = Math.sin(angle);
    if (s < -0.36) continue; // no tongues poking through the floor
    const phase = i * 2.39996;
    const height = 0.22 + 0.14 * (0.5 + 0.5 * Math.sin(phase));
    const width = 0.052 + 0.029 * (0.5 + 0.5 * Math.cos(phase));
    const lean = (i % 2 ? 1 : -1) * width * 0.78;
    for (let plane = 0; plane < 2; plane++) {
      const point = (radial, lateral, weight) => [c * radial - (plane ? 0 : s * lateral),
        s * radial + (plane ? 0 : c * lateral), plane ? lateral * 0.8 : 0.019, weight];
      const root = [point(1.055, -width * 0.65, 0), point(1.055, width * 0.65, 0)];
      const mid = [point(1.14, -width, 0.2), point(1.15, width, 0.28)];
      const bend = [point(1.12 + height * 0.4, -width * 0.45 + lean, 0.58),
        point(1.16 + height * 0.48, width * 0.32 + lean, 0.78)];
      const tip = point(1.06 + height, lean * 2.05, 1);
      const core = point(1.135 + height * 0.22, lean * 0.32, 0.54);
      const tri = (a, ac, b, bc, c, cc) => { vertex(a, ac, phase); vertex(b, bc, phase); vertex(c, cc, phase); };
      tri(root[0], base, root[1], base, core, pale);
      tri(root[1], base, mid[1], ember, core, pale);
      tri(mid[1], ember, bend[1], gold, core, pale);
      tri(bend[1], gold, tip, gold, core, pale);
      tri(tip, gold, bend[0], ember, core, pale);
      tri(bend[0], ember, mid[0], ember, core, pale);
      tri(mid[0], ember, root[0], base, core, pale);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setAttribute("flamePhase", new THREE.Float32BufferAttribute(phases, 1));
  g.setAttribute("flameWeight", new THREE.Float32BufferAttribute(weights, 1));
  g.computeBoundingSphere();
  g.boundingSphere.radius += 0.08; // include the animated tip sway
  return g;
}

export function makeFlameMaterial(THREE, time) {
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.flameTime = time;
    shader.vertexShader = shader.vertexShader.replace("#include <common>",
      `#include <common>
       attribute float flamePhase;
       attribute float flameWeight;
       uniform float flameTime;`);
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>",
      `#include <begin_vertex>
       vec2 radial = normalize(position.xy);
       float flutter = sin(flameTime * 7.5 + flamePhase);
       transformed.xy += radial * (flutter * 0.05 * flameWeight);
       transformed.z += sin(flameTime * 5.0 + flamePhase) * 0.045 * flameWeight;`);
  };
  return material;
}
