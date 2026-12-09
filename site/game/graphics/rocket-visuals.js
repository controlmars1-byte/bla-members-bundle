// Two low-poly exhaust cones in one draw. No light, particle loop or extra assets.
import * as THREE from "three";
import { ROCKET_BLOCKS, ROCKET_RAMP } from "../shared/rocket-mode.js";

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

const standardExhaust=["#ffb345","#ff8729"].map(v=>new THREE.Color(v));
const perfectExhaust=["#c4ff9e","#44ff77"].map(v=>new THREE.Color(v));
export function presentRocketFlames(effect, ticks, reduceMotion, springBoost = false, perfect = false) {
  if (effect.userData.perfect !== perfect) {
    effect.userData.perfect=perfect;
    const mesh=effect.children[0];
    (perfect?perfectExhaust:standardExhaust).forEach((color,i)=>mesh.setColorAt(i,color));
    mesh.instanceColor.needsUpdate=true;
  }
  effect.visible = ticks > 0;
  // A static short exhaust in reduced motion. No flashes or camera changes.
  if (effect.visible) {
    const plume = reduceMotion ? 0.75 : 1 + 0.18 * Math.sin(ticks * 0.52);
    effect.scale.z = plume * (springBoost ? 2.45 : 1);
  }
}

export function makeRocketRunway(platformHalf) {
  const runway = new THREE.Group();
  runway.name = "Shot-clock launch ramp and court bumpers";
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

  // Original low basketball training racks; keep their visible tops at
  // the collision height. One instanced batch each for the balls and seams.
  const rackPaint = new THREE.MeshStandardMaterial({ color: "#713824", roughness: 0.82 });
  const rackTrim = new THREE.MeshStandardMaterial({ color: "#ffe29d", roughness: 0.72 });
  const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 7),
    new THREE.MeshStandardMaterial({ color: "#eb6e21", roughness: 0.74 }), ROCKET_BLOCKS.length * 3);
  const seams = new THREE.InstancedMesh(new THREE.TorusGeometry(1, 0.026, 3, 18),
    new THREE.MeshStandardMaterial({ color: "#2e1710", roughness: 0.9 }), ROCKET_BLOCKS.length * 6);
  const marker = new THREE.Object3D();
  let i = 0;
  for (const b of ROCKET_BLOCKS) {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(b.halfWidth * 2, 0.16, b.halfDepth * 2), rackPaint);
    rack.position.set(b.x, 0.08, b.z);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(b.halfWidth * 2.02, 0.041, b.halfDepth * 2.03), rackTrim);
    trim.position.set(b.x, 0.141, b.z);
    runway.add(rack, trim);
    const r = (b.height - 0.16) / 2;
    for (const lane of [-0.6, 0, 0.6]) {
      marker.position.set(b.x + lane * b.halfWidth, b.height - r, b.z);
      marker.scale.setScalar(r);
      marker.rotation.set(0, 0, 0);
      marker.updateMatrix();
      balls.setMatrixAt(i, marker.matrix);
      seams.setMatrixAt(i * 2, marker.matrix);
      marker.rotation.y = Math.PI / 2;
      marker.updateMatrix();
      seams.setMatrixAt(i * 2 + 1, marker.matrix);
      i++;
    }
  }
  runway.add(balls, seams);
  return runway;
}
