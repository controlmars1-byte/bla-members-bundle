// Stable art slots for LOLNBA. Keep this module data-only so browser and server code can inspect it.
export const GAME_ASSETS = Object.freeze({
  characters: Object.freeze({
    bloop: Object.freeze({ id: "character.bloop", model: null, fallback: "procedural-head", maxBytes: 2_097_152, maxTriangles: 6_000, maxMeshes: 6 }),
    rimble: Object.freeze({ id: "character.rimble", model: null, fallback: "procedural-head", maxBytes: 2_097_152, maxTriangles: 6_000, maxMeshes: 6 }),
    pogo: Object.freeze({ id: "character.pogo", model: null, fallback: "procedural-head", maxBytes: 2_097_152, maxTriangles: 6_000, maxMeshes: 6 }),
    zippa: Object.freeze({ id: "character.zippa", model: null, fallback: "procedural-head", maxBytes: 2_097_152, maxTriangles: 6_000, maxMeshes: 6 }),
    munch: Object.freeze({ id: "character.munch", model: null, fallback: "procedural-head", maxBytes: 2_097_152, maxTriangles: 6_000, maxMeshes: 6 }),
    bonk: Object.freeze({ id: "character.bonk", model: null, fallback: "procedural-head", maxBytes: 2_097_152, maxTriangles: 6_000, maxMeshes: 6 }),
    wobbles: Object.freeze({ id: "character.wobbles", model: null, fallback: "procedural-head", maxBytes: 2_097_152, maxTriangles: 6_000, maxMeshes: 6 }),
    sprocket: Object.freeze({ id: "character.sprocket", model: null, fallback: "procedural-head", maxBytes: 2_097_152, maxTriangles: 6_000, maxMeshes: 6 }),
  }),
  vehicles: Object.freeze({
    courtKart: Object.freeze({ id: "vehicle.court-kart", model: null, fallback: "procedural-court-kart", maxBytes: 1_572_864, maxTriangles: 4_000, maxMeshes: 5 }),
  }),
  arenas: Object.freeze({
    streetballCity: Object.freeze({ id: "arena.streetball-city", model: null, fallback: "procedural-arena", maxBytes: 4_194_304, maxTriangles: 12_000, maxMeshes: 12 }),
  }),
  props: Object.freeze({
    basketball: Object.freeze({ id: "prop.basketball", model: null, fallback: "procedural-basketball", maxBytes: 524_288, maxTriangles: 1_500, maxMeshes: 2 }),
  }),
});

const MODEL_PATH = /^([a-z0-9_-]+\/)*[a-z0-9_-]+\.glb$/;
const CATEGORIES = Object.freeze(["characters", "vehicles", "arenas", "props"]);

export function assetById(id, registry = GAME_ASSETS) {
  for (const category of CATEGORIES) {
    for (const asset of Object.values(registry[category] ?? {})) {
      if (asset.id === id) return asset;
    }
  }
  return null;
}

export function resolveAssetModel(id, baseUrl, registry = GAME_ASSETS) {
  const asset = assetById(id, registry);
  if (!asset || typeof asset.model !== "string" || !MODEL_PATH.test(asset.model)) return null;
  const base = new URL(baseUrl);
  const url = new URL(asset.model, base);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return null;
  return url;
}

export function validateAssetRegistry(registry = GAME_ASSETS) {
  const ids = new Set();
  for (const category of CATEGORIES) {
    for (const [slot, asset] of Object.entries(registry[category] ?? {})) {
      if (!/^[a-z][a-zA-Z0-9]*$/.test(slot) || !asset || typeof asset.id !== "string" ||
          !/^(character|vehicle|arena|prop)\.[a-z0-9-]+$/.test(asset.id) || ids.has(asset.id) ||
          typeof asset.fallback !== "string" || !Number.isSafeInteger(asset.maxBytes) ||
          !Number.isSafeInteger(asset.maxTriangles) || !Number.isSafeInteger(asset.maxMeshes) ||
          asset.maxBytes < 1 || asset.maxTriangles < 1 || asset.maxMeshes < 1 ||
          (asset.model !== null && (typeof asset.model !== "string" || !MODEL_PATH.test(asset.model)))) {
        throw new TypeError(`Invalid game asset slot: ${slot}`);
      }
      ids.add(asset.id);
    }
  }
  return true;
}

validateAssetRegistry();
