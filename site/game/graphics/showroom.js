// The race lobby in 3D: the chosen racer on a crown podium at the real start line, the two next choices behind, and the
// arch, stands and sunset of the track at the back. Drawing only, and never while a race is on.
import * as THREE from "three";
import { aimCamera } from "./loop-track.js";
import { ARRIVED } from "./arrived.js";
import { MODEL_RACERS, loadShape } from "./race-models.js";

const Z = 3, STEP = 0.36, TOKENS = 7;
function crownTop() {
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"); if (!g) return null;
  const fill = g.createRadialGradient(128, 128, 20, 128, 128, 128); fill.addColorStop(0, "#5a2a9c"); fill.addColorStop(1, "#1b0d44"); g.fillStyle = fill; g.fillRect(0, 0, 256, 256);
  g.strokeStyle = "#ffcf5c"; g.lineWidth = 7; g.lineJoin = "round"; g.beginPath(); g.arc(128, 128, 104, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(70, 170); g.lineTo(56, 92); g.lineTo(98, 126); g.lineTo(128, 72); g.lineTo(158, 126); g.lineTo(200, 92); g.lineTo(186, 170); g.closePath(); g.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function beamPicture() {
  const c = document.createElement("canvas"); c.width = 32; c.height = 128; const g = c.getContext("2d"); if (!g) return null;
  for (let x = 0; x < 32; x++) { const a = 1 - Math.abs(x - 15.5) / 16, f = g.createLinearGradient(0, 0, 0, 128); f.addColorStop(0, "rgba(255,255,255,0)"); f.addColorStop(1, `rgba(255,255,255,${(a * a * 0.7).toFixed(3)})`); g.fillStyle = f; g.fillRect(x, 0, 1, 128); }
  return new THREE.CanvasTexture(c);
}

function numberPicture(n) {
  const c = document.createElement("canvas"); c.width = c.height = 64; const g = c.getContext("2d"); if (!g) return null;
  g.fillStyle = "#ffcf5c"; g.font = "900 58px Impact, 'Arial Black', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), 32, 35); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function makeShowroom(scene) {
  const root = new THREE.Group(); root.name = "Race lobby"; root.visible = false; scene.add(root);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.35, STEP, 40), [new THREE.MeshLambertMaterial({ color: "#2b1466", emissive: "#2b1466", emissiveIntensity: 0.4 }), new THREE.MeshBasicMaterial({ map: crownTop() }), new THREE.MeshBasicMaterial({ color: "#12082c" })]);
  stand.geometry.rotateY(-Math.PI / 2); // the crown reads the right way up from the front
  stand.position.set(0, STEP / 2, Z); root.add(stand);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.06, 6, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ffcf5c", toneMapped: false })); rim.position.set(0, STEP, Z); root.add(rim);
  const glow = new THREE.Mesh(new THREE.RingGeometry(2.3, 3.5, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#ff5fae", transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.set(0, 0.07, Z); root.add(glow);
  const light = new THREE.MeshBasicMaterial({ map: beamPicture(), color: "#c79bff", transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const beams = [-9, -3.5, 3.5, 9].map((x, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 30).translate(0, 15, 0), light); m.position.set(x, 0, Z + 20 + (i % 2) * 6); root.add(m); return m; });
  const rivals = [-1, 1].map((side) => { const m = new THREE.Mesh(); m.visible = false; m.position.set(side * 2.75, 0, Z + 5.2); root.add(m); return m; });
  let tokens = null, chosen = null, since = -9, spin = 1, last = 0;
  loadShape("items/token-coin").then(({ geometry, material }) => { tokens = new THREE.InstancedMesh(geometry, material, TOKENS); tokens.frustumCulled = false; root.add(tokens); }).catch(() => {});
  // The results: three steps with the first three racers, and paper falling. Second stands on the left as you look at it.
  const stage = new THREE.Group(); stage.visible = false; root.add(stage);
  const STEPS = [[0, 1.2], [2.55, 0.8], [-2.55, 0.5]], stepPaint = new THREE.MeshLambertMaterial({ color: "#4a22a8", emissive: "#4a22a8", emissiveIntensity: 0.35 }), gold = new THREE.MeshBasicMaterial({ color: "#ffcf5c", toneMapped: false });
  const winners = STEPS.map(([x, h], i) => {
    const step = new THREE.Mesh(new THREE.BoxGeometry(2.45, h, 2.6), stepPaint), edge = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.09, 2.7), gold), sign = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.62).rotateY(Math.PI), new THREE.MeshBasicMaterial({ map: numberPicture(i + 1), transparent: true, toneMapped: false }));
    step.position.set(x, h / 2, Z); edge.position.set(x, h, Z); sign.position.set(x, Math.max(0.3, h / 2), Z - 1.32); const kart = new THREE.Mesh(); kart.visible = false; kart.position.set(x, h + 0.04, Z); kart.userData.h = h + 0.04; stage.add(step, edge, sign, kart); return kart;
  });
  const PAPER = 64, paper = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.15, 0.24), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), PAPER); paper.frustumCulled = false; for (let i = 0; i < PAPER; i++) paper.setColorAt(i, new THREE.Color(["#ffcf5c", "#ff5fae", "#3ad6ff", "#62ff92", "#ffffff"][i % 5])); stage.add(paper);
  let cup = null; if (ARRIVED.trophy) loadShape(ARRIVED.trophy).then((s) => { cup = new THREE.Mesh(s.geometry, s.material); cup.scale.setScalar(0.46); stage.add(cup); }).catch(() => {});
  const solo = [stand, rim, glow, ...rivals]; let won = null;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), one = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
  const place = (mesh, id) => { mesh.userData.id = id; if (!MODEL_RACERS.includes(id)) { mesh.visible = false; return; } loadShape(`far/${id}`).then((s) => { if (mesh.userData.id !== id) return; mesh.geometry = s.geometry; mesh.material = s.material; mesh.visible = true; }).catch(() => {}); };
  return {
    // `way` is -1 or 1: which side the new racer came from.
    choose(id, way = 1) {
      const n = MODEL_RACERS.indexOf(id), near = (k) => MODEL_RACERS[(k + MODEL_RACERS.length) % MODEL_RACERS.length];
      place(rivals[1], near(n < 0 ? 1 : n - 1)); place(rivals[0], near(n + 1)); if (chosen !== null) { since = performance.now() / 1000; spin = way; } chosen = id;
    },
    // The first three racers after a round, or null to go back to choosing.
    podium(top) {
      won = top?.length ? top : null; stage.visible = !!won; solo.forEach((m) => { m.visible = !won && (m.userData.id === undefined || MODEL_RACERS.includes(m.userData.id)); });
      winners.forEach((m, i) => { const id = won?.[i]; m.visible = false; m.userData.id = id ?? null; if (!id) return; loadShape(`${i ? "far" : "near"}/${MODEL_RACERS.includes(id) ? id : "pip-pop"}`).then((s) => { if (m.userData.id !== id) return; m.geometry = s.geometry; m.material = s.material; m.visible = true; }).catch(() => {}); });
      since = performance.now() / 1000;
    },
    draw(now, rig, camera, w, h, { light: small, calm }) {
      rig.visible = !won;
      const t = now / 1000, k = calm ? 1 : Math.min(1, Math.max(0, (t - since) / 0.55)), ease = 1 - (1 - k) ** 3, tall = w < h, wide = w >= 900; last = t;
      root.visible = true; beams.forEach((b, i) => { b.visible = !small; b.rotation.z = calm ? (i - 1.5) * 0.1 : Math.sin(t * 0.5 + i * 1.7) * 0.22; });
      glow.material.opacity = calm ? 0.34 : 0.28 + Math.sin(t * 2.4) * 0.1; glow.scale.setScalar(1 + (1 - ease) * 0.8);
      rig.position.set(0, STEP + (calm ? 0 : Math.sin(t * 2.2) * 0.035 + Math.sin(Math.PI * k) * 0.9), Z);
      rig.rotation.set(0, Math.PI + (calm ? 0.42 : 0.42 * Math.sin(t * 0.55) + (1 - ease) * Math.PI * 2 * spin), 0); rig.scale.setScalar(0.7 + 0.3 * ease);
      rivals.forEach((r, i) => { r.rotation.y = Math.PI + (i ? 0.35 : -0.35) + (calm ? 0 : Math.sin(t * 0.8 + i * 2) * 0.12); r.position.y = calm ? 0 : Math.abs(Math.sin(t * 2.6 + i)) * 0.07; });
      if (tokens) { for (let i = 0; i < TOKENS; i++) { const a = (i / TOKENS) * Math.PI * 2 + (calm ? 0 : t * 0.35); at.set(Math.cos(a) * 3.5, 2.9 + Math.sin(a * 2 + i) * 0.5, Z + 2.6 + Math.sin(a) * 1.1); e.set(0, calm ? 0 : t * 2 + i, 0); tokens.setMatrixAt(i, m4.compose(at, q.setFromEuler(e), one.setScalar(0.34))); } tokens.instanceMatrix.needsUpdate = true; }
      if (won) {
        if (cup) { cup.position.set(0, 4.5 + (calm ? 0 : Math.sin(t * 2) * 0.12), Z + 0.3); cup.rotation.y = Math.PI + (calm ? 0 : t * 1.1); }
        winners.forEach((m, i) => { m.rotation.y = Math.PI + (calm ? 0.2 : Math.sin(t * 0.9 + i * 2) * 0.35); m.position.y = m.userData.h + (calm ? 0 : Math.abs(Math.sin(t * (3.4 - i * 0.5) + i)) * (i ? 0.12 : 0.3)); });
        for (let i = 0; i < PAPER; i++) { const s = i * 0.618 % 1, u = i * 0.377 % 1; at.set((s - 0.5) * 11 + Math.sin(t + i) * 0.3, calm ? u * 7 : 7.5 - ((t * (1.1 + s) + u * 8) % 8), Z - 2.4 + u * 6); e.set(t * 2 + i, t + i * 2, 0); paper.setMatrixAt(i, m4.compose(at, q.setFromEuler(e), one.setScalar(1))); } paper.instanceMatrix.needsUpdate = true;
      }
      const drift = calm ? 0 : Math.sin(t * 0.22) * 0.5; camera.fov = tall ? 62 : 44; from.set(drift, tall ? 2.5 : 2.3, Z - (won ? (tall ? 13.6 : 10.5) : tall ? 8 : 8.4)); to.set(drift * 0.2, won ? 2.5 : 1.75, Z);
      // The racer sits above the panel on a phone, and to the left of it on a computer.
      if (wide) camera.setViewOffset(w, h, Math.min(230, w * 0.16), 0, w, h); else camera.setViewOffset(w, h, 0, Math.round(h * (tall ? 0.215 : 0.12)), w, h);
      camera.aspect = w / h; camera.updateProjectionMatrix(); aimCamera(camera, from, to, 0);
    },
    get on() { return root.visible; },
    hide(camera, rig) { root.visible = false; if (rig) rig.visible = true; camera.clearViewOffset(); },
  };
}
