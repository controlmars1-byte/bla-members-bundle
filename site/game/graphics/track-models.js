// The Meshy models beside the track. Drawing only, and loaded after the game is on screen, so a slow phone is never kept waiting.
// Each model is one shape and one picture, drawn many times at once. If one can't load, the track simply goes without it.
import * as THREE from "three";
import { HOME, loadShape } from "./race-models.js";

const PLACES = 10;
const FILES = {
  "crowd-stand": "track/crowd-stand", hoop: "track/basketball-hoop", goal: "track/soccer-goal", "soccer-ball": "track/soccer-ball",
  "hockey-net": "track/hockey-net", "hockey-stick": "track/hockey-stick", football: "track/american-football", arch: "track/start-finish-arch",
  "racer-0": "far/pip-pop", "racer-1": "far/nix-orbit", "racer-2": "far/hex-drift", "racer-3": "far/zest-puffer",
};
export async function loadTrackModels(root, home = HOME) {
  const pools = {};
  await Promise.all(Object.entries(FILES).map(async ([name, file]) => {
    try {
      const { geometry, material } = await loadShape(file, home), mesh = new THREE.InstancedMesh(geometry, material, PLACES);
      mesh.name = `Model ${name}`; mesh.count = 0; mesh.visible = false; mesh.frustumCulled = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      root.add(mesh); pools[name] = mesh;
    } catch { console.warn("[track] model not loaded:", name); }
  }));
  return pools;
}
