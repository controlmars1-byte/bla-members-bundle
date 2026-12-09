import test from "node:test";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { CHARACTERS } from "../shared/characters.js";
import { HEAD_SLOTS } from "../graphics/head-slots.js";
import { createHeadAssets, headUrl, validateHeadGlb } from "../graphics/head-assets.js";

const baseUrl = new URL("http://game.invalid/game/graphics/head-models/");
const options = { baseUrl, origin: baseUrl.origin };
const unused = () => assert.fail("expected no loader or model request");
const placeholderRig = () => {
  const placeholder = { visible: true };
  return { placeholder, getObjectByName: () => placeholder };
};

// Four vertices and four triangles: an asymmetric, offset 3D test head (not a production asset).
function tinyGlb(patch = {}) {
  const binary = new Uint8Array(60);
  new Float32Array(binary.buffer).set([1, 2, 3, 3, 2, 3, 2, 6, 4, 2, 3, 6]);
  new Uint8Array(binary.buffer, 48).set([0, 1, 2, 0, 3, 1, 1, 3, 2, 2, 3, 0]);
  const json = JSON.stringify({
    asset: { version: "2.0" },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 4, type: "VEC3", min: [1, 2, 3], max: [3, 6, 6] },
      { bufferView: 1, componentType: 5121, count: 12, type: "SCALAR" },
    ],
    bufferViews: [{ buffer: 0, byteLength: 48 }, { buffer: 0, byteOffset: 48, byteLength: 12 }],
    buffers: [{ byteLength: binary.byteLength }],
    ...patch,
  });
  const text = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4));
  const buffer = new ArrayBuffer(28 + text.length + binary.length);
  const view = new DataView(buffer);
  [0x46546c67, 2, buffer.byteLength, text.length, 0x4e4f534a].forEach((v, i) => view.setUint32(i * 4, v, true));
  new Uint8Array(buffer, 20).set(text);
  view.setUint32(20 + text.length, binary.length, true);
  view.setUint32(24 + text.length, 0x004e4942, true);
  new Uint8Array(buffer, 28 + text.length).set(binary);
  return buffer;
}

test("eight stable slots; all defaults keep the procedural head without network or loader", async () => {
  assert.deepEqual(Object.keys(HEAD_SLOTS), CHARACTERS.map(({ id }) => id));
  const attach = createHeadAssets({ ...options, fetchAsset: unused, loadLoader: unused });
  for (const { id } of CHARACTERS) {
    assert.equal(HEAD_SLOTS[id], null);
    const rig = placeholderRig();
    assert.equal(await attach(id, rig, () => true), false);
    assert.equal(rig.placeholder.visible, true);
  }
});

test("slot references cannot leave their folder or origin", () => {
  assert.equal(headUrl("bloop", { bloop: "bloop-v2.glb" }, baseUrl, baseUrl.origin).href,
    "http://game.invalid/game/graphics/head-models/bloop-v2.glb");
  for (const name of ["../out.glb", "a/b.glb", "//host/a.glb", "https://host/a.glb", "bad%2f.glb", "a.glb?x", "a.png", "a.glb#x", "a.glb\n"]) {
    assert.equal(headUrl("bloop", { bloop: name }, baseUrl, baseUrl.origin), null, name);
  }
  assert.equal(headUrl("bloop", { bloop: "bloop.glb" }, baseUrl, "http://other.invalid"), null);
  assert.equal(headUrl("bloop", Object.create({ bloop: "bloop.glb" }), baseUrl, baseUrl.origin), null);
});

test("GLB validation rejects external data, non-GLB, dynamic or compressed scenes", () => {
  assert.doesNotThrow(() => validateHeadGlb(tinyGlb()));
  assert.throws(() => validateHeadGlb(new ArrayBuffer(128)));
  assert.throws(() => validateHeadGlb(new ArrayBuffer(2097153)));
  for (const patch of [
    { buffers: [{ uri: "https://external.invalid/asset.bin" }] },
    { images: [{ uri: "outside.png" }] },
    { images: [{ bufferView: 1, mimeType: "image/svg+xml" }] },
    { skins: [{}] }, { animations: [{}] }, { cameras: [{}] },
    { extensionsUsed: ["KHR_draco_mesh_compression"] },
    { meshes: [{ primitives: [{ mode: 0 }] }] },
    { meshes: [{ primitives: [{ targets: [{ POSITION: 0 }] }] }] },
  ]) assert.throws(() => validateHeadGlb(tinyGlb(patch)), /self-contained/);
});

