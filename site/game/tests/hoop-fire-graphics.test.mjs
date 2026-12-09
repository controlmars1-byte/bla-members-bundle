import test from "node:test";
import assert from "node:assert/strict";
import { hoopFlameGeometry, hoopFlameTime, makeHoopFlameMaterial } from "../graphics/hoop-fire.js";

class Geometry {
  attributes = {};
  setAttribute(key, value) { this.attributes[key] = value; }
  setIndex(indices) { this.indices = indices; }
  computeBoundingSphere() {}
}
class Attribute {
  constructor(array, size) { this.array = array; this.size = size; }
}

test("flame art is a small indexed batch of facing and crosswise cards anchored at the rim", () => {
  const g = hoopFlameGeometry({ BufferGeometry: Geometry, Float32BufferAttribute: Attribute });
  const { position, flameCoord, flamePhase } = g.attributes;
  const vertices = position.array.length / 3;
  const triangles = g.indices.length / 3;
  assert.equal(vertices % 8, 0, "two cards per flame cluster");
  assert.equal(vertices, flameCoord.array.length / 2);
  assert.equal(vertices, flamePhase.array.length);
  assert.ok(triangles >= 40 && triangles <= 76);
  assert.ok(g.indices.every((n) => n >= 0 && n < vertices));
  assert.ok(position.array.every(Number.isFinite));
  for (let i = 0; i < vertices; i += 8) {
    assert.deepEqual(flameCoord.array.slice(i * 2, i * 2 + 8), [-1, 0, 1, 0, 1, 1, -1, 1]);
    const [x0, y0, z0, x1, y1, z1] = position.array.slice(i * 3, i * 3 + 6);
    assert.ok(Math.abs(Math.hypot((x0 + x1) / 2, (y0 + y1) / 2) - 1.075) < 1e-8);
    assert.equal(z0, z1);
    assert.notEqual(position.array[(i + 4) * 3 + 2], position.array[(i + 5) * 3 + 2]);
  }
  for (let i = 0; i < vertices; i++) assert.ok(Math.hypot(...position.array.slice(i * 3, i * 3 + 3)) < 2);
});

test("animation is time-based at normal settings and fully frozen at a readable reduced-motion frame", () => {
  assert.notEqual(hoopFlameTime(0.3, false), hoopFlameTime(12, false));
  assert.equal(hoopFlameTime(0.3, true), hoopFlameTime(12, true));
  assert.ok(hoopFlameTime(0.3, true) > 0, "do not freeze every fire on a zero frame");
  assert.equal(hoopFlameTime(-5, false), 0);
  assert.equal(hoopFlameTime(Infinity, false), hoopFlameTime(0.3, true));
});

test("fire shader injects instance phase and a depth-tested alpha cut without extra passes", () => {
  const time = { value: 0 };
  const material = makeHoopFlameMaterial({
    DoubleSide: Symbol("two sides"),
    MeshBasicMaterial: class { constructor(options) { Object.assign(this, options); } },
  }, time);
  const program = { uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>",
    fragmentShader: "#include <common>\n#include <color_fragment>\n#include <alphatest_fragment>" };
  material.onBeforeCompile(program);
  assert.equal(program.uniforms.hoopFireTime, time);
  assert.match(program.vertexShader, /instanceMatrix/);
  assert.match(program.fragmentShader, /blueRoot/);
  assert.match(program.fragmentShader, /diffuseColor\.a \*= energy;.*#include <alphatest_fragment>/s);
  assert.ok(material.alphaTest > 0);
  assert.ok(!material.transparent);
  assert.ok(!material.wireframe);
});
