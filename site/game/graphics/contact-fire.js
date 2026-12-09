// Paint heat onto existing obstacle surfaces only. No added mesh, texture,
// light, material pass, physics input, or change to depth/alpha behavior.
const COORDINATES = Object.freeze({
  ball: `vec2(atan(vContactPosition.z, vContactPosition.x) * 0.95493,
            (vContactPosition.y + 0.31) / 1.26)`,
  net: `vec2(atan(vContactPosition.z, vContactPosition.x) * 1.11408,
            (vContactPosition.y + 1.59) / 2.5)`,
  board: `vec2(vContactPosition.x * 4.0 + 1.9,
              (vContactPosition.y + 1.66) / 2.72)`,
  rack: `vec2(vContactPosition.x * 4.3, (vContactPosition.y + 0.021) / 0.046)`,
  shoe: `vec2(vContactPosition.z * 1.7,
             (vContactPosition.y + 0.34) / 0.69)`,
});

export function makeContactFireMaterial(base, time, form) {
  if (!Object.hasOwn(COORDINATES, form)) throw new Error("Unknown contact fire surface");
  const material = base.clone();
  material.name = "Surface fire: " + form;
  material.customProgramCacheKey = () => "lolnba-contact-fire-" + form;
  material.onBeforeCompile = (shader) => {
    shader.uniforms.contactFireTime = time;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", `#include <common>
      varying vec3 vContactPosition;
      varying float vContactSeed;
    `);
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `#include <begin_vertex>
      vContactPosition = position;
      vContactSeed = modelMatrix[3].z * 0.074;
      #ifdef USE_INSTANCING
        vContactSeed += instanceMatrix[3].z * 0.074;
      #endif
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      uniform float contactFireTime;
      varying vec3 vContactPosition;
      varying float vContactSeed;
    `);
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
      vec2 heatUv = ${COORDINATES[form]};
      float level = clamp(heatUv.y, 0.0, 1.0);
      float t = contactFireTime;
      // Wavy cell boundaries let the fire climb and curl, with a dark gap
      // between tongues and an orange-to-cream temperature gradient.
      float u = heatUv.x + 0.14 * sin(vContactSeed + 4.0 * level - t * 3.7) * level;
      float seed = floor(u) * 2.39996 + vContactSeed;
      float center = 0.5 + 0.36 * level * sin(level * 7.9 + seed - t * 3.6);
      float reach = 0.68 + 0.15 * sin(t * 4.2 + seed) + 0.11 * sin(t * 5.5 + seed * 1.8);
      float side = fract(u) - center;
      float width = (0.43 - 0.27 * level) * sqrt(max(0.0, 1.0 - level / reach));
      float branchStart = 0.22 + 0.05 * sin(seed + t * 4.4);
      float branchWidth = 0.19 * sin(clamp((level - branchStart) * 3.0, 0.0, 1.0) * 3.14159);
      float handed = sin(seed) > 0.0 ? 1.0 : -1.0;
      float edge = max(width - abs(side), branchWidth - abs(side - handed * 0.27));
      float anchored = smoothstep(-0.06, 0.065, heatUv.y) * (1.0 - smoothstep(0.78, 0.98, level));
      float char = smoothstep(-0.11, 0.04, edge) * anchored;
      float flame = smoothstep(-0.025, 0.077, edge) * anchored;
      float coal = smoothstep(0.14, 0.28, edge) * anchored;
      float hot = (1.0 - smoothstep(0.12, 0.66, level)) * coal;
      vec3 ember = vec3(0.54, 0.024, 0.006);
      vec3 amber = vec3(1.0, 0.24, 0.015);
      vec3 core = vec3(1.0, 0.62, 0.12);
      vec3 heat = mix(mix(ember, amber, flame), core, hot * 0.77);
      // Warm the original albedo slightly but keep untreated areas and seams
      // intact. The existing material's alpha and silhouette never change.
      diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.47 * char), heat, flame * 0.90);
      totalEmissiveRadiance += heat * (flame * 0.60 + coal * 0.22);
    `);
  };
  return material;
}
