// Procedural, decorative fire only. Two crossed cards per cluster keep the
// flame readable when the rim turns side-on. Each ring is an instance of one
// indexed batch: no particles, textures, lights or transparent sorting.
const STATIC_FRAME = 0.61;
const TAU = Math.PI * 2;
const CLUSTERS = 19;

export function hoopFlameTime(raceTime, reduceMotion) {
  return reduceMotion || !Number.isFinite(raceTime) ? STATIC_FRAME : Math.max(0, raceTime);
}

export function hoopFlameGeometry(THREE) {
  const positions = [], uv = [], phases = [], indices = [];
  for (let i = 0; i < CLUSTERS; i++) {
    const angle = i / CLUSTERS * TAU + 0.045 * Math.sin(i * 5.3);
    const c = Math.cos(angle), s = Math.sin(angle);
    if (s < -0.50) continue; // leave the lower metal rim readable
    const seed = i * 2.3999632;
    const rootX = c * 1.075, rootY = s * 1.075;
    const dx = 0.56 * c, dy = 0.98 + 0.15 * s;
    const height = 0.34 + 0.36 * (0.5 + 0.5 * Math.sin(seed));
    const width = 0.28 + 0.17 * (0.5 + 0.5 * Math.cos(seed * 1.8));
    for (let plane = 0; plane < 2; plane++) {
      const first = positions.length / 3;
      for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) {
        positions.push(
          rootX + dx * height * y - (plane ? 0 : dy * width * x),
          rootY + dy * height * y + (plane ? 0 : dx * width * x),
          plane ? width * x * 0.64 : 0.015,
        );
        uv.push(x, y);
        phases.push(seed + plane * 0.27);
      }
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("flameCoord", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("flamePhase", new THREE.Float32BufferAttribute(phases, 1));
  g.setIndex(indices);
  g.computeBoundingSphere();
  return g;
}

export function makeHoopFlameMaterial(THREE, time) {
  // Hard alpha-cut surface (no blending); soft inner banding comes from the
  // shader. Depth testing lets the original metal rim and scene occlude it.
  const material = new THREE.MeshBasicMaterial({ alphaTest: 0.34, toneMapped: false, side: THREE.DoubleSide });
  const place = THREE.Material?.prototype.onBeforeCompile; // the loop bend, shared by every material
  material.onBeforeCompile = (shader) => {
    place?.call(material, shader);
    shader.uniforms.hoopFireTime = time;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      attribute vec2 flameCoord;
      attribute float flamePhase;
      varying vec2 vFlameCoord;
      varying float vFlameSeed;
    `);
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vFlameCoord = flameCoord;
      vFlameSeed = flamePhase;
      #ifdef USE_INSTANCING
        vFlameSeed += instanceMatrix[3].z * 0.071;
      #endif
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      uniform float hoopFireTime;
      varying vec2 vFlameCoord;
      varying float vFlameSeed;
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      float y = vFlameCoord.y;
      float t = hoopFireTime;
      float seed = vFlameSeed;
      // A base fixed on the metal and widening curl toward the tip. Two rolling
      // waves rise through each cluster with different speeds and phases.
      float lift = 0.78 + 0.14 * sin(t * 5.5 + seed) + 0.07 * sin(t * 8.3 + seed * 1.9);
      float curve = y * (0.34 * sin(4.6 * y - 4.1 * t + seed) +
                         0.17 * sin(8.1 * y - 5.2 * t + seed * 0.7));
      float ripples = 0.84 + 0.15 * sin(y * 16.0 - t * 8.6 + seed);
      float width = (0.7 - 0.46 * y) * ripples * sqrt(max(0.0, 1.0 - y / lift));
      float side = abs(vFlameCoord.x - curve);
      // A second overlapping rising lobe makes the ends fork instead of
      // reading as one evenly spaced row of triangles.
      float flip = sin(seed * 2.1) < 0.0 ? -1.0 : 1.0;
      float branchY = (y - 0.23) / (0.47 + 0.11 * sin(seed + t * 3.8));
      float branchWidth = 0.32 * sin(clamp(branchY, 0.0, 1.0) * 3.14159);
      float branchSide = abs(vFlameCoord.x - curve - (0.41 + y * 0.12) * flip);
      float edge = max(width - side, branchWidth - branchSide);
      float energy = smoothstep(0.01, max(fwidth(edge) * 1.4, 0.09), edge);
      float band = clamp(0.5 + 0.5 * sin(y * 18.0 - 8.0 * t + seed + 3.0 * side), 0.0, 1.0);
      float hot = smoothstep(0.13, 0.43, edge) * (1.0 - smoothstep(0.28, 0.91, y));
      vec3 ember = vec3(0.69, 0.017, 0.005);
      vec3 amber = vec3(1.0, 0.25, 0.008);
      vec3 gold = vec3(1.0, 0.60, 0.077);
      vec3 core = vec3(1.0, 0.84, 0.42);
      vec3 fire = mix(ember, amber, clamp(0.32 + 0.34 * band + 0.31 * energy, 0.0, 1.0));
      fire = mix(fire, gold, hot);
      fire = mix(fire, core, hot * hot * (0.55 + 0.38 * band));
      float blueRoot = (1.0 - smoothstep(0.03, 0.27, y)) *
                       smoothstep(0.25, 0.72, sin(seed * 0.81)) * energy;
      fire = mix(fire, vec3(0.12, 0.26, 0.98), blueRoot * 0.83);
      diffuseColor.rgb *= fire;
      diffuseColor.a *= energy;
    `);
  };
  return material;
}
