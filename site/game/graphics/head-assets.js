import { HEAD_SLOTS } from "./head-slots.js";

const MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_FILENAME = /^[a-z0-9][a-z0-9_-]{0,63}\.glb$(?![\s\S])/;
const DEFAULT_BASE = new URL("./head-models/", import.meta.url);

export function headUrl(id, slots, baseUrl, origin) {
  if (!Object.hasOwn(slots, id) || typeof slots[id] !== "string" || !ALLOWED_FILENAME.test(slots[id])) return null;
  const url = new URL(slots[id], baseUrl);
  return /^https?:$/.test(url.protocol) && url.origin === origin ? url : null;
}

export function validateHeadGlb(bytes) {
  if (bytes.byteLength < 20 || bytes.byteLength > MAX_BYTES) throw new Error("Invalid model size");
  const view = new DataView(bytes);
  if (view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2 ||
      view.getUint32(8, true) !== bytes.byteLength) throw new Error("Expected glTF 2.0 binary");
  const length = view.getUint32(12, true);
  if (view.getUint32(16, true) !== 0x4e4f534a || !length || 20 + length > bytes.byteLength) {
    throw new Error("Invalid model JSON chunk");
  }
  const gltf = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, length)));
  if (gltf.asset?.version !== "2.0" || gltf.animations?.length || gltf.skins?.length ||
      gltf.cameras?.length || gltf.extensionsUsed?.length || gltf.extensionsRequired?.length ||
      gltf.buffers?.some((b) => "uri" in b) ||
      gltf.images?.some((i) => "uri" in i || !Number.isInteger(i.bufferView) ||
        !["image/png", "image/jpeg"].includes(i.mimeType)) ||
      gltf.meshes?.some((m) => m.primitives.some((p) => p.targets?.length || (p.mode !== undefined && p.mode !== 4)))) {
    throw new Error("Expected a self-contained, static, uncompressed triangle mesh");
  }
}

async function readModel(response) {
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > MAX_BYTES) {
    throw new Error("Head asset unavailable or too large");
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error("Head asset too large");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

function validateScene(model) {
  if (!model?.isObject3D) throw new Error("Missing model scene");
  let calls = 0, triangles = 0;
  model.traverse((node) => {
    if (node.isLight || node.isCamera || node.isSkinnedMesh || node.isInstancedMesh || node.isLine || node.isPoints) {
      throw new Error("Unsupported head object");
    }
    if (!node.isMesh) return;
    const vertices = node.geometry.index?.count ?? node.geometry.attributes.position?.count ?? 0;
    if (!vertices || vertices % 3 || Array.isArray(node.material)) throw new Error("Invalid head mesh");
    calls += 1;
    triangles += vertices / 3;
    node.castShadow = false;
    node.receiveShadow = false;
  });
  if (calls < 1 || calls > 6 || triangles > 6000) throw new Error("Head exceeds the mobile mesh budget");
}

function fitHead(THREE, model, neck, height) {
  const bounds = new THREE.Box3().setFromObject(model);
  const { min, max } = bounds;
  const size = bounds.getSize(new THREE.Vector3());
  if (!Number.isFinite(height) || height <= 0 ||
      [min.x, min.y, min.z, max.x, max.y, max.z].some((n) => !Number.isFinite(n)) ||
      Math.min(size.x, size.y, size.z) < 0.00001) throw new Error("Invalid head bounds");
  const center = bounds.getCenter(new THREE.Vector3());
  const scale = Math.min(2.4 / size.x, height / size.y, 2.4 / size.z);
  const mount = new THREE.Group();
  mount.name = "custom-head";
  mount.position.set(-center.x * scale, neck - min.y * scale, -center.z * scale);
  mount.scale.setScalar(scale);
  mount.add(model);
  return mount;
}

export function createHeadAssets({
  THREE,
  slots = HEAD_SLOTS,
  baseUrl = DEFAULT_BASE,
  origin = globalThis.location?.origin,
  fetchAsset = globalThis.fetch,
  loadLoader = () => import("three/addons/loaders/GLTFLoader.js"),
}) {
  const cache = new Map();
  let loader;
  function modelFor(url) {
    if (!cache.has(url.href)) {
      const pending = (async () => {
        const res = await fetchAsset(url, { mode: "same-origin", redirect: "error", signal: AbortSignal.timeout(10000) });
        const bytes = await readModel(res);
        validateHeadGlb(bytes);
        loader ??= loadLoader().then(({ GLTFLoader }) => new GLTFLoader());
        const model = (await (await loader).parseAsync(bytes, "")).scene;
        validateScene(model);
        return model;
      })().catch(() => null);
      cache.set(url.href, pending);
    }
    return cache.get(url.href);
  }

  // Keep the procedural head visible until the entire valid replacement is ready.
  // A live-rig check prevents older loads from mutating a discarded avatar.
  return async function attachHead(id, rig, isCurrent) {
    const url = headUrl(id, slots, baseUrl, origin);
    const placeholder = rig.getObjectByName("procedural-head");
    if (!url || !placeholder || !isCurrent(rig)) return false;
    try {
      const source = await modelFor(url);
      if (!source || !isCurrent(rig)) return false;
      if (!placeholder.visible) return true;
      const model = source.clone(true); // clones transforms; geometry and materials remain shared
      const mount = fitHead(THREE, model, 1.0, 2 * (rig.userData.headY - 1.0));
      rig.add(mount);
      placeholder.visible = false;
      return true;
    } catch {
      return false;
    }
  };
}
