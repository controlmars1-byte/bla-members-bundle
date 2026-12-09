import test from "node:test";
import assert from "node:assert/strict";
import { makeContactFireMaterial } from "../graphics/contact-fire.js";

function source() {
  const material = {
    opacity: 0.85, transparent: true, depthTest: true,
    map: null, clone() { return { ...this }; },
  };
  return material;
}

function compile(material) {
  const program = {
    uniforms: {},
    vertexShader: "#include <common>\n#include <begin_vertex>\n#include <project_vertex>",
    fragmentShader: "#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>\n#include <opaque_fragment>",
  };
  material.onBeforeCompile(program);
  return program;
}

test("contact fire paints color/emission without changing geometry, alpha, material inputs, or depth", () => {
  const original = source(), time = { value: 0.61 };
  const material = makeContactFireMaterial(original, time, "ball");
  assert.notEqual(material, original);
  assert.equal(original.onBeforeCompile, undefined);
  for (const key of ["opacity", "transparent", "depthTest", "map"]) assert.equal(material[key], original[key]);
  const program = compile(material);
  assert.equal(program.uniforms.contactFireTime, time);
  assert.match(program.vertexShader, /vContactPosition = position;/);
  assert.doesNotMatch(program.vertexShader, /transformed\s*[+.=*]/);
  assert.match(program.fragmentShader, /diffuseColor\.rgb = mix/);
  assert.match(program.fragmentShader, /totalEmissiveRadiance \+= heat/);
  assert.doesNotMatch(program.fragmentShader, /diffuseColor\.a\s*[*+=]|discard/);
});

test("the render cache separates each active hazard form and has no all-purpose floor mode", () => {
  const original = source(), time = { value: 0 };
  const materials = ["ball", "net", "board", "shoe", "rack"].map((form) => makeContactFireMaterial(original, time, form));
  assert.equal(new Set(materials.map((m) => m.customProgramCacheKey())).size, 5);
  assert.equal(new Set(materials.map((m) => compile(m).fragmentShader)).size, 5);
  for (const cue of ["pad", "bridge", "ramp", "finish", "lava", "sideline"]) {
    assert.throws(() => makeContactFireMaterial(original, time, cue), /Unknown contact fire surface/);
  }
});
