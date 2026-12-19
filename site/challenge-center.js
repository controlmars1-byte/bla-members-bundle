import * as THREE from "three";

const TIERS = [
  { level: 1, name: "Rookie", mult: 1.2 },
  { level: 2, name: "Prospect", mult: 1.4 },
  { level: 3, name: "Rising Star", mult: 1.6 },
  { level: 4, name: "Starter", mult: 1.8 },
  { level: 5, name: "Sixth Man", mult: 2.0 },
  { level: 6, name: "All-Star", mult: 2.2 },
  { level: 7, name: "Franchise", mult: 2.4 },
  { level: 8, name: "Superstar", mult: 3.0 },
  { level: 9, name: "MVP", mult: 3.8 },
  { level: 10, name: "Legend", mult: 5.0 },
];

const DESIGN_LEADERS = [
  { rank: 1, name: "DunkMaster_99", badge: "🥇", level: 9, tier: "MVP", points: 32450, streak: "12W Streak", payout: "$5,740.00", color: "linear-gradient(135deg,#fbbf24,#ca8a04)" },
  { rank: 2, name: "CurryCooks", badge: "🥈", level: 8, tier: "Superstar", points: 28120, streak: "9W Streak", payout: "$3,250.00", color: "linear-gradient(135deg,#cbd5e1,#64748b)" },
  { rank: 3, name: "BallerPro_23", badge: "🥉", level: 7, tier: "Franchise", points: 25900, streak: "7W Streak", payout: "$2,180.00", color: "linear-gradient(135deg,#d97706,#9a3412)" },
  { rank: 4, name: "CourtGeneral", badge: "#4", level: 6, tier: "All-Star", points: 21800, streak: "6W Streak", payout: "$1,500.00", color: "linear-gradient(135deg,#34d399,#0f766e)" },
  { rank: 5, name: "HoopsKing_06", badge: "#5", level: 5, tier: "Sixth Man", points: 19420, streak: "5W Streak", payout: "$1,040.00", color: "linear-gradient(135deg,#10b981,#15803d)" },
];

let currentLevel = 1;
let isAnimating = false;
let isAutoPlaying = false;
let autoPlayTimer = null;
let balance = 7220;
let cameraShake = 0;
let signedIn = false;
let liveLeaders = DESIGN_LEADERS.slice();
let aiWatchingLevel = 1;

const canvas = document.getElementById("ladder-canvas");
const uiLevelText = document.getElementById("ui-level-text");
const uiTierName = document.getElementById("ui-tier-name");
const uiProgressPct = document.getElementById("ui-progress-pct");
const uiProgressBar = document.getElementById("ui-progress-bar");
const uiMultiplier = document.getElementById("ui-multiplier");
const uiPayout = document.getElementById("ui-payout");
const entryInput = document.getElementById("entry-input");
const btnClimb = document.getElementById("btn-climb");
const btnAutoplay = document.getElementById("btn-autoplay");
const btnReset = document.getElementById("btn-reset");
const hudLevelStatus = document.getElementById("hud-level-status");
const hudMainMult = document.getElementById("hud-main-mult");
const hudFpsTier = document.getElementById("hud-fps-tier");
const levelPopup = document.getElementById("level-popup");
const popupTitle = document.getElementById("popup-title");
const popupSub = document.getElementById("popup-sub");
const legendBanner = document.getElementById("legend-banner");
const stepPillsEl = document.getElementById("step-pills");
const leaderboardBody = document.getElementById("leaderboard-body");

function tierFor(level) {
  return TIERS[Math.max(1, Math.min(10, level)) - 1];
}

function placeArena(tab) {
  const arena = document.getElementById("ladder-arena");
  const slot = document.getElementById(tab === "leaderboard" ? "leaderboard-arena-slot" : "ladder-arena-slot");
  if (arena && slot && arena.parentElement !== slot) slot.appendChild(arena);
}

function setTab(tab) {
  const next = tab === "leaderboard" ? "leaderboard" : "ladder";
  document.querySelectorAll("[data-cc-tab]").forEach((btn) => {
    const on = btn.dataset.ccTab === next;
    btn.setAttribute("aria-selected", on ? "true" : "false");
  });
  document.getElementById("panel-ladder").hidden = next !== "ladder";
  document.getElementById("panel-leaderboard").hidden = next !== "leaderboard";
  placeArena(next);
  const hash = next === "leaderboard" ? "#leaderboard" : "";
  if ((location.hash || "") !== hash) history.replaceState(null, "", "/challenge-center" + hash);
  requestAnimationFrame(() => resizeRenderer());
}

