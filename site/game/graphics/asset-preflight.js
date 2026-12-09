// Offline intake for reviewed artwork. This is not a public upload feature.
import { validateHeadGlb } from "./head-assets.js";
import { HEAD_SLOTS } from "./head-slots.js";

export const ART_BUDGETS = Object.freeze({
  head: Object.freeze({ maxBytes: 2 * 1024 * 1024, maxPrimitives: 6, maxTriangles: 6000 }),
  kart: Object.freeze({ maxBytes: 2 * 1024 * 1024, maxPrimitives: 4, maxTriangles: 3500 }),
  graffiti: Object.freeze({ maxBytes: 384 * 1024, maxEdge: 1024 }),
});

const basename = /^[a-z0-9][a-z0-9_-]{0,63}$(?![\s\S])/;
const has = (object, key) => Object.hasOwn(object, key);
const fail = (message) => { throw new Error(message); };
const at = (array, index) => {
  if (!Array.isArray(array) || !Number.isSafeInteger(index) || index < 0 || index >= array.length) {
    fail("Invalid GLB reference");
  }
  return array[index];
};

function verifyEntry(entry) {
  const { type, file, slot, rights, reviewRef } = entry ?? {};
  if (typeof type !== "string" || !has(ART_BUDGETS, type)) fail("Unknown artwork type");
  const ext = type === "graffiti" ? ".png" : ".glb";
  if (typeof file !== "string" || !file.endsWith(ext) || !basename.test(file.slice(0, -ext.length))) {
    fail("Use a lowercase versioned asset basename, not a path or URL");
  }
  if (type === "head" && (typeof slot !== "string" || !has(HEAD_SLOTS, slot))) fail("Unknown head slot");
  if (type !== "head" && slot !== undefined) fail("Only a head has a head slot");
  if (!["original", "owner-approved"].includes(rights) || typeof reviewRef !== "string" ||
      !/^[a-z0-9][a-z0-9_-]{2,63}$(?![\s\S])/.test(reviewRef)) {
    fail("Require a human rights decision and an opaque review reference");
  }
  return { type, file, slot };
}

function preflightMesh(bytes, budget) {
  // Reuse the shipping head loader's format/static checks. An independent
  // triangle count below covers the active scene, including shared mesh uses.
  validateHeadGlb(bytes);
  const v = new DataView(bytes);
  const jsonLength = v.getUint32(12, true);
  const jsonEnd = 20 + jsonLength;
  if (jsonLength % 4 !== 0 || jsonEnd + 8 > bytes.byteLength ||
      v.getUint32(jsonEnd + 4, true) !== 0x004e4942) fail("Expected one embedded GLB BIN chunk");
  const binLength = v.getUint32(jsonEnd, true);
  if (binLength % 4 !== 0 || jsonEnd + 8 + binLength !== bytes.byteLength) fail("Invalid GLB BIN length");

  const gltf = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes, 20, jsonLength)));
  if (!Array.isArray(gltf.buffers) || gltf.buffers.length !== 1 ||
      !Number.isSafeInteger(gltf.buffers[0].byteLength) ||
      gltf.buffers[0].byteLength < 1 || binLength - gltf.buffers[0].byteLength < 0 ||
      binLength - gltf.buffers[0].byteLength > 3) fail("Invalid embedded GLB buffer");
  const bufferLength = gltf.buffers[0].byteLength;
  const checkView = (index) => {
    const view = at(gltf.bufferViews, index);
    const offset = view.byteOffset ?? 0;
    if (view.buffer !== 0 || !Number.isSafeInteger(offset) || offset < 0 ||
        !Number.isSafeInteger(view.byteLength) || view.byteLength < 1 ||
        offset > bufferLength - view.byteLength) fail("Invalid GLB buffer view");
    return view;
  };
  const checkAccessor = (accessor, elementSize) => {
    const view = checkView(accessor.bufferView);
    const offset = accessor.byteOffset ?? 0;
    const stride = view.byteStride ?? elementSize;
    if (accessor.sparse !== undefined || !Number.isSafeInteger(offset) || offset < 0 ||
        !Number.isSafeInteger(stride) || stride < elementSize || stride > 252 ||
        !Number.isSafeInteger(accessor.count) || accessor.count < 3 ||
        accessor.count - 1 > (view.byteLength - offset - elementSize) / stride) {
      fail("Invalid GLB accessor bounds");
    }
  };
  for (const image of gltf.images ?? []) checkView(image.bufferView);

  const scene = at(gltf.scenes, gltf.scene ?? 0);
  if (!Array.isArray(scene.nodes) || !scene.nodes.length) fail("Missing GLB scene roots");
  const pending = [...scene.nodes];
  const visited = new Set();
  let primitives = 0, triangles = 0;
  while (pending.length) {
    const index = pending.pop();
    const node = at(gltf.nodes, index);
    if (visited.has(index)) fail("Invalid GLB node graph");
    visited.add(index);
    if (node.children !== undefined) {
      if (!Array.isArray(node.children)) fail("Invalid GLB node children");
      for (const child of node.children) pending.push(child);
    }
    if (node.mesh === undefined) continue;
    for (const primitive of at(gltf.meshes, node.mesh).primitives) {
      const position = at(gltf.accessors, primitive.attributes?.POSITION);
      if (position.type !== "VEC3" || position.componentType !== 5126 ||
          !Number.isSafeInteger(position.count) || position.count < 3) fail("Invalid GLB positions");
      checkAccessor(position, 12);
      const indices = primitive.indices === undefined ? null : at(gltf.accessors, primitive.indices);
      if (indices) {
        if (indices.type !== "SCALAR" || ![5121, 5123, 5125].includes(indices.componentType)) {
          fail("Invalid GLB indexes");
        }
        checkAccessor(indices, { 5121: 1, 5123: 2, 5125: 4 }[indices.componentType]);
      }
      const count = indices ? indices.count : position.count;
      if (!Number.isSafeInteger(count) || count < 3 || count % 3 !== 0) fail("Invalid GLB triangle count");
      primitives++;
      triangles += count / 3;
      if (primitives > budget.maxPrimitives || triangles > budget.maxTriangles) fail("Artwork exceeds mesh budget");
    }
  }
  if (!primitives) fail("Missing GLB triangle mesh");
  return { primitives, triangles };
}

