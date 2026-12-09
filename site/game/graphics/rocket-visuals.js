// Two low-poly exhaust cones in one draw. No light, particle loop or extra assets.
import * as THREE from "three";
import { ROCKET_RAMP } from "../shared/rocket-mode.js";

export function makeRocketFlames() {
  const effect = new THREE.Group();
  const geometry = new THREE.ConeGeometry(0.20, 1.3, 5);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, 0, -0.65);
  const flames = new THREE.InstancedMesh(geometry, new THREE.MeshBasicMaterial({ toneMapped: false }), 2);
  const nozzle = new THREE.Matrix4();
  [-0.45, 0.45].forEach((x, i) => {
    flames.setMatrixAt(i, nozzle.makeTranslation(x, 0, 0));
    flames.setColorAt(i, new THREE.Color(i ? "#ff8729" : "#ffb345"));
  });
  effect.name = "Rocket kart exhaust";
  effect.position.set(0, 0.38, -0.99);
  effect.add(flames);
  effect.visible = false;
  return effect;
}

export function presentRocketFlames(effect, ticks, reduceMotion) {
  effect.visible = ticks > 0;
  // A static short exhaust in reduced motion. No flashes or camera changes.
  if (effect.visible) effect.scale.z = reduceMotion ? 0.75 : 1 + 0.18 * Math.sin(ticks * 0.52);
}

export function makeRocketRunway(platformHalf) {
  const runway = new THREE.Group();
  runway.name = "Shot-clock launch ramp";
  const { start, crest, end, height } = ROCKET_RAMP;
  const halfWidth = platformHalf - 0.12;
  const base = 0.025;
  const a = [-halfWidth, base, start], b = [halfWidth, base, start];
  const c = [-halfWidth, height + base, crest], d = [halfWidth, height + base, crest];
  const e = [-halfWidth, base, end], f = [halfWidth, base, end];
  const deck = new THREE.BufferGeometry();
  deck.setAttribute("position", new THREE.Float32BufferAttribute([
    ...a, ...c, ...b, ...b, ...c, ...d, ...c, ...e, ...d, ...d, ...e, ...f,
  ], 3));
  deck.computeVertexNormals();
  const surface = new THREE.MeshStandardMaterial({ color: "#205270", roughness: 0.84 });
  runway.add(new THREE.Mesh(deck, surface));

  const stripe = new THREE.MeshBasicMaterial({ color: "#ffdf8c", side: THREE.DoubleSide });
  const arrow = new THREE.BufferGeometry();
  const paint = [];
  for (const x of [-halfWidth * 0.6, 0, halfWidth * 0.6]) {
    const y0 = base + height * 0.19 + 0.017;
    const y1 = base + height * 0.78 + 0.017;
    const z0 = start + (crest - start) * 0.19;
    const z1 = start + (crest - start) * 0.78;
    paint.push(x - 0.56, y0, z0, x + 0.56, y0, z0, x, y1, z1);
  }
  arrow.setAttribute("position", new THREE.Float32BufferAttribute(paint, 3));
  runway.add(new THREE.Mesh(arrow, stripe));

  return runway;
}