function applyAccess(isMember) {
  signedIn = !!isMember;
  document.querySelectorAll("[data-member-only]").forEach((el) => { el.hidden = !signedIn; });
  document.querySelectorAll("[data-guest-only]").forEach((el) => { el.hidden = signedIn; });
}

function renderAiWatching() {
  document.querySelectorAll("[data-ai-level]").forEach((el) => {
    el.textContent = String(aiWatchingLevel);
  });
}

function createBasketballTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, "#f59e0b");
  grad.addColorStop(0.5, "#ea580c");
  grad.addColorStop(1, "#c2410c");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 256);
  ctx.fillStyle = "rgba(0,0,0,0.08)";
  for (let i = 0; i < 1800; i++) ctx.fillRect(Math.random() * 512, Math.random() * 256, 2, 2);
  ctx.strokeStyle = "#18181b";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(0, 128);
  ctx.lineTo(512, 128);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 256);
  ctx.moveTo(384, 0);
  ctx.lineTo(384, 256);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 128, 86, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(512, 128, 86, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 128, 86, 0, Math.PI * 2);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createCourtTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#091510";
  ctx.fillRect(0, 0, 1024, 512);
  for (let y = 0; y < 512; y += 16) {
    ctx.fillStyle = y % 32 === 0 ? "rgba(52, 211, 153, 0.03)" : "rgba(0, 0, 0, 0.16)";
    ctx.fillRect(0, y, 1024, 15);
  }
  ctx.strokeStyle = "rgba(52, 211, 153, 0.35)";
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 24, 976, 464);
  ctx.beginPath();
  ctx.moveTo(512, 24);
  ctx.lineTo(512, 488);
  ctx.stroke();
  ctx.strokeStyle = "rgba(245, 185, 66, 0.42)";
  ctx.beginPath();
  ctx.arc(512, 256, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = "rgba(52, 211, 153, 0.32)";
  ctx.beginPath();
  ctx.arc(930, 256, 175, Math.PI * 0.52, Math.PI * 1.48);
  ctx.stroke();
  ctx.strokeStyle = "rgba(245, 185, 66, 0.35)";
  ctx.strokeRect(790, 186, 210, 140);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x08100d, 0.032);
const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 100);
const baseCamPos = new THREE.Vector3(0.5, 4.4, 13.8);
camera.position.copy(baseCamPos);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;

scene.add(new THREE.AmbientLight(0xd1fae5, 0.55));
const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
keyLight.position.set(4, 12, 8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
scene.add(keyLight);
const emeraldRim = new THREE.PointLight(0x34d399, 14, 24);
emeraldRim.position.set(-7, 4, 4);
scene.add(emeraldRim);
const goldRim = new THREE.PointLight(0xf5b942, 16, 24);
goldRim.position.set(7.5, 6.5, 3);
scene.add(goldRim);
const legendSpot = new THREE.SpotLight(0xfde047, 0, 26, Math.PI / 6, 0.5, 1);
legendSpot.position.set(5.5, 11, 4);
scene.add(legendSpot);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(26, 13),
  new THREE.MeshStandardMaterial({ map: createCourtTexture(), roughness: 0.36, metalness: 0.25 })
);
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

const pedestals = [];
const startX = -5.6;
const stepSpacing = 1.15;
for (let i = 0; i < 10; i++) {
  const level = i + 1;
  const height = 0.55 + i * 0.44;
  const x = startX + i * stepSpacing;
  const isGoldTier = level >= 8;
  const mat = new THREE.MeshPhysicalMaterial({
    color: isGoldTier ? 0x2c220a : 0x0b261d,
    roughness: 0.22,
    metalness: 0.45,
    transmission: 0.18,
    transparent: true,
    opacity: 0.92,
    emissive: isGoldTier ? 0xf5b942 : 0x34d399,
    emissiveIntensity: i === 0 ? 0.55 : 0.08,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.92, height, 1.35), mat);
  mesh.position.set(x, height / 2, 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);
  const capMat = new THREE.MeshStandardMaterial({
    color: isGoldTier ? 0xf5b942 : 0x34d399,
    emissive: isGoldTier ? 0xf5b942 : 0x34d399,
    emissiveIntensity: i === 0 ? 1.5 : 0.18,
    roughness: 0.2,
    metalness: 0.7,
  });
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.07, 1.41), capMat);
  cap.position.set(x, height + 0.02, 0);
  scene.add(cap);
  pedestals.push({ level, x, topY: height + 0.06, mesh, mat, cap, capMat, pulse: 0 });
}

