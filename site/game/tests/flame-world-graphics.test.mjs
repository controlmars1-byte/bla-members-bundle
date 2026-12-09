import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildBoundaryFurnaces, buildFireRouteCues, createFireCoreBatches, inFireVisualRange, makeFireCoreMaterial } from "../graphics/flame-world.js";

test("deadly core fire shade is opaque, and animation changes only the color", () => {
  const time = { value: 0.61 };
  const base = { MeshBasicMaterial: class { constructor(options) { Object.assign(this, options); } } };
  const material = makeFireCoreMaterial(base, time, "sphere");
  const program = {
    uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>",
    fragmentShader: "#include <common>\n#include <color_fragment>",
  };
  material.onBeforeCompile(program);
  assert.equal(program.uniforms.coreFireTime, time);
  assert.ok(!material.transparent && !material.alphaTest);
  assert.doesNotMatch(program.fragmentShader, /discard|diffuseColor\.a\s*[*+=]/);
  assert.doesNotMatch(program.vertexShader, /transformed\s*\.[xyz]+\s*=/);
  const torus = makeFireCoreMaterial(base, time, "torus");
  torus.onBeforeCompile(program);
  assert.match(program.vertexShader, /center \* coreRadii\.x/);
  assert.match(program.vertexShader, /transformed\.z = position\.z \* \(coreRadii\.y \/ 0\.25\)/);
});

function numberNear(a, b) { assert.ok(Math.abs(a - b) < 1e-6, `${a} vs ${b}`); }

const threeDir = process.env.LOLNBA_THREE_DIR;
test("real Three packs the exact sphere, oriented torus and box descriptors in three shared draws", {
  skip: !threeDir && "set LOLNBA_THREE_DIR to the existing pinned Three r170 package",
}, async () => {
  const THREE = await import(pathToFileURL(resolve(threeDir, "build/three.module.js")).href);
  assert.equal(THREE.REVISION, "170");
  const scene = new THREE.Scene();
  const art = createFireCoreBatches(THREE, scene, { value: 0.61 }, 6);
  assert.equal(scene.children.length, 3);
  art.begin();
  art.add({ shape: "sphere", x: -1, y: 1.2, z: 24, radius: 0.78 });
  art.add({ shape: "torus", x: 2, y: 2.4, z: 63, majorRadius: 2.3, tubeRadius: 0.427, yaw: 0.59 });
  art.add({ shape: "box", x: 1, y: 0.31, z: 89, halfWidth: 0.55, halfHeight: 0.31, halfDepth: 0.77 });
  art.present();
  assert.equal(scene.children.filter((o) => o.visible).length, 3);
  const matrix = new THREE.Matrix4();
  const vectors = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Vector3()];
  const [sphere, torus, box] = scene.children;
  sphere.getMatrixAt(0, matrix);
  matrix.decompose(...vectors);
  assert.deepEqual(vectors[0].toArray().map(n=>Math.round(n * 10) / 10), [-1, 1.2, 24]);
  vectors[2].toArray().forEach(n => numberNear(n, 0.78));
  torus.getMatrixAt(0, matrix);
  const side = new THREE.Vector3(1, 0, 0).transformDirection(matrix);
  numberNear(side.x, Math.cos(0.59)); numberNear(side.z, -Math.sin(0.59));
  const radii = torus.geometry.getAttribute("coreRadii");
  numberNear(radii.getX(0), 2.3); numberNear(radii.getY(0), 0.427);
  box.getMatrixAt(0, matrix);
  matrix.decompose(...vectors);
  [0.55, 0.31, 0.77].forEach((n, i) => numberNear(n, vectors[2].getComponent(i)));
  assert.deepEqual(box.instanceMatrix.updateRanges,[{start:0,count:16}]);
  art.begin(); art.present();
  assert.equal(scene.children.filter((o) => o.visible).length, 0, "inactive flames leave no stale instances");
});

test("furnace accents stay behind the rail and cyan marks are only advice on real ground or a bridge", {
  skip: !threeDir && "set LOLNBA_THREE_DIR to the existing pinned Three r170 package",
}, async () => {
  const THREE = await import(pathToFileURL(resolve(threeDir, "build/three.module.js")).href);
  const rail = 13.2, halfWidth = 12;
  const furnace = buildBoundaryFurnaces(THREE, halfWidth, 3840, 1920);
  assert.equal(furnace.geometry.index.count / 3, 2);
  const matrix = new THREE.Matrix4();
  for (let i = 0; i < furnace.count; i++) {
    furnace.getMatrixAt(i, matrix);
    const [x, , z] = new THREE.Vector3().setFromMatrixPosition(matrix).toArray();
    assert.ok(Math.abs(x) > rail);
    assert.ok(z < 3815 && Math.abs(z - 1920) >= 16);
  }
  const cues = buildFireRouteCues(THREE, [
    { type: "sneaker-cannon", z: 32 }, { type: "sneaker-cannon", z: 87 },
    { type: "shot-clock-platform", z: 110, length: 22 },
  ], [[0, 75], [90, 110]], halfWidth);
  const p = cues.geometry.getAttribute("position");
  assert.ok(p.count > 0);
  for (let i = 0; i < p.count; i++) {
    assert.ok(p.getZ(i) < 32 && Math.abs(p.getX(i)) <= 0.75 ||
      p.getZ(i) > 110 && p.getZ(i) < 132 && Math.abs(p.getX(i)) > 11.4);
  }
});

test("core culling covers the full chase view and respects shape extent before dropping anything", () => {
  const pose = (shape, z) => ({ shape, z, radius: 1.2, majorRadius: 2.3, tubeRadius: 0.43, halfDepth: 0.24 });
  for (const distance of [-14, 0, 100, 170]) {
    for (const shape of ["box", "sphere", "torus"]) assert.ok(inFireVisualRange(pose(shape, 1000 + distance), 1000));
  }
  assert.ok(inFireVisualRange(pose("sphere", 1183), 1000));
  assert.ok(!inFireVisualRange(pose("box", 1183), 1000));
  assert.ok(!inFireVisualRange(pose("torus", 1186), 1000));
  assert.ok(!inFireVisualRange(pose("torus", 965), 1000));
});
