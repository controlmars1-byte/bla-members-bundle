import * as THREE from "three";

const TIERS = [
  { level: 1, name: "Rookie", mult: 1.1, bonus: "+100", icon: "🌱", desc: "Clean emerald edge pulse on the pedestal & crisp bounce." },
  { level: 2, name: "Prospect", mult: 1.3, bonus: "+150", icon: "⚡", desc: "Emerald court ripple and faster vertical rebound." },
  { level: 3, name: "Rising Star", mult: 1.5, bonus: "+200", icon: "✨", desc: "Upward emerald spark burst on step unlock." },
  { level: 4, name: "Starter", mult: 1.8, bonus: "+275", icon: "🔥", desc: "Basketball ignites with a subtle championship gold trail." },
  { level: 5, name: "Sixth Man", mult: 2.0, bonus: "+350", icon: "💎", desc: "Shockwave ring expands across the hardwood floor." },
  { level: 6, name: "All-Star", mult: 2.2, bonus: "+425", icon: "⭐", desc: "Emerald-and-gold dual particle burst on impact." },
  { level: 7, name: "Franchise", mult: 2.4, bonus: "+500", icon: "🏀", desc: "Golden basketball aura, vertical light beam & micro camera shake." },
  { level: 8, name: "Superstar", mult: 3.0, bonus: "+750", icon: "💫", desc: "Metallic gold pedestal flare & high-energy ember shower." },
  { level: 9, name: "MVP", mult: 3.8, bonus: "+1,000", icon: "🥇", desc: "Full spotlight lock-on with dramatic golden rim glint." },
  { level: 10, name: "Legend", mult: 5.0, bonus: "+2,500", icon: "🏆", desc: "High-arc swish through the 3D hoop + Championship Trophy rise!" },
];

let selectedTierIndex = 6;
const tierStrip = document.getElementById("tier-strip");
const previewIcon = document.getElementById("preview-icon");
const previewLevelBadge = document.getElementById("preview-level-badge");
const previewTierName = document.getElementById("preview-tier-name");
const previewEffectDesc = document.getElementById("preview-effect-desc");
const previewMult = document.getElementById("preview-mult");
const previewPts = document.getElementById("preview-pts");
const previewPayout = document.getElementById("preview-payout");

function renderTierStrip() {
  tierStrip.innerHTML = TIERS.map((t, idx) => {
    const active = idx === selectedTierIndex;
    return `
      <button
        type="button"
        data-idx="${idx}"
        class="tier-chip shrink-0 px-3.5 py-2.5 rounded-xl border text-left ${
          active
            ? "tier-chip-active text-white"
            : "bg-slate-950/60 border-white/10 text-slate-300 hover:border-emerald-400/40"
        }"
      >
        <div class="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider ${active ? "text-amber-300" : "text-emerald-400"}">
          <span>LVL ${t.level}</span>
          <span>•</span>
          <span>x${t.mult.toFixed(1)}</span>
        </div>
        <div class="text-xs font-bold mt-0.5 whitespace-nowrap">${t.name}</div>
      </button>
    `;
  }).join("");

  tierStrip.querySelectorAll("button").forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedTierIndex = Number(btn.dataset.idx);
      renderTierStrip();
      updatePreviewCard();
    });
  });
}