const hoopGroup = new THREE.Group();
const hoopX = pedestals[9].x + 2.05;
const hoopY = pedestals[9].topY + 1.55;
const pole = new THREE.Mesh(
  new THREE.CylinderGeometry(0.09, 0.12, hoopY + 1.4, 16),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.25 })
);
pole.position.set(hoopX + 0.95, (hoopY + 1.4) / 2, 0);
hoopGroup.add(pole);
const arm = new THREE.Mesh(
  new THREE.BoxGeometry(0.95, 0.12, 0.14),
  new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.8, roughness: 0.3 })
);
arm.position.set(hoopX + 0.5, hoopY + 0.5, 0);
hoopGroup.add(arm);
const backboard = new THREE.Mesh(
  new THREE.BoxGeometry(0.08, 1.35, 2.05),
  new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.1 })
);
backboard.position.set(hoopX + 0.05, hoopY + 0.55, 0);
hoopGroup.add(backboard);
const bbEdges = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(0.09, 1.36, 2.06)),
  new THREE.LineBasicMaterial({ color: 0xf5b942 })
);
bbEdges.position.copy(backboard.position);
hoopGroup.add(bbEdges);
const rim = new THREE.Mesh(
  new THREE.TorusGeometry(0.42, 0.04, 16, 36),
  new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.45, metalness: 0.7, roughness: 0.2 })
);
rim.rotation.x = Math.PI / 2;
rim.position.set(hoopX - 0.45, hoopY, 0);
hoopGroup.add(rim);
const net = new THREE.Mesh(
  new THREE.CylinderGeometry(0.4, 0.24, 0.72, 12, 4, true),
  new THREE.MeshBasicMaterial({ color: 0xf8fafc, wireframe: true, transparent: true, opacity: 0.55 })
);
net.position.set(hoopX - 0.45, hoopY - 0.36, 0);
hoopGroup.add(net);
scene.add(hoopGroup);

const trophyGroup = new THREE.Group();
const goldMat = new THREE.MeshStandardMaterial({
  color: 0xf5b942, emissive: 0xb45309, emissiveIntensity: 0.35, metalness: 0.92, roughness: 0.14,
});
const tBase = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.22, 0.65), new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.7, roughness: 0.3 }));
const tStem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, 0.48, 16), goldMat);
tStem.position.y = 0.35;
const tCup = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.16, 0.48, 20), goldMat);
tCup.position.y = 0.78;
const tBall = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 24), goldMat);
tBall.position.y = 1.18;
trophyGroup.add(tBase, tStem, tCup, tBall);
trophyGroup.position.set(pedestals[9].x, pedestals[9].topY - 0.8, 0);
trophyGroup.scale.set(0.001, 0.001, 0.001);
scene.add(trophyGroup);
let trophyTargetScale = 0.001;

const ballRadius = 0.38;
const ballMat = new THREE.MeshStandardMaterial({
  map: createBasketballTexture(), roughness: 0.42, metalness: 0.12, emissive: 0xf59e0b, emissiveIntensity: 0.06,
});
const ball = new THREE.Mesh(new THREE.SphereGeometry(ballRadius, 32, 32), ballMat);
ball.castShadow = true;
ball.position.set(pedestals[0].x, pedestals[0].topY + ballRadius, 0);
scene.add(ball);

const particles = [];
const shockwaves = [];
const beams = [];
const particleGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);

