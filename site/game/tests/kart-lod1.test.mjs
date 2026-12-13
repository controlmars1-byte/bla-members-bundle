import test from "node:test";
import assert from "node:assert/strict";
import { register } from "node:module";
import { pathToFileURL } from "node:url";
import { CHARACTERS } from "../shared/characters.js";

const threeFile = process.env.LOLNBA_THREE_MODULE;
test("real Three r170: LOD1 geometry, instance budget and isolated wheel animation", {
  skip: !threeFile && "set LOLNBA_THREE_MODULE to the existing pinned Three artifact",
}, async () => {
  const source = `export function resolve(s,c,next){if(s==="three")return {url:${JSON.stringify(pathToFileURL(threeFile).href)},shortCircuit:true};return next(s,c)}`;
  register("data:text/javascript," + encodeURIComponent(source));
  const THREE = await import("three");
  assert.equal(THREE.REVISION, "170");
  const { buildCourtKart, buildCourtKartLOD1, courtKartWheelAngle } = await import("../graphics/court-kart.js");
  const tris = (mesh) => (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3 * (mesh.isInstancedMesh ? mesh.count : 1);
  for (const ch of CHARACTERS) {
    const a = buildCourtKartLOD1(ch);
    const b = buildCourtKartLOD1(ch);
    const near = buildCourtKart(ch);
    const [chassis, wheels] = a.rig.children;
    const [otherChassis, otherWheels] = b.rig.children;
    assert.equal(a.rig.children.length, 2);
    assert.equal(wheels.count, 4);
    assert.equal(chassis.geometry, otherChassis.geometry);
    assert.equal(wheels.geometry, otherWheels.geometry);
    assert.equal(chassis.material, wheels.material);
    assert.notEqual(wheels.instanceMatrix, otherWheels.instanceMatrix);
    assert.ok(tris(chassis) + tris(wheels) < tris(near) * 0.8, "LOD1 saves at least 20% triangles");
    assert.ok(tris(chassis) + tris(wheels) < 1350, "LOD1 total cap including all tire instances");
    assert.equal(near.children.length, 0);
    const x = new THREE.Matrix4();
    const y = new THREE.Matrix4();
    for (let i = 0; i < 4; i++) {
      wheels.getMatrixAt(i, x);
      otherWheels.getMatrixAt(i, y);
      assert.ok(x.equals(y));
    }
    assert.equal(a.advance(0.23), 1);
    assert.equal(a.advance(0), 1);
    assert.equal(a.advance(Infinity), 1);
    for (let i = 0; i < 4; i++) {
      wheels.getMatrixAt(i, x);
      otherWheels.getMatrixAt(i, y);
      assert.notDeepEqual(x.elements.slice(0, 12), y.elements.slice(0, 12));
      assert.deepEqual(x.elements.slice(12), y.elements.slice(12), "axle pivot stays fixed");
    }
    assert.equal(a.advance(-0.23), 0);
    a.advance(0.9);
    a.reset();
    wheels.getMatrixAt(0, x);
    otherWheels.getMatrixAt(0, y);
    assert.ok(x.equals(y));
  }
  assert.ok(courtKartWheelAngle(0, -0.23) > Math.PI);
  const wrapped = courtKartWheelAngle(0, 100 * 2 * Math.PI * 0.23 + 0.23);
  assert.ok(Math.abs(wrapped - 1) < 1e-10);
});
