// The 3D poker table and its dealer, drawn behind the seats and cards. Only the look: every rule stays with the site.
// If a phone can't draw it, the flat table underneath stays.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
const DEALERS = ["pip-pop", "nix-orbit", "hex-drift", "zest-puffer"];
const loader = new GLTFLoader(), kept = new Map();
const get = (name) => { if (!kept.has(name)) { const job = loader.loadAsync(`/art/poker/${name}.glb`).then((g) => { g.scene.traverse((o) => { if (o.isMesh) o.material = new THREE.MeshLambertMaterial({ map: o.material.map, side: o.material.side }); }); return g.scene; }); job.catch(() => kept.delete(name)); kept.set(name, job); } return kept.get(name); }; // one that failed is asked for again next time

export function warmupPokerStage(tableId = 0) {
  const dealerId = DEALERS[Math.abs(tableId) % DEALERS.length];
  return Promise.allSettled([get("table"), get(`dealer-${dealerId}`), get("chips"), get("deck-shoe")]);
}

export async function makeStage(tableId = 0) {
  const dealerId = DEALERS[Math.abs(tableId) % DEALERS.length];
  const [tableSrc, dealerSrc, chipsSrc, shoeSrc] = await Promise.all([
    get("table"),
    get(`dealer-${dealerId}`),
    get("chips"),
    get("deck-shoe").catch(() => null),
  ]);
  const canvas = document.createElement("canvas"); canvas.className = "pk-stage"; canvas.setAttribute("aria-hidden", "true");
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" }); renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100), still = matchMedia("(prefers-reduced-motion: reduce)");
  scene.add(new THREE.HemisphereLight("#fff4e0", "#4a1520", 2.1)); const lamp = new THREE.DirectionalLight("#fff1cf", 2.2); lamp.position.set(-3, 12, 5); scene.add(lamp);
  camera.position.set(0, 19, 14); camera.lookAt(0, 0, 0);
  const [table, dealer, chips] = [tableSrc, dealerSrc, chipsSrc].map((m) => m.clone());
  const shoe = shoeSrc ? shoeSrc.clone() : null;
  // The table is made wide. On a phone its long side runs away from the player.
  const turn = new THREE.Group(); turn.add(table); table.rotation.y = Math.PI / 2; scene.add(turn, dealer, chips);
  if (shoe) scene.add(shoe);
  const v = new THREE.Vector3(), TOP = 2.18, down = (y) => { v.set(0, TOP, y).project(camera); return v.y; };
  const tall = new THREE.Box3().setFromObject(dealer).max.y;
  let size = "", raf = 0, dealt = -9, last = 0, shown = null;
  // Stretch the table until its edges meet the box the seats are laid out in.
  function fit(w, h) {
    const box = Math.min(h, canvas.parentNode?.clientHeight || h), room = h - box, top = 1 - 2 * (room + box * 0.03) / h, bottom = -1 + 2 * (box * 0.05) / h;
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); // measured below, before anything has been drawn
    const at = (y) => { let a = -30, b = 12; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (down(m) > y) a = m; else b = m; } return (a + b) / 2; };
    const far = at(top), near = at(bottom), mid = (far + near) / 2, wide = v.set(1, TOP, mid).project(camera).x;
    // Leave room for the Emerald rail at the near corners in perspective.
    turn.scale.set(0.94 / wide / 3, 1, (near - far) / 10); turn.position.set(0, 0, mid);
    let s = Math.min(1.5, 0.41 / wide);
    // Hats, hair and antennae all differ, so shrink each dealer until the whole head shows.
    const head = () => { dealer.scale.setScalar(s); dealer.position.set(0, TOP - 0.9 * s, far - 0.35 * s); return v.set(0, dealer.position.y + tall * s, dealer.position.z).project(camera).y; };
    while (head() > 0.94 && s > 0.4) s *= 0.96;
    chips.scale.setScalar(s * 0.62); chips.position.set(0.6 / wide * 0.62, TOP - 0.05, far + (near - far) * 0.16);
    if (shoe) {
      shoe.scale.setScalar(s * 0.56);
      shoe.rotation.y = -0.35;
      shoe.position.set(-0.6 / wide * 0.62, TOP - 0.04, far + (near - far) * 0.16);
    }
  }
  function draw(now) {
    raf = canvas.isConnected ? requestAnimationFrame(draw) : 0; if (now - last < 32) return; last = now;
    if (typeof document !== "undefined" && document.hidden && !shown) return;
    const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; if (size !== `${w}x${h}`) { size = `${w}x${h}`; fit(w, h); }
    const t = now / 1000, reach = still.matches ? 0 : Math.max(0, 1 - Math.abs(t - dealt - 0.5) / 0.5);
    dealer.rotation.set(reach * 0.16, still.matches ? 0 : Math.sin(t * 0.7) * 0.14 + Math.sin(t * 13) * reach * 0.1, still.matches ? 0 : Math.sin(t * 1.3) * 0.02);
    renderer.render(scene, camera); if (shown) { const tell = shown; shown = null; tell(); }
  }
  const theme = dealerId === "nix-orbit" ? "orbit" : dealerId === "zest-puffer" ? "kitchen" : null;
  return { canvas, theme, first(fn) { shown = fn; }, wake() { if (!raf) raf = requestAnimationFrame(draw); }, deal() { dealt = performance.now() / 1000; }, free() { cancelAnimationFrame(raf); raf = 0; renderer.dispose(); renderer.forceContextLoss(); } };
}