function spawnParticles(pos, count, colors, speed = 4.2, gravity = 8.5) {
  for (let i = 0; i < count; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 1 });
    const mesh = new THREE.Mesh(particleGeo, mat);
    mesh.position.copy(pos);
    const angle = Math.random() * Math.PI * 2;
    const mag = (0.35 + Math.random() * 0.9) * speed;
    const vel = new THREE.Vector3(Math.cos(angle) * mag, (0.6 + Math.random() * 1.1) * speed, Math.sin(angle) * mag);
    scene.add(mesh);
    particles.push({ mesh, mat, vel, gravity, life: 1.0, decay: 0.65 + Math.random() * 0.55 });
  }
}
function spawnTrailSpark(pos, color = 0xf5b942) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 });
  const mesh = new THREE.Mesh(particleGeo, mat);
  mesh.position.set(pos.x + (Math.random() - 0.5) * 0.25, pos.y + (Math.random() - 0.5) * 0.25, pos.z + (Math.random() - 0.5) * 0.25);
  mesh.scale.setScalar(0.75);
  scene.add(mesh);
  particles.push({
    mesh, mat,
    vel: new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.5 + Math.random() * 0.6, (Math.random() - 0.5) * 0.6),
    gravity: 0.8, life: 0.65, decay: 1.7,
  });
}
function spawnShockwave(x, y, color = 0x34d399) {
  const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.28, 0.44, 32), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y + 0.04, 0);
  scene.add(mesh);
  shockwaves.push({ mesh, mat, life: 1.0 });
}
function spawnLightBeam(x, y, color = 0xf5b942) {
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.62, 10, 20, 1, true), mat);
  mesh.position.set(x, y + 5, 0);
  scene.add(mesh);
  beams.push({ mesh, mat, life: 1.0 });
}

let activeJump = null;
let swishShot = null;

function triggerLevelEffects(level, p) {
  const impactPos = new THREE.Vector3(p.x, p.topY + 0.15, 0);
  p.pulse = 1.0;
  if (level <= 3) {
    spawnShockwave(p.x, p.topY, 0x34d399);
    spawnParticles(impactPos, 18, [0x34d399, 0xa7f3d0], 2.8);
    ballMat.emissiveIntensity = 0.08;
  } else if (level <= 6) {
    spawnShockwave(p.x, p.topY, 0xf5b942);
    spawnParticles(impactPos, 34, [0xf5b942, 0x34d399, 0xfef08a], 3.8);
    ballMat.emissiveIntensity = 0.25;
  } else if (level <= 9) {
    cameraShake = 0.22;
    spawnShockwave(p.x, p.topY, 0xf5b942);
    spawnLightBeam(p.x, p.topY, level === 9 ? 0xfde047 : 0xf5b942);
    spawnParticles(impactPos, 52, [0xfde047, 0xf5b942, 0x34d399, 0xffffff], 4.8);
    ballMat.emissiveIntensity = 0.48;
  } else {
    cameraShake = 0.35;
    spawnLightBeam(p.x, p.topY, 0xfde047);
    spawnShockwave(p.x, p.topY, 0xfde047);
    spawnParticles(impactPos, 70, [0xfde047, 0xf5b942, 0x34d399, 0xffffff], 5.6);
    ballMat.emissiveIntensity = 0.65;
    legendSpot.intensity = 45;
    trophyTargetScale = 1.05;
    legendBanner.hidden = false;
    swishShot = {
      t: 0, duration: 0.95,
      start: new THREE.Vector3(p.x, p.topY + ballRadius, 0),
      target: new THREE.Vector3(hoopX - 0.45, hoopY - 0.15, 0),
      arcHeight: 3.1, scored: false,
    };
  }
}

function showLevelPopup(level) {
  const tier = TIERS[level - 1];
  popupTitle.textContent = level === 10 ? "LEVEL 10 LEGEND!" : `LEVEL ${level} REACHED!`;
  popupSub.textContent = `${tier.name.toUpperCase()} • +${tier.mult.toFixed(1)}x STREAK MULTIPLIER`;
  levelPopup.classList.remove("level-pop");
  void levelPopup.offsetWidth;
  levelPopup.classList.add("level-pop");
}

function climbToLevel(targetLevel) {
  if (targetLevel < 1 || targetLevel > 10 || isAnimating) return;
  if (targetLevel === currentLevel) return;
  const fromPed = pedestals[currentLevel - 1];
  const toPed = pedestals[targetLevel - 1];
  isAnimating = true;
  updateButtons();
  activeJump = {
    t: 0, duration: 0.62,
    from: new THREE.Vector3(fromPed.x, fromPed.topY + ballRadius, 0),
    to: new THREE.Vector3(toPed.x, toPed.topY + ballRadius, 0),
    arcHeight: Math.max(2.0, Math.abs(toPed.topY - fromPed.topY) + 1.8),
    targetLevel,
  };
}

