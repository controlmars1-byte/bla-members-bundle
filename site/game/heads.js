// LOLNBA — builds the oversized cartoon head for each character out of primitives.
// Original, exaggerated features only. One Group per player; materials are shared
// per character so 8 players still cost few draw calls.

import * as THREE from "three";

const matCache = new Map();
function mat(color, rough = 0.6) {
  const key = color + ":" + rough;
  if (!matCache.has(key)) matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.05 }));
  return matCache.get(key);
}
const WHITE = () => mat("#ffffff", 0.4);
const BLACK = () => mat("#1b1f2a", 0.5);

const geo = {
  head: new THREE.SphereGeometry(1, 20, 16),
  eye: new THREE.SphereGeometry(0.22, 10, 8),
  pupil: new THREE.SphereGeometry(0.1, 8, 6),
  brow: new THREE.BoxGeometry(0.5, 0.1, 0.12),
  mouth: new THREE.TorusGeometry(0.42, 0.07, 6, 14, Math.PI),
  nose: new THREE.SphereGeometry(0.14, 8, 6),
  body: new THREE.CapsuleGeometry(0.42, 0.55, 4, 10),
  shoe: new THREE.BoxGeometry(0.42, 0.22, 0.72),
  hairBox: new THREE.BoxGeometry(1.2, 0.5, 1.3),
  spike: new THREE.ConeGeometry(0.16, 0.6, 6),
  bun: new THREE.SphereGeometry(0.38, 10, 8),
  afro: new THREE.SphereGeometry(1.25, 16, 12),
  band: new THREE.TorusGeometry(0.98, 0.1, 6, 20),
  goggle: new THREE.TorusGeometry(0.3, 0.06, 6, 14),
  cheek: new THREE.SphereGeometry(0.3, 8, 6),
};

export function buildHead(ch) {
  const g = new THREE.Group();
  const skin = mat(ch.skin);
  const accent = mat(ch.accent);

  // body (tiny, under the giant head)
  const body = new THREE.Mesh(geo.body, accent); body.position.y = 0.6; g.add(body);
  const shoeL = new THREE.Mesh(geo.shoe, WHITE()); shoeL.position.set(-0.25, 0.11, 0.1); g.add(shoeL);
  const shoeR = shoeL.clone(); shoeR.position.x = 0.25; g.add(shoeR);

  // head
  const headScaleY = ch.feature === "tall-head" ? 1.35 : 1;
  const head = new THREE.Mesh(geo.head, skin);
  head.scale.set(1, headScaleY, 1);
  head.position.y = 1.0 + headScaleY; // sit on body
  g.add(head);
  const H = head.position.y;
  // Keep the head replaceable without touching the body or kart.
  const placeholder = new THREE.Group();
  placeholder.name = "procedural-head";
  placeholder.add(head);
  g.add(placeholder);

  // eyes
  const eyeScale = ch.feature === "wide-eyes" ? 1.5 : ch.feature === "sleepy-eyes" ? 0.8 : 1;
  for (const sgn of [-1, 1]) {
    const e = new THREE.Mesh(geo.eye, WHITE()); e.scale.setScalar(eyeScale); e.position.set(sgn * 0.38, H + 0.15 * headScaleY, 0.85); placeholder.add(e);
    const p = new THREE.Mesh(geo.pupil, BLACK()); p.position.set(sgn * 0.38, H + 0.15 * headScaleY, 0.85 + 0.2 * eyeScale); placeholder.add(p);
    if (ch.feature === "sleepy-eyes") { const lid = new THREE.Mesh(geo.brow, skin); lid.scale.set(1, 1.4, 1); lid.position.set(sgn * 0.38, H + 0.3, 0.98); placeholder.add(lid); }
  }
  // brows
  if (ch.feature === "unibrow") { const b = new THREE.Mesh(geo.brow, BLACK()); b.scale.x = 2.4; b.position.set(0, H + 0.48, 0.86); placeholder.add(b); }
  else for (const sgn of [-1, 1]) { const b = new THREE.Mesh(geo.brow, BLACK()); b.position.set(sgn * 0.38, H + 0.48 * headScaleY, 0.86); b.rotation.z = sgn * -0.25; placeholder.add(b); }
  // nose + mouth
  const nose = new THREE.Mesh(geo.nose, mat(shade(ch.skin, -20))); nose.position.set(0, H - 0.1, 0.98); placeholder.add(nose);
  const mouth = new THREE.Mesh(geo.mouth, BLACK());
  mouth.position.set(0, H - 0.35, 0.86); mouth.rotation.x = Math.PI; mouth.rotation.z = Math.PI;
  if (ch.feature === "giant-grin") mouth.scale.set(1.5, 1.3, 1);
  placeholder.add(mouth);
  if (ch.feature === "chubby-cheeks") for (const sgn of [-1, 1]) { const c = new THREE.Mesh(geo.cheek, mat(shade(ch.skin, -12))); c.position.set(sgn * 0.75, H - 0.3, 0.55); placeholder.add(c); }
  if (ch.feature === "square-jaw") { const j = new THREE.Mesh(geo.hairBox, skin); j.scale.set(1.1, 0.7, 0.9); j.position.set(0, H - 0.75, 0.1); placeholder.add(j); }
  if (ch.feature === "goggles") for (const sgn of [-1, 1]) { const r = new THREE.Mesh(geo.goggle, accent); r.position.set(sgn * 0.38, H + 0.15, 0.95); placeholder.add(r); }

  // hair
  switch (ch.hair) {
    case "flat-top": { const h = new THREE.Mesh(geo.hairBox, BLACK()); h.position.set(0, H + 0.95 * headScaleY, 0); placeholder.add(h); break; }
    case "mohawk": { const h = new THREE.Mesh(geo.hairBox, accent); h.scale.set(0.25, 1.4, 1.1); h.position.set(0, H + 1.05 * headScaleY, 0); placeholder.add(h); break; }
    case "bun": { const h = new THREE.Mesh(geo.bun, BLACK()); h.position.set(0, H + 1.15 * headScaleY, -0.1); placeholder.add(h); break; }
    case "spikes": for (let i = -2; i <= 2; i++) { const s = new THREE.Mesh(geo.spike, accent); s.position.set(i * 0.3, H + 1.1, -0.1); s.rotation.z = -i * 0.2; placeholder.add(s); } break;
    case "afro": { const h = new THREE.Mesh(geo.afro, BLACK()); h.position.set(0, H + 0.35, -0.25); h.scale.set(1, 0.9, 0.95); placeholder.add(h); break; }
    case "buzz": { const h = new THREE.Mesh(geo.head, BLACK()); h.scale.set(1.02, 0.5, 1.02); h.position.set(0, H + 0.55, 0); placeholder.add(h); break; }
    case "headband": { const b = new THREE.Mesh(geo.band, accent); b.rotation.x = Math.PI / 2; b.position.set(0, H + 0.45, 0); placeholder.add(b); break; }
    default: break; // bald
  }

  // jersey number: a small accent plate on the back of the body (no text geometry to keep draw calls low)
  const plate = new THREE.Mesh(geo.brow, WHITE()); plate.scale.set(0.8, 2.5, 1); plate.position.set(0, 0.7, -0.4); g.add(plate);

  g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  g.userData.headY = H;
  return g;
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt)), g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt)), b = Math.max(0, Math.min(255, (n & 255) + amt));
  return "#" + ((r << 16) | (g << 8) | b).toString(16).padStart(6, "0");
}
