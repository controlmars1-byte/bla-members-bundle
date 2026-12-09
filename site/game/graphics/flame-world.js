// Rendering adapters for shared flame volumes, never a source of collisions.
// Core animation only moves color; it never shrinks, streaks beyond, or
// punches holes through a lethal volume. All branches use the same world pose.
export function makeFireCoreMaterial(THREE, time, shape) {
  const material = new THREE.MeshBasicMaterial({ toneMapped: false });
  material.name = "Deadly flame core: " + shape;
  material.customProgramCacheKey = () => "lolnba-deadly-fire-" + shape;
  const torus = shape === "torus";
  const sphere = shape === "sphere";
  material.onBeforeCompile = (shader) => {
    shader.uniforms.coreFireTime = time;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      varying vec3 vCoreLocal;
      varying float vCoreSeed;
      ${torus ? "attribute vec2 coreRadii;" : ""}
    `);
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vCoreLocal = position;
      vCoreSeed = instanceMatrix[3].z * 0.071 + instanceMatrix[3].x * 0.19;
      ${torus ? `// The shared descriptor controls both radii independently.
        vec2 center = normalize(position.xy);
        transformed.xy = center * coreRadii.x + (position.xy - center) * (coreRadii.y / 0.25);
        transformed.z = position.z * (coreRadii.y / 0.25);` : ""}
    `);
    const coords = torus
      ? "vec2(atan(vCoreLocal.y, vCoreLocal.x) * 1.27324, vCoreLocal.z * 2.0 + 0.5)"
      : sphere
        ? "vec2(atan(vCoreLocal.z, vCoreLocal.x) * 0.79577, vCoreLocal.y * 0.5 + 0.5)"
        : "vec2(vCoreLocal.x * 2.0 + vCoreLocal.z * 0.72, vCoreLocal.y * 0.5 + 0.5)";
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      uniform float coreFireTime;
      varying vec3 vCoreLocal;
      varying float vCoreSeed;
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      vec2 fire = ${coords};
      float rise = fire.y;
      float t = coreFireTime;
      float seed = vCoreSeed;
      float u = fire.x + 0.18 * sin(rise * 7.0 - 3.4 * t + seed);
      float cell = floor(u) * 2.399963 + seed;
      float sway = 0.27 * rise * sin(rise * 8.0 - t * 4.2 + cell);
      float height = 0.74 + 0.17 * sin(t * 3.2 + cell) + 0.09 * sin(t * 6.2 + cell * 1.7);
      float tongue = (0.45 - 0.15 * rise) * sqrt(max(0.0, 1.0 - rise / height));
      float edge = tongue - abs(fract(u) - 0.5 - sway);
      float heat = smoothstep(-0.12, 0.13, edge);
      float seams = 0.66 + 0.34 * sin(17.0 * rise + 4.0 * u - 7.0 * t + seed);
      float whiteCore = smoothstep(0.055, 0.32, edge) * (0.82 - 0.41 * rise) * seams;
      vec3 deep = vec3(0.71, 0.029, 0.008);
      vec3 amber = vec3(1.0, 0.32, 0.023);
      vec3 pale = vec3(1.0, 0.93, 0.58);
      diffuseColor.rgb = mix(mix(deep, amber, heat), pale, clamp(whiteCore * 1.16, 0.0, 1.0));
    `);
  };
  return material;
}


// The chase camera is behind the kart and fog is opaque by 170 m. Keep a
// generous buffer and test each volume's outer Z extent before submitting it.
export function inFireVisualRange(volume, playerZ) {
  const depth = volume.shape === "torus" ? volume.majorRadius + volume.tubeRadius
    : volume.shape === "box" ? volume.halfDepth : volume.radius;
  return volume.z + depth > playerZ - 31 && volume.z - depth < playerZ + 182;
}

// Three globally shared draws at most, not a mesh per obstacle per district.
export function createFireCoreBatches(THREE, scene, time, capacity = 240) {
  const torusSizes = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 2), 2);
  torusSizes.setUsage(THREE.DynamicDrawUsage);
  const torus = new THREE.TorusGeometry(1, 0.25, 12, 48);
  torus.setAttribute("coreRadii", torusSizes);
  const geometries = {
    sphere: new THREE.SphereGeometry(1, 18, 12),
    torus,
    box: new THREE.BoxGeometry(2, 2, 2),
  };
  const batches = Object.fromEntries(Object.entries(geometries).map(([shape, geometry]) => {
    const material = makeFireCoreMaterial(THREE, time, shape);
    const mesh = new THREE.InstancedMesh(geometry, material, capacity);
    mesh.count = 0;
    // Arena already culls by course position. Set bounds aside for these
    // world-space batches whose instances are rebuilt at every frame.
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.name = "Bright lethal flame volumes: " + shape;
    scene.add(mesh);
    return [shape, mesh];
  }));
  const meshList = Object.values(batches);
  const translation = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const axis = new THREE.Vector3(0, 1, 0);
  const rotation = new THREE.Quaternion();
  const matrix = new THREE.Matrix4();

  function begin() {
    for (const mesh of meshList) mesh.count = 0;
  }

  function add(volume) {
    const { shape, x, y, z } = volume;
    const mesh = batches[shape];
    if (!mesh || mesh.count >= capacity) throw new Error("Invalid or excess flame volume");
    const slot = mesh.count++;
    translation.set(x, y, z);
    rotation.identity();
    if (shape === "sphere") scale.setScalar(volume.radius);
    else if (shape === "box") scale.set(volume.halfWidth, volume.halfHeight, volume.halfDepth);
    else {
      scale.setScalar(1);
      torusSizes.setXY(slot, volume.majorRadius, volume.tubeRadius);
      rotation.setFromAxisAngle(axis, volume.yaw);
    }
    matrix.compose(translation, rotation, scale);
    mesh.setMatrixAt(slot, matrix);
  }

  function present() {
    for (const mesh of meshList) {
      mesh.visible = mesh.count !== 0;
      if (!mesh.visible) continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, mesh.count * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
    if (batches.torus.visible) {
      torusSizes.clearUpdateRanges();
      torusSizes.addUpdateRange(0, batches.torus.count * 2);
      torusSizes.needsUpdate = true;
    }
  }

  return { begin, add, present };
}

// Safe set dressing behind the protective rails, deliberately dull copper
// hardware, not tongues of flame. A bright orange/cored silhouette is the
// visual language for real contact hazards, never for the usable road.
export function buildBoundaryFurnaces(THREE, halfWidth, finishZ, checkpointZ) {
  const positions = [];
  for (let z = 12; z < finishZ - 25; z += 25) {
    if (Math.abs(z - checkpointZ) < 16) continue;
    for (const sign of [-1, 1]) positions.push([sign * (halfWidth + 2.55), z]);
  }
  const built = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.3, 1),
    new THREE.MeshBasicMaterial({ color: "#8c442c", toneMapped: false, side: THREE.DoubleSide }), positions.length);
  built.name = "Boundary furnace faces • behind safety rails";
  const matrix = new THREE.Matrix4();
  positions.forEach(([x, z], i) => {
    matrix.makeRotationY(Math.PI / 2).setPosition(x, 0.72, z);
    built.setMatrixAt(i, matrix);
  });
  return built;
}

// Cool-marked approaches, not gameplay state. A center stack of "down" arrows
// signals the low dodge; it never paints a supposedly permanent safe lane.
export function buildFireRouteCues(THREE, course, permanentDeck, halfWidth) {
  const positions = [];
  const add = (...corners) => {
    for (const [x, z] of corners) positions.push(x, 0.021, z);
  };
  for (const def of course) {
    if (def.type === "sneaker-cannon" &&
        permanentDeck.some(([start, end]) => def.z - 5.7 > start && def.z - 3.0 < end)) {
      for (const offset of [-5.4, -4.5, -3.6]) {
        const z = def.z + offset;
        const tip = [0, z], notch = [0, z + 0.19];
        for (const side of [-1, 1]) {
          const a = [side * 0.74, z + 0.48], b = [side * 0.74, z + 0.29];
          add(a, b, tip, a, tip, notch);
        }
      }
    }
    if (def.type === "shot-clock-platform") {
      for (const side of [-1, 1]) {
        const x = side * (halfWidth - 0.45);
        const a = def.z + 0.10, b = def.z + def.length - 0.10;
        add([x - 0.08, a], [x - 0.08, b], [x + 0.08, b],
          [x - 0.08, a], [x + 0.08, b], [x + 0.08, a]);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: "#5ed4ea", side: THREE.DoubleSide }));
  mesh.name = "Cool dive and side-bridge cues";
  return mesh;
}