function resetLadder() {
  stopAutoPlay();
  currentLevel = 1;
  isAnimating = false;
  activeJump = null;
  swishShot = null;
  trophyTargetScale = 0.001;
  legendSpot.intensity = 0;
  ballMat.emissiveIntensity = 0.06;
  ball.position.set(pedestals[0].x, pedestals[0].topY + ballRadius, 0);
  ball.scale.set(1, 1, 1);
  legendBanner.hidden = true;
  updatePedestalStates();
  updateUI();
  updateButtons();
}

function stopAutoPlay() {
  isAutoPlaying = false;
  if (autoPlayTimer) {
    clearTimeout(autoPlayTimer);
    autoPlayTimer = null;
  }
  btnAutoplay.textContent = "AUTO-PLAY 1 → 10";
}

function startAutoPlay() {
  if (isAutoPlaying) {
    stopAutoPlay();
    return;
  }
  if (currentLevel >= 10) resetLadder();
  isAutoPlaying = true;
  btnAutoplay.textContent = "STOP AUTO";
  const stepNext = () => {
    if (!isAutoPlaying || currentLevel >= 10) {
      stopAutoPlay();
      return;
    }
    climbToLevel(currentLevel + 1);
    autoPlayTimer = setTimeout(stepNext, 980);
  };
  stepNext();
}

function updatePedestalStates() {
  pedestals.forEach((p) => {
    const active = p.level <= currentLevel;
    const isCurrent = p.level === currentLevel;
    p.mat.emissiveIntensity = isCurrent ? 0.65 : active ? 0.25 : 0.06;
    p.capMat.emissiveIntensity = isCurrent ? 2.0 : active ? 0.85 : 0.14;
  });
}

function renderStepPills() {
  stepPillsEl.innerHTML = TIERS.map((t) => {
    const cls = t.level === currentLevel ? "is-current" : t.level < currentLevel ? "is-reached" : "";
    return `<button type="button" data-level="${t.level}" class="step-pill ${cls}">${t.level}. ${t.name}</button>`;
  }).join("");
  stepPillsEl.querySelectorAll(".step-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      stopAutoPlay();
      climbToLevel(Number(btn.dataset.level));
    });
  });
}

function renderLeaderboard() {
  leaderboardBody.innerHTML = liveLeaders.map((row) => {
    const isMatch = row.level === currentLevel || (currentLevel === 10 && row.rank === 1);
    return `<tr class="${isMatch ? "row-highlight" : ""}">
      <td style="font-weight:800;color:${row.rank <= 3 ? "#fcd34d" : "#34d399"}">${row.badge}</td>
      <td>
        <div class="player-cell">
          <div class="player-avatar" style="background:${row.color}">${String(row.name).slice(0, 2).toUpperCase()}</div>
          <span style="font-weight:800;color:#fff">${row.name}</span>
          ${isMatch ? '<span class="active-tier">Active Tier</span>' : ""}
        </div>
      </td>
      <td style="color:#e2e8f0;font-weight:600">Level ${row.level} — ${row.tier}</td>
      <td style="font-weight:800;color:#fff">${Number(row.points || 0).toLocaleString()} pts</td>
      <td style="font-weight:700;color:#fcd34d">${row.streak}</td>
      <td style="font-weight:900;color:#34d399;text-align:right">${row.payout}</td>
    </tr>`;
  }).join("");
}

