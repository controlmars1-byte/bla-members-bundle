// The Meshy racers and pick-ups. Drawing only: where things are and who gets hit always comes from the race.
// Every model is one shape and one picture, fetched once. If one can't load, the simple shape it replaces stays.
import * as THREE from "three";
import { ARRIVED } from "./arrived.js";
import { glowCapPaint, glowCapShape } from "./glow-cap.js";

export const HOME = "/art/race/";
export const MODEL_RACERS = Object.freeze([
  "glow-cap", "nix-orbit", "zest-puffer", "hex-drift", "pip-pop",
  "bloop", "rimble", "pogo", "zippa", "munch", "bonk", "wobbles", "sprocket",
]);
const kept = new Map();
let loader;
export function loadShape(file, home = HOME, glow = 0.38) {
  const key = home + file;
  if (!kept.has(key) && file.endsWith("/glow-cap") && !ARRIVED["glow-cap"]) kept.set(key, Promise.resolve({ geometry: glowCapShape(file.startsWith("far")), material: glowCapPaint() }));
  if (!kept.has(key)) {
    loader ??= import("three/addons/loaders/GLTFLoader.js").then(({ GLTFLoader }) => new GLTFLoader());
    const job = loader.then((l) => l.loadAsync(`${key}.glb`)).then(({ scene }) => {
      let found = null; scene.updateMatrixWorld(true); scene.traverse((o) => { if (o.isMesh && !found) found = o; });
      const { map, side } = found.material;
      return { geometry: found.geometry.applyMatrix4(found.matrixWorld), material: new THREE.MeshLambertMaterial({ map, side, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: glow }) };
    });
    job.catch(() => kept.delete(key)); kept.set(key, job);
  }
  return kept.get(key);
}

// Swap the player's own kart for its model. `current` says whether this kart is still the chosen one.
export async function dressRacer(id, rig, current, light = false) {
  if (!MODEL_RACERS.includes(id)) return false;
  try {
    const { geometry, material } = await loadShape(`${light ? "far" : "near"}/${id}`); if (!current(rig)) return false;
    for (const part of rig.children) if (part.name !== "Rocket kart exhaust") part.visible = false;
    const mesh = new THREE.Mesh(geometry, material); mesh.name = "Racer model"; rig.add(mesh); return true;
  } catch { return false; }
}

// Everyone else's kart: small ones first so the grid is right early, then the detailed ones in parallel batches of 4 so 100-player grids stream fast.
export async function dressField(install, isLight) {
  const put = async (tier, from, id) => { try { const s = await loadShape(`${from}/${id}`); install(id, tier, new THREE.Mesh(s.geometry, s.material)); } catch { /* the simple kart stays */ } };
  await Promise.all(MODEL_RACERS.map((id) => put("far", "far", id)));
  for (let i = 0; i < MODEL_RACERS.length; i += 4) {
    const from = isLight() ? "far" : "near";
    await Promise.all(MODEL_RACERS.slice(i, i + 4).map((id) => put("full", from, id)));
  }
}

// Pick-ups in the order the race numbers them: turtle, rocket, laser, token. Centred, and big enough to read at speed.
const ITEMS = [["turtle", 1.7], ["rocket", 1.7, true], ["laser", 1.5], ["token-coin", 1.35]];
export const loadItems = () => Promise.all(ITEMS.map(async ([name, size, stand]) => {
  try {
    const s = await loadShape(`items/${name}`, HOME, 0.55), geometry = s.geometry.clone().center().scale(size, size, size);
    if (stand) geometry.rotateX(-Math.PI / 2); // nose up, which is how the race measures a rocket's tilt
    return { geometry, material: s.material };
  } catch { return null; }
}));
