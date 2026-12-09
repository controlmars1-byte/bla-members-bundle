import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { ART_BUDGETS, preflightArtwork } from "../graphics/asset-preflight.js";

const head = { type: "head", slot: "bloop", file: "bloop-v1.glb", rights: "original", reviewRef: "art-101" };
const kart = { type: "kart", file: "box-kart-v1.glb", rights: "owner-approved", reviewRef: "art-102" };
const graffiti = { type: "graffiti", file: "stencil-v1.png", rights: "original", reviewRef: "art-103" };

function model({ instances = 1, count = 3, indexed = false, edit = () => {} } = {}) {
  const posCount = indexed ? 3 : count;
  const length = posCount * 12 + (indexed ? count * 2 : 0);
  const binLength = Math.ceil(length / 4) * 4;
  const primitive = { attributes: { POSITION: 0 }, ...(indexed ? { indices: 1 } : {}) };
  const json = {
    asset: { version: "2.0" }, buffers: [{ byteLength: length }],
    scenes: [{ nodes: Array.from({ length: instances }, (_, i) => i) }],
    nodes: Array.from({ length: instances }, () => ({ mesh: 0 })),
    meshes: [{ primitives: [primitive] }],
    bufferViews: [{ buffer: 0, byteLength: posCount * 12 }],
    accessors: [{ bufferView: 0, count: posCount, componentType: 5126, type: "VEC3" }],
  };
  if (indexed) {
    json.bufferViews.push({ buffer: 0, byteOffset: posCount * 12, byteLength: count * 2 });
    json.accessors.push({ bufferView: 1, count, componentType: 5123, type: "SCALAR" });
  }
  edit(json);
  const encoded = Buffer.from(JSON.stringify(json));
  const jsonLength = Math.ceil(encoded.length / 4) * 4;
  const bytes = new ArrayBuffer(28 + jsonLength + binLength);
  const v = new DataView(bytes);
  for (const [offset, value] of [[0, 0x46546c67], [4, 2], [8, bytes.byteLength],
    [12, jsonLength], [16, 0x4e4f534a], [20 + jsonLength, binLength], [24 + jsonLength, 0x004e4942]]) {
    v.setUint32(offset, value, true);
  }
  const body = new Uint8Array(bytes, 20, jsonLength);
  body.fill(32);
  body.set(encoded);
  return bytes;
}

function png({ width = 2, height = 2, colorType = 6, animated = false } = {}) {
  const chunk = (kind, data) => {
    let crc = 0xffffffff;
    const content = Buffer.concat([Buffer.from(kind), data]);
    for (const x of content) {
      crc ^= x;
      for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
    const bytes = Buffer.alloc(12 + data.length);
    bytes.writeUInt32BE(data.length, 0);
    content.copy(bytes, 4);
    bytes.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 8 + data.length);
    return bytes;
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = colorType;
  const bytes = Buffer.concat([
    Buffer.from("89504e470d0a1a0a", "hex"), chunk("IHDR", ihdr),
    ...(animated ? [chunk("acTL", Buffer.alloc(8))] : []),
    chunk("IDAT", deflateSync(Buffer.alloc(height * (1 + 4 * width)))), chunk("IEND", Buffer.alloc(0)),
  ]);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
}

test("reviewed original heads and approved karts report mesh and file stats", () => {
  const bytes = model({ instances: 2, indexed: true, count: 6 });
  assert.deepEqual(preflightArtwork(head, bytes), {
    type: "head", slot: "bloop", file: "bloop-v1.glb", bytes: bytes.byteLength, primitives: 2, triangles: 4,
  });
  assert.equal(preflightArtwork(kart, bytes).triangles, 4);
});

test("no path, URL, malformed names, unknown slots or missing approval marker", () => {
  for (const file of ["../bloop.glb", "https://host/bloop.glb", "bloop\n.glb", "Bloop.glb", "bloop.glb\n", "bloop.svg"]) {
    assert.throws(() => preflightArtwork({ ...head, file }, model()), /basename/);
  }
  assert.throws(() => preflightArtwork({ ...head, slot: "constructor" }, model()), /slot/);
  assert.throws(() => preflightArtwork({ ...kart, slot: "bloop" }, model()), /slot/);
  for (const patch of [{ rights: "pending" }, { reviewRef: "art-101\n" }, { reviewRef: "token@somewhere" },
    { reviewRef: undefined }]) {
    assert.throws(() => preflightArtwork({ ...head, ...patch }, model()), /rights decision/);
  }
});

test("mesh rejects external, animated, malformed and recursive models", () => {
  for (const edit of [
    (g) => { g.buffers[0].uri = "outside.bin"; },
    (g) => { g.extensionsUsed = ["EXT_mesh_gpu_instancing"]; },
    (g) => { g.animations = [{}]; },
    (g) => { g.meshes[0].primitives[0].mode = 1; },
  ]) {
    assert.throws(() => preflightArtwork(head, model({ edit })), /self-contained/);
  }
  assert.throws(() => preflightArtwork(head, model({ edit: (g) => { g.nodes[0].children = [0]; } })), /node graph/);
  assert.throws(() => preflightArtwork(head, model({ edit: (g) => { g.accessors[0].count = 100; } })), /accessor bounds/);
  assert.throws(() => preflightArtwork(head, model({ count: 4 })), /triangle count/);
  assert.throws(() => preflightArtwork(head, model().slice(0, -1)), /binary/);
});

test("mesh limits count repeated instances and every indexed triangle", () => {
  assert.equal(preflightArtwork(head, model({ instances: 6 })).primitives, 6);
  assert.throws(() => preflightArtwork(kart, model({ instances: 5 })), /mesh budget/);
  assert.throws(() => preflightArtwork(head, model({ instances: 7 })), /mesh budget/);
  const justOverKart = model({ count: 3501 * 3, indexed: true });
  assert.equal(preflightArtwork(head, justOverKart).triangles, 3501);
  assert.throws(() => preflightArtwork(kart, justOverKart), /mesh budget/);
  assert.throws(() => preflightArtwork(head, model({ count: 6001 * 3, indexed: true })), /mesh budget/);
});

test("graffiti is bounded static RGBA PNG, with a complete image and no trailing bytes", () => {
  const bytes = png();
  assert.deepEqual(preflightArtwork(graffiti, bytes), {
    type: "graffiti", file: "stencil-v1.png", bytes: bytes.byteLength, width: 2, height: 2,
  });
  assert.throws(() => preflightArtwork(graffiti, png({ width: 1025 })), /dimension budget/);
  assert.throws(() => preflightArtwork(graffiti, png({ colorType: 2 })), /RGBA/);
  assert.throws(() => preflightArtwork(graffiti, png({ animated: true })), /Animated/);
  assert.throws(() => preflightArtwork(graffiti, bytes.slice(0, -1)), /Incomplete/);
  assert.throws(() => preflightArtwork(graffiti, model()), /PNG/);
  const trailing = new Uint8Array(bytes.byteLength + 1);
  trailing.set(new Uint8Array(bytes));
  assert.throws(() => preflightArtwork(graffiti, trailing.buffer), /Incomplete/);
});

test("encoded byte limits apply before parsing", () => {
  for (const entry of [head, kart, graffiti]) {
    assert.throws(() => preflightArtwork(entry, new ArrayBuffer(ART_BUDGETS[entry.type].maxBytes + 1)), /byte budget/);
    assert.throws(() => preflightArtwork(entry, Uint8Array.of(0)), /ArrayBuffer/);
  }
});