function updateUI() {
  const tier = TIERS[currentLevel - 1];
  const entry = Math.max(0, Number(entryInput && entryInput.value) || 0);
  const payout = entry * tier.mult;
  uiLevelText.textContent = `Level ${currentLevel} / 10`;
  uiTierName.textContent = tier.name;
  uiProgressPct.textContent = `${currentLevel * 10}%`;
  uiProgressBar.style.width = `${currentLevel * 10}%`;
  if (uiMultiplier) uiMultiplier.textContent = `x${tier.mult.toFixed(1)}`;
  if (uiPayout) uiPayout.textContent = `$${payout.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  hudLevelStatus.textContent = `LEVEL ${currentLevel} • ${tier.name.toUpperCase()}`;
  hudMainMult.textContent = `+${tier.mult.toFixed(1)}x`;
  hudFpsTier.textContent = `Tier ${currentLevel} • ${tier.name}`;
  renderStepPills();
  renderLeaderboard();
}

function updateButtons() {
  if (currentLevel >= 10) {
    btnClimb.textContent = "LEGEND UNLOCKED 🏆";
    btnClimb.disabled = true;
  } else {
    btnClimb.textContent = isAnimating ? "CLIMBING..." : `CLIMB TO LEVEL ${currentLevel + 1}`;
    btnClimb.disabled = isAnimating;
  }
}

btnClimb.addEventListener("click", () => {
  stopAutoPlay();
  if (currentLevel < 10) climbToLevel(currentLevel + 1);
});
btnAutoplay.addEventListener("click", startAutoPlay);
btnReset.addEventListener("click", resetLadder);
if (entryInput) entryInput.addEventListener("input", updateUI);
document.querySelectorAll(".quick-mult").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!signedIn) {
      location.assign("/sign-in");
      return;
    }
    const m = btn.dataset.mult;
    if (m === "max") entryInput.value = balance;
    else entryInput.value = Math.min(balance, Math.round((Number(entryInput.value) || 1000) * Number(m)));
    updateUI();
  });
});
document.querySelectorAll("[data-member-action]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!signedIn) location.assign("/sign-in");
  });
});
document.querySelectorAll("[data-cc-tab]").forEach((btn) => {
  btn.addEventListener("click", () => setTab(btn.dataset.ccTab));
});

let mouseX = 0;
let mouseY = 0;
canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
  mouseY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
});

function resizeRenderer() {
  const parent = canvas.parentElement;
  const w = parent.clientWidth;
  const h = parent.clientHeight;
  if (w === 0 || h === 0) return;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}
window.addEventListener("resize", resizeRenderer);

const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.getElapsedTime();

  if (activeJump) {
    activeJump.t += dt / activeJump.duration;
    const p = Math.min(activeJump.t, 1);
    const pos = new THREE.Vector3().lerpVectors(activeJump.from, activeJump.to, p);
    pos.y += Math.sin(p * Math.PI) * activeJump.arcHeight;
    ball.position.copy(pos);
    ball.rotation.z -= dt * 9.5;
    ball.rotation.x += dt * 2.5;
    if (activeJump.targetLevel >= 4 && Math.random() < 0.72) {
      spawnTrailSpark(ball.position, activeJump.targetLevel >= 7 ? 0xfde047 : 0x34d399);
    }
    if (p >= 1) {
      currentLevel = activeJump.targetLevel;
      activeJump = null;
      isAnimating = false;
      ball.scale.set(1.22, 0.78, 1.22);
      updatePedestalStates();
      updateUI();
      updateButtons();
      triggerLevelEffects(currentLevel, pedestals[currentLevel - 1]);
      showLevelPopup(currentLevel);
    }
  } else if (swishShot) {
    swishShot.t += dt / swishShot.duration;
    const p = Math.min(swishShot.t, 1);
    const pos = new THREE.Vector3().lerpVectors(swishShot.start, swishShot.target, p);
    pos.y += Math.sin(p * Math.PI) * swishShot.arcHeight;
    ball.position.copy(pos);
    ball.rotation.z -= dt * 11;
    if (Math.random() < 0.85) spawnTrailSpark(ball.position, 0xfde047);
    if (p >= 1 && !swishShot.scored) {
      swishShot.scored = true;
      spawnParticles(swishShot.target, 85, [0xfde047, 0xf5b942, 0x34d399, 0xffffff], 6.0);
      spawnShockwave(swishShot.target.x, swishShot.target.y, 0xfde047);
      net.scale.set(1.18, 0.85, 1.18);
      swishShot = null;
    }
  } else {
    ball.scale.lerp(new THREE.Vector3(1, 1, 1), dt * 9);
    if (currentLevel < 10) {
      const p = pedestals[currentLevel - 1];
      ball.position.y = p.topY + ballRadius + Math.abs(Math.sin(elapsed * 2.6)) * 0.14;
    }
  }

  net.scale.lerp(new THREE.Vector3(1, 1, 1), dt * 6);
  trophyGroup.scale.lerp(new THREE.Vector3(trophyTargetScale, trophyTargetScale, trophyTargetScale), dt * 4.5);
  trophyGroup.rotation.y += dt * 1.1;
  pedestals.forEach((p) => {
    if (p.pulse > 0) {
      p.pulse = Math.max(0, p.pulse - dt * 1.8);
      p.capMat.emissiveIntensity = 1.2 + p.pulse * 2.5;
    }
  });

  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt * pt.decay;
    if (pt.life <= 0) {
      scene.remove(pt.mesh);
      pt.mat.dispose();
      particles.splice(i, 1);
      continue;
    }
    pt.vel.y -= pt.gravity * dt;
    pt.mesh.position.addScaledVector(pt.vel, dt);
    pt.mesh.rotation.x += dt * 6;
    pt.mesh.rotation.y += dt * 5;
    pt.mat.opacity = pt.life;
  }
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.life -= dt * 1.65;
    if (sw.life <= 0) {
      scene.remove(sw.mesh);
      sw.mesh.geometry.dispose();
      sw.mat.dispose();
      shockwaves.splice(i, 1);
      continue;
    }
    const scale = 1 + (1 - sw.life) * 3.8;
    sw.mesh.scale.set(scale, scale, 1);
    sw.mat.opacity = sw.life;
  }
  for (let i = beams.length - 1; i >= 0; i--) {
    const bm = beams[i];
    bm.life -= dt * 0.85;
    if (bm.life <= 0) {
      scene.remove(bm.mesh);
      bm.mesh.geometry.dispose();
      bm.mat.dispose();
      beams.splice(i, 1);
      continue;
    }
    bm.mat.opacity = bm.life * 0.35;
  }

  const focusX = ball.position.x * 0.25 + mouseX * 1.15;
  const focusY = baseCamPos.y + Math.max(0, (currentLevel - 4) * 0.12) - mouseY * 0.55;
  const shakeX = (Math.random() - 0.5) * cameraShake;
  const shakeY = (Math.random() - 0.5) * cameraShake;
  cameraShake = Math.max(0, cameraShake - dt * 1.2);
  camera.position.x += (focusX - camera.position.x) * dt * 3.5 + shakeX;
  camera.position.y += (focusY - camera.position.y) * dt * 3.5 + shakeY;
  camera.lookAt(ball.position.x * 0.22 + 0.4, 2.2 + (currentLevel - 1) * 0.12, 0);
  renderer.render(scene, camera);
}

function mergeLiveLeaders(data) {
  const rows = DESIGN_LEADERS.map((row) => ({ ...row }));
  const boards = Array.isArray(data && data.leaderboards) ? data.leaderboards : [];
  const members = boards.find((board) => board.id === "members");
  const extras = Array.isArray(members && members.rows) ? members.rows : [];
  extras.forEach((row, i) => {
    const level = Math.max(1, Math.min(10, Number(row.level) || 1));
    const tier = tierFor(level);
    rows.push({
      rank: rows.length + 1,
      name: row.name || "Member",
      badge: `#${rows.length + 1}`,
      level,
      tier: tier.name,
      points: 12000 - i * 350,
      streak: `${Math.max(1, level - 1)}W Streak`,
      payout: `$${(420 + level * 80).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      color: "linear-gradient(135deg,#34d399,#0f766e)",
    });
  });
  if (signedIn && data && data.aiWatching) {
    aiWatchingLevel = Number(data.aiWatching.level) || 1;
  }
  rows.sort((a, b) => b.level - a.level || a.rank - b.rank);
  rows.forEach((row, idx) => {
    row.rank = idx + 1;
    row.badge = idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `#${idx + 1}`;
  });
  liveLeaders = rows;
  renderAiWatching();
  renderLeaderboard();
}

async function bootLiveData() {
  try {
    const session = await fetch("/api/session", { credentials: "same-origin" });
    applyAccess(session.ok);
  } catch (e) {
    applyAccess(false);
  }
  try {
    const res = await fetch("/api/public/challenge", { credentials: "same-origin" });
    if (res.ok) mergeLiveLeaders(await res.json());
    else {
      renderAiWatching();
      renderLeaderboard();
    }
  } catch (e) {
    renderAiWatching();
    renderLeaderboard();
  }
}

function boot() {
  const tab = /leaderboard/i.test(location.hash || "") ? "leaderboard" : "ladder";
  setTab(tab);
  resizeRenderer();
  updatePedestalStates();
  updateUI();
  updateButtons();
  applyAccess(false);
  bootLiveData();
  animate();
}

if (document.readyState === "loading") window.addEventListener("load", boot);
else boot();