test("failed fetch or invalid bytes retain the placeholder without importing a loader", async () => {
  let requests = 0, imports = 0;
  const attach = createHeadAssets({
    ...options, slots: { bloop: "missing.glb", pogo: "invalid.glb", zippa: "oversized.glb" },
    fetchAsset: (url, init) => {
      requests++;
      assert.equal(init.mode, "same-origin");
      assert.equal(init.redirect, "error");
      if (url.pathname.includes("missing")) return new Response(null, { status: 404 });
      if (url.pathname.includes("oversized")) return new Response(new Uint8Array(2097153));
      return new Response(new Uint8Array(24));
    },
    loadLoader: () => { imports++; return Promise.reject(new Error("unexpected import")); },
  });
  for (const id of ["bloop", "pogo", "zippa", "bloop"]) {
    const rig = placeholderRig();
    assert.equal(await attach(id, rig, () => true), false);
    assert.equal(rig.placeholder.visible, true);
  }
  assert.equal(requests, 3);
  assert.equal(imports, 0);
});

test("an unavailable addon or an actual loader rejection never hides the procedural head", async () => {
  for (const loadLoader of [
    () => Promise.reject(new Error("offline")),
    async () => ({ GLTFLoader: class { async parseAsync() { throw new Error("bad model"); } } }),
  ]) {
    const attach = createHeadAssets({
      ...options, slots: { bloop: "bloop.glb" },
      fetchAsset: () => new Response(tinyGlb()), loadLoader,
    });
    const rig = placeholderRig();
    assert.equal(await attach("bloop", rig, () => true), false);
    assert.equal(rig.placeholder.visible, true);
  }
});

const threeDir = process.env.LOLNBA_THREE_DIR;
test("real Three.js and GLTFLoader: fit, preserve body, ignore stale loads and reuse resources", {
  skip: threeDir ? false : "set LOLNBA_THREE_DIR to the Three.js 0.170.0 package",
}, async () => {
  const url = (file) => pathToFileURL(resolve(threeDir, file)).href;
  const THREE = await import(url("build/three.module.js"));
  assert.equal(THREE.REVISION, "170");
  let calls = 0, imports = 0, releaseBloop;
  const bloopBytes = new Promise((resolveBytes) => { releaseBloop = resolveBytes; });
  const attach = createHeadAssets({
    ...options, THREE, slots: { bloop: "bloop.glb", pogo: "pogo.glb" },
    fetchAsset: async ({ pathname }) => {
      calls++;
      return new Response(pathname.includes("bloop") ? await bloopBytes : tinyGlb());
    },
    loadLoader: () => { imports++; return import(url("examples/jsm/loaders/GLTFLoader.js")); },
  });
  const mkRig = (h) => {
    const rig = new THREE.Group(), procedural = new THREE.Group(), body = new THREE.Group();
    rig.userData.headY = h;
    procedural.name = "procedural-head";
    body.name = "ride";
    rig.add(procedural, body);
    return { rig, procedural, body };
  };
  const bloop = mkRig(2), pogo = mkRig(2.35);
  let current = bloop.rig;
  const isCurrent = (rig) => current === rig;
  const staleLoad = attach("bloop", bloop.rig, isCurrent);
  current = pogo.rig;
  assert.equal(await attach("pogo", pogo.rig, isCurrent), true);
  releaseBloop(tinyGlb());
  assert.equal(await staleLoad, false);
  assert.equal(bloop.procedural.visible, true);
  assert.equal(bloop.rig.getObjectByName("custom-head"), undefined);
  assert.equal(pogo.procedural.visible, false);
  assert.equal(pogo.body.visible, true);
  assert.equal(pogo.body.parent, pogo.rig);
  assert.equal(pogo.rig.userData.headY, 2.35);
  const model = pogo.rig.getObjectByName("custom-head");
  const bb = new THREE.Box3().setFromObject(model);
  const center = bb.getCenter(new THREE.Vector3());
  const size = bb.getSize(new THREE.Vector3());
  for (const delta of [Math.abs(bb.min.y - 1), Math.abs(center.x), Math.abs(center.z)]) assert.ok(delta < 1e-6);
  assert.ok(size.x <= 2.4 && size.y < 2.700001 && size.z <= 2.4);
  assert.ok(Math.abs(size.y / size.x - 2) < 1e-6);
  assert.equal(await attach("pogo", pogo.rig, isCurrent), true);
  assert.equal(pogo.rig.children.filter(({ name }) => name === "custom-head").length, 1);
  const other = mkRig(2);
  current = other.rig;
  assert.equal(await attach("pogo", other.rig, isCurrent), true);
  const mesh = (obj) => obj.getObjectByProperty("isMesh", true);
  const newModel = other.rig.getObjectByName("custom-head");
  assert.notEqual(mesh(model), mesh(newModel));
  assert.equal(mesh(model).geometry, mesh(newModel).geometry);
  assert.equal(mesh(model).material, mesh(newModel).material);
  assert.equal(calls, 2);
  assert.equal(imports, 1);
});
