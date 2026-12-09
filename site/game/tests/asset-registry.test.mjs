import test from "node:test";
import assert from "node:assert/strict";
import { GAME_ASSETS, assetById, resolveAssetModel, validateAssetRegistry } from "../graphics/asset-registry.js";

test("asset registry provides stable character, vehicle, arena and prop IDs with fallbacks", () => {
  assert.equal(validateAssetRegistry(), true);
  assert.equal(Object.keys(GAME_ASSETS.characters).length, 8);
  assert.equal(assetById("character.bloop").fallback, "procedural-head");
  assert.equal(assetById("vehicle.court-kart").fallback, "procedural-court-kart");
  assert.equal(assetById("arena.streetball-city").fallback, "procedural-arena");
  assert.equal(assetById("prop.basketball").fallback, "procedural-basketball");
});

test("empty model slots leave the existing procedural art active", () => {
  assert.equal(resolveAssetModel("character.bloop", "https://game.invalid/art/"), null);
});

test("reviewed local GLB paths resolve under the art directory only", () => {
  const registry = { characters: { bloop: { ...GAME_ASSETS.characters.bloop, model: "bloop-v1.glb" } } };
  assert.equal(resolveAssetModel("character.bloop", "https://game.invalid/art/", registry).href,
    "https://game.invalid/art/bloop-v1.glb");
  for (const model of ["../outside.glb", "/outside.glb", "https://other.invalid/a.glb", "a.png", "nested/../../outside.glb"]) {
    const invalid = { characters: { bloop: { ...GAME_ASSETS.characters.bloop, model } } };
    assert.equal(resolveAssetModel("character.bloop", "https://game.invalid/art/", invalid), null);
  }
});

test("registry rejects duplicate IDs and unbounded or invalid slots", () => {
  assert.throws(() => validateAssetRegistry({
    characters: {
      one: { id: "character.same", fallback: "head", model: null, maxBytes: 1, maxTriangles: 1, maxMeshes: 1 },
      two: { id: "character.same", fallback: "head", model: null, maxBytes: 1, maxTriangles: 1, maxMeshes: 1 },
    },
  }), /Invalid game asset slot/);
});
