// Short effects of a race with others: rocket flames, the blast where a rocket lands, and the ring when a pick-up is taken.
// Plain shapes and colours, a few of each, reused. No lights, particles or downloads.
import * as THREE from 'three';

const glow = (color, more = {}) => new THREE.MeshBasicMaterial({ color, toneMapped: false, fog: false, ...more });
const tail = (radius, length) => new THREE.ConeGeometry(radius, length, 9, 1, true).rotateX(Math.PI).translate(0, -length / 2, 0);

// Fire behind a rocket that stands on its tail. Its nose points up.
export function makeFlame() {
  const flame = new THREE.Group(); flame.name = 'Rocket flames'; flame.position.y = -1.5;
  [[0.66, 4.4, 0xff4a0a, 0.6], [0.44, 3.1, 0xff9a1a, 0.85], [0.24, 1.9, 0xfff4b8, 1]].forEach(([radius, length, color, opacity], i) => {
    const part = new THREE.Mesh(tail(radius, length), glow(color, { transparent: true, opacity, depthWrite: false })); part.renderOrder = 3 + i; part.frustumCulled = false; flame.add(part);
  });
  return flame;
}

// A small pool: the oldest one is used again when they are all busy.
function pool(parent, size, make) {
  const all = Array.from({ length: size }, () => { const thing = make(); thing.visible = false; thing.userData.from = -Infinity; parent.add(thing); return thing; }); let next = 0;
  return { all, take(now) { const thing = all[next++ % size]; thing.userData.from = now; return thing; }, clear() { for (const t of all) { t.visible = false; t.userData.from = -Infinity; } } };
}

const BLAST_MS = 520, POP_MS = 320;
export function makeBlasts(parent) {
  const ball = new THREE.IcosahedronGeometry(1, 1), tongue = tail(0.5, 2.4).rotateX(Math.PI);
  const set = pool(parent, 3, () => {
    const g = new THREE.Group(); g.name = 'Rocket blast';
    [0xff5a14, 0xffc53a, 0xfffbe0].forEach((color, i) => { const m = new THREE.Mesh(ball, glow(color, { transparent: true, depthWrite: false })); m.renderOrder = 3 + i; m.frustumCulled = false; g.add(m); });
    for (let i = 0; i < 7; i++) { const m = new THREE.Mesh(tongue, glow(i % 2 ? 0xffa51f : 0xff5a14, { transparent: true, depthWrite: false })); m.frustumCulled = false; m.rotation.set(0.95, i * Math.PI * 2 / 7, 0, 'YXZ'); g.add(m); }
    return g;
  });
  return { clear: set.clear, add(x, y, z, now) { set.take(now).position.set(x, Math.max(0, y) + 0.9, z); },
    draw(now, calm) { for (const g of set.all) { const k = (now - g.userData.from) / BLAST_MS; g.visible = k >= 0 && k < 1; if (!g.visible) continue; const size = calm ? 1.6 : 0.6 + 2.6 * Math.sqrt(k);
      g.children.forEach((m, i) => { m.scale.setScalar(i < 3 ? size * [1, 0.72, 0.42][i] : size * 0.8); m.material.opacity = (1 - k) * [0.7, 0.85, 1][i] || (1 - k) * 0.9; }); } } };
}

export function makePops(parent) {
  const ring = new THREE.RingGeometry(0.75, 1.05, 22), set = pool(parent, 4, () => { const m = new THREE.Mesh(ring, glow(0xffd040, { transparent: true, side: THREE.DoubleSide, depthWrite: false })); m.name = 'Pick-up ring'; m.frustumCulled = false; return m; });
  return { clear: set.clear, add(x, z, now, token) { const m = set.take(now); m.userData.x = x; m.userData.z = z; m.material.color.set(token ? 0xffd040 : 0xf0a8ff); },
    // It travels with the racer who took it, so it can be seen at full speed.
    draw(now, player, calm) { for (const m of set.all) { const k = (now - m.userData.from) / POP_MS; m.visible = k >= 0 && k < 1; if (!m.visible) continue; m.position.set(m.userData.x, 1.3 + (calm ? 0 : k * 1.6), Math.max(m.userData.z, player.z) + 0.4); m.scale.setScalar(calm ? 1 : 0.8 + k * 1.1); m.material.opacity = 1 - k; } } };
}