function updatePreviewCard() {
  const t = TIERS[selectedTierIndex];
  previewIcon.textContent = t.icon;
  previewLevelBadge.textContent = `Level ${t.level} of 10`;
  previewTierName.textContent = `${t.name} Tier`;
  previewEffectDesc.textContent = t.desc;
  previewMult.textContent = `x${t.mult.toFixed(1)}`;
  previewPts.textContent = t.bonus;
  previewPayout.textContent = `$${(1000 * t.mult).toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

renderTierStrip();
updatePreviewCard();

const canvas = document.getElementById("hero-canvas");
const shell = document.getElementById("hero-canvas-shell");
const bounceBadge = document.getElementById("hero-bounce-badge");

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x070e0b, 0.045);

const camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.1, 100);
camera.position.set(0.4, 3.8, 11.4);

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;

scene.add(new THREE.AmbientLight(0xd1fae5, 0.6));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
keyLight.position.set(4, 10, 7);
scene.add(keyLight);

const emeraldLight = new THREE.PointLight(0x34d399, 14, 22);
emeraldLight.position.set(-5, 3, 4);
scene.add(emeraldLight);

const goldLight = new THREE.PointLight(0xf59e0b, 16, 22);
goldLight.position.set(5, 5, 3);
scene.add(goldLight);

function makeCourtTex() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#08140f";
  ctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? "rgba(52,211,153,0.035)" : "rgba(0,0,0,0.18)";
    ctx.fillRect(0, y, 512, 15);
  }
  ctx.strokeStyle = "rgba(52,211,153,0.34)";
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 472, 472);
  ctx.strokeStyle = "rgba(245,185,66,0.4)";
  ctx.beginPath();
  ctx.arc(256, 256, 86, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(18, 12),
  new THREE.MeshStandardMaterial({ map: makeCourtTex(), roughness: 0.35, metalness: 0.25 })
);
floor.rotation.x = -Math.PI / 2;
scene.add(floor);

function makeBallTex() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#fbbf24");
  g.addColorStop(0.5, "#ea580c");
  g.addColorStop(1, "#c2410c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = "#18181b";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 128); ctx.lineTo(512, 128);
  ctx.moveTo(128, 0); ctx.lineTo(128, 256);
  ctx.moveTo(384, 0); ctx.lineTo(384, 256);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 128, 86, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const pedestals = [];
for (let i = 0; i < 10; i++) {
  const h = 0.4 + i * 0.31;
  const x = -4.05 + i * 0.9;
  const isGold = i >= 7;
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.7, h, 1.05),
    new THREE.MeshStandardMaterial({
      color: isGold ? 0x2c2008 : 0x0b261c,
      emissive: isGold ? 0xf59e0b : 0x10b981,
      emissiveIntensity: 0.22,
      roughness: 0.25,
      metalness: 0.55,
    })
  );
  mesh.position.set(x, h / 2, -0.4);
  scene.add(mesh);

  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(0.76, 0.06, 1.1),
    new THREE.MeshStandardMaterial({
      color: isGold ? 0xfbbf24 : 0x34d399,
      emissive: isGold ? 0xfbbf24 : 0x34d399,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    })
  );
  cap.position.set(x, h + 0.02, -0.4);
  scene.add(cap);
  pedestals.push({ mesh, cap, x, topY: h + 0.06 });
}

const ball = new THREE.Mesh(
  new THREE.SphereGeometry(0.62, 32, 32),
  new THREE.MeshStandardMaterial({
    map: makeBallTex(),
    emissive: 0xf59e0b,
    emissiveIntensity: 0.14,
    roughness: 0.38,
    metalness: 0.15,
  })
);
ball.position.set(0.1, 2.9, 1.2);
scene.add(ball);

const emberCount = 65;
const emberGeo = new THREE.BufferGeometry();
const emberPos = new Float32Array(emberCount * 3);
for (let i = 0; i < emberCount; i++) {
  emberPos[i * 3] = (Math.random() - 0.5) * 11;
  emberPos[i * 3 + 1] = Math.random() * 5.2;
  emberPos[i * 3 + 2] = (Math.random() - 0.5) * 6;
}
emberGeo.setAttribute("position", new THREE.BufferAttribute(emberPos, 3));
const embers = new THREE.Points(
  emberGeo,
  new THREE.PointsMaterial({ color: 0xfbbf24, size: 0.09, transparent: true, opacity: 0.78 })
);
scene.add(embers);

const bursts = [];
const burstGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);

function triggerHeroBounce() {
  bounceVel = 5.4;
  glowBoost = 1.0;
  bounceBadge.textContent = "BOOST BURST!";
  setTimeout(() => (bounceBadge.textContent = "READY"), 900);

  for (let i = 0; i < 28; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0xfbbf24 : 0x34d399,
      transparent: true,
      opacity: 1,
    });
    const m = new THREE.Mesh(burstGeo, mat);
    m.position.copy(ball.position);
    const angle = Math.random() * Math.PI * 2;
    const speed = 2.0 + Math.random() * 3.2;
    scene.add(m);
    bursts.push({
      mesh: m,
      mat,
      vel: new THREE.Vector3(Math.cos(angle) * speed, 1.5 + Math.random() * 3.2, Math.sin(angle) * speed),
      life: 1.0,
    });
  }
}

let bounceVel = 0;
let bounceOffsetY = 0;
let glowBoost = 0;
let mouseX = 0;
let mouseY = 0;

shell.addEventListener("click", triggerHeroBounce);
shell.addEventListener("mousemove", (e) => {
  const r = shell.getBoundingClientRect();
  mouseX = ((e.clientX - r.left) / r.width - 0.5) * 2;
  mouseY = ((e.clientY - r.top) / r.height - 0.5) * 2;
});

function resize() {
  const w = shell.clientWidth;
  const h = shell.clientHeight;
  if (!w || !h) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener("resize", resize);

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.getElapsedTime();

  bounceVel -= 14 * dt;
  bounceOffsetY += bounceVel * dt;
  if (bounceOffsetY < 0) {
    bounceOffsetY = 0;
    bounceVel = Math.abs(bounceVel) > 1.2 ? -bounceVel * 0.45 : 0;
  }

  ball.position.y = 2.75 + Math.sin(t * 2.1) * 0.28 + bounceOffsetY;
  ball.rotation.y += dt * 0.85;
  ball.rotation.x += dt * 0.35;

  if (glowBoost > 0) {
    glowBoost = Math.max(0, glowBoost - dt * 1.4);
    ball.material.emissiveIntensity = 0.14 + glowBoost * 0.65;
    pedestals.forEach((p) => (p.cap.material.emissiveIntensity = 1.0 + glowBoost * 1.8));
  }

  const arr = embers.geometry.attributes.position.array;
  for (let i = 0; i < emberCount; i++) {
    arr[i * 3 + 1] += dt * 0.42;
    if (arr[i * 3 + 1] > 5.4) arr[i * 3 + 1] = 0.1;
  }
  embers.geometry.attributes.position.needsUpdate = true;

  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.life -= dt * 1.2;
    if (b.life <= 0) {
      scene.remove(b.mesh);
      b.mat.dispose();
      bursts.splice(i, 1);
      continue;
    }
    b.vel.y -= 7.5 * dt;
    b.mesh.position.addScaledVector(b.vel, dt);
    b.mat.opacity = b.life;
  }

  camera.position.x += (0.4 + mouseX * 1.25 - camera.position.x) * dt * 3;
  camera.position.y += (3.8 - mouseY * 0.55 - camera.position.y) * dt * 3;
  camera.lookAt(0, 1.85, 0);

  renderer.render(scene, camera);
}

let heroStarted = false;
function startHero() {
  if (heroStarted) return;
  heroStarted = true;
  resize();
  animate();
}
window.addEventListener("load", startHero);
if (document.readyState !== "loading") startHero();