function preflightPng(bytes, budget) {
  const v = new DataView(bytes);
  if (bytes.byteLength < 45 || v.getUint32(0) !== 0x89504e47 || v.getUint32(4) !== 0x0d0a1a0a ||
      v.getUint32(8) !== 13 || v.getUint32(12) !== 0x49484452) fail("Expected PNG with IHDR");
  const width = v.getUint32(16);
  const height = v.getUint32(20);
  if (!width || !height || width > budget.maxEdge || height > budget.maxEdge) fail("Artwork exceeds PNG dimension budget");
  if (v.getUint8(24) !== 8 || v.getUint8(25) !== 6 || v.getUint8(26) !== 0 ||
      v.getUint8(27) !== 0 || v.getUint8(28) > 1) fail("Expected 8-bit RGBA PNG");
  let hasImage = false;
  for (let offset = 33; offset + 12 <= bytes.byteLength;) {
    const length = v.getUint32(offset);
    const end = offset + 12 + length;
    if (end > bytes.byteLength) break;
    const kind = v.getUint32(offset + 4);
    if ([0x6163544c, 0x6663544c, 0x66644154].includes(kind)) fail("Animated decals are unsupported");
    if (kind === 0x49444154 && length > 0) hasImage = true;
    if (kind === 0x49454e44 && length === 0 && end === bytes.byteLength && hasImage) return { width, height };
    offset = end;
  }
  return fail("Incomplete PNG image");
}

/**
 * Checks review metadata, format and first-pass performance limits. Does not
 * prove authorship/rights, validate every format detail, or load/publish work.
 * The caller must obtain a real approval and still test decode/fit on device.
 */
export function preflightArtwork(entry, bytes) {
  const { type, file, slot } = verifyEntry(entry);
  const budget = ART_BUDGETS[type];
  if (!(bytes instanceof ArrayBuffer) || !bytes.byteLength || bytes.byteLength > budget.maxBytes) {
    fail("Artwork exceeds byte budget or is not an ArrayBuffer");
  }
  const stats = type === "graffiti" ? preflightPng(bytes, budget) : preflightMesh(bytes, budget);
  return { type, file, ...(slot ? { slot } : {}), bytes: bytes.byteLength, ...stats };
}
