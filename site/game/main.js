// LOLNBA 3D — M1 solo time trial. Three.js 0.170.0 pinned via import map in index.html.

import * as THREE from "three";
import { FinishFlairPanel } from "./shot/panel.js";
import { PLAYER, SIM } from "./shared/constants.js";
import { CHARACTERS, characterById } from "./shared/characters.js";
import { COURSE_RECORD_KEY, FINISH_Z, districtLabelAt, obstacleLabelAt, ROCKET_PLATFORM, obstacleState } from "./shared/course.js";
import { makePlayerState, stepPlayer, sanitiseInput } from "./shared/sim.js";
import { Arena } from "./arena.js";
import { buildHead } from "./heads.js";
import { makeRocketFlames, makeRocketRunway, presentRocketFlames } from "./graphics/rocket-visuals.js";
import { rocketRampRise } from "./shared/rocket-mode.js";
import { createHeadAssets } from "./graphics/head-assets.js";
import { Input } from "./input.js";
import { loadSteeringPreference, saveSteeringPreference } from "./steering.js";
import { PerfLogger } from "./perf.js";
import { makeRacePresentation, recordRacePresentationEvent, ribbonPose, deathPose, finishReelPlan } from "./presentation.js";

const $ = (s) => document.querySelector(s);
const canvas = $("#gl");

// ---------- renderer ----------
const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.shadowMap.enabled = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0b1326");
scene.fog = new THREE.Fog("#0b1326", 60, 170);

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 260);

// Lights: one hemisphere + one directional, no shadows (phone budget)
scene.add(new THREE.HemisphereLight("#9fc4ff", "#2a1d12", 0.9));
const sun = new THREE.DirectionalLight("#ffe7b8", 1.6); sun.position.set(-18, 40, -20); scene.add(sun);
const rim = new THREE.DirectionalLight("#65e6c1", 0.5); rim.position.set(20, 15, 40); scene.add(rim);

const arena = new Arena(scene);
const rocketRunway = makeRocketRunway(ROCKET_PLATFORM.platformHalf);
rocketRunway.visible = false;
scene.add(rocketRunway);

// ---------- player ----------
let selected = CHARACTERS[0];
let headMesh = null;
const rocketFlames = makeRocketFlames();
const attachHeadAsset = createHeadAssets({ THREE });
let p = makePlayerState(selected.id);
function spawnHead() {
  if (headMesh) scene.remove(headMesh);
  headMesh = buildHead(selected);
  headMesh.add(rocketFlames);
  scene.add(headMesh);
  void attachHeadAsset(selected.id, headMesh, (rig) => rig === headMesh);
}
spawnHead();

// ---------- HUD / overlay ----------
const ui = {
  app: $("#app"), wasted: $("#wasted"), wastedStatus: $("#wasted-status"),
  reel: $("#finish-reel"), reelTime: $("#reel-time"), reelLabel: $("#reel-time-label"), reelSkip: $("#reel-skip"),
  rocket: $("#rocket-mode"), rocketStatus: $("#rocket-status"),
  timer: $("#timer"), status: $("#status"), fill: $("#progress-fill"), obstacle: $("#obstacle-label"),
  overlay: $("#overlay"), kicker: $("#ov-kicker"), title: $("#ov-title"), copy: $("#ov-copy"),
  chars: $("#characters"), results: $("#results"), start: $("#btn-start"), perfBtn: $("#btn-perf"), perf: $("#perf"),
};
const finishFlair = new FinishFlairPanel($("#finish-flair"));
const steeringControl = $("#steering-mode");
steeringControl.value = loadSteeringPreference();
const input = new Input({ joystick: $("#joystick"), stick: $("#stick"), jump: $("#btn-jump"), dive: $("#btn-dive"), canvas, steeringControl, steeringMode: steeringControl.value, onRestart: () => restart() });
steeringControl.addEventListener("change", () => {
  steeringControl.value = saveSteeringPreference(steeringControl.value);
  input.setSteeringMode(steeringControl.value);
});
const perf = new PerfLogger(renderer, ui.perf);
ui.perfBtn.addEventListener("click", () => perf.toggle());

CHARACTERS.forEach((c, i) => {
  const b = document.createElement("button");
  b.type = "button"; b.className = "character" + (i === 0 ? " selected" : "");
  b.innerHTML = `<span class="avatar" style="background:${c.skin}">${c.name[0]}</span><b>${c.name}</b><small>#${c.number}</small>`;
  b.addEventListener("click", () => {
    selected = c;
    ui.chars.querySelectorAll(".character").forEach((n) => n.classList.remove("selected"));
    b.classList.add("selected");
    spawnHead();
  });
  ui.chars.append(b);
});

// ---------- race state ----------
let phase = "ready"; // ready | countdown | running | finished
let raceTime = 0;     // seconds since the start gun (negative during countdown)
let accumulator = 0;
let lastFrame = performance.now();
let shake = 0;
let presentation = makeRacePresentation();
let deathStage = "hidden";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let reelTimer = null;
let bestTime = null;
try { bestTime = Number(localStorage.getItem(COURSE_RECORD_KEY) || 0) || null; } catch {}

function formatTime(s) {
  const ms = Math.max(0, Math.round(s * 1000));
  const m = Math.floor(ms / 60000), sec = Math.floor(ms / 1000) % 60, cs = Math.floor((ms % 1000) / 10);
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}
function setStatus(t) { ui.status.textContent = t; }

function startRun() {
  clearFinishReel();
  finishFlair.clear();
  ui.wastedStatus.textContent = "";
  p = makePlayerState(selected.id);
  presentation = makeRacePresentation();
  raceTime = -3; accumulator = 0; phase = "countdown";
  ui.overlay.classList.add("hidden");
  ui.results.hidden = true; ui.chars.hidden = false;
  setStatus("3");
}
function restart() { if (phase !== "ready") startRun(); }

function finishRun(dnf = false) {
  phase = "finished";
  recordRacePresentationEvent(presentation, "finish", raceTime);
  setStatus(dnf ? "DNF" : "FINISHED");
  const t = dnf ? SIM.raceLimit : p.finishTime;
  const isBest = !dnf && (!bestTime || t < bestTime);
  if (isBest) { bestTime = t; try { localStorage.setItem(COURSE_RECORD_KEY, String(t)); } catch {} }
  ui.kicker.textContent = "RUN COMPLETE · SOLO TIME TRIAL";
  ui.title.textContent = dnf ? "Time ran out" : isBest ? "New best time!" : "Finish line!";
  ui.copy.textContent = `${selected.name} · ${p.hits} hits · ${p.falls} falls`;
  ui.chars.hidden = true;
  ui.results.hidden = dnf;
  ui.results.innerHTML = `<li>Your time <span>${formatTime(t)}</span></li><li>Best time <span>${formatTime(bestTime)}</span></li>`;
  ui.start.textContent = "RUN IT BACK →";
  const plan = finishReelPlan(t, dnf, reducedMotion.matches);
  if (plan) finishFlair.offer(selected);
  if (plan && typeof ui.reel.showModal === "function") {
    ui.reel.dataset.motion = plan.motion;
    ui.reelLabel.textContent = isBest ? "New best time" : "Official run time";
    ui.reelTime.textContent = formatTime(t);
    ui.reelSkip.textContent = plan.action;
    ui.reel.showModal();
    if (plan.dismissAfter !== null) reelTimer = window.setTimeout(revealResults, plan.dismissAfter);
  } else revealResults();
}

function clearFinishReel() {
  window.clearTimeout(reelTimer);
  reelTimer = null;
  if (ui.reel.open) ui.reel.close();
}

function revealResults() {
  clearFinishReel();
  ui.overlay.classList.remove("hidden");
  ui.start.focus();
}

// Preserve native Space activation for these focused buttons, rather than a race jump.
for (const button of [ui.reelSkip, ui.start]) button.addEventListener("keydown", (event) => {
  if (event.key === " ") event.stopPropagation();
});
ui.reelSkip.addEventListener("click", revealResults);
ui.reel.addEventListener("cancel", (event) => {
  event.preventDefault();
  revealResults();
});
reducedMotion.addEventListener("change", ({ matches }) => {
  if (!matches || !ui.reel.open) return;
  window.clearTimeout(reelTimer);
  reelTimer = null;
  ui.reel.dataset.motion = "still";
  ui.reelSkip.textContent = "View results";
});
ui.start.addEventListener("click", startRun);

// ---------- resize ----------
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  camera.fov = w < h ? 72 : 60; camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize); resize();

// ---------- camera ----------
const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3();
function updateCamera(dt, snap = false) {
  const behind = window.innerWidth < window.innerHeight ? 14 : 12;
  const up = window.innerWidth < window.innerHeight ? 9 : 7.5;
  camPos.set(p.x * 0.65, Math.max(p.y, 0) + up, p.z - behind);
  camTarget.set(p.x * 0.78, Math.max(p.y, 0) + 2.2, p.z + 15);
  if (snap) camera.position.copy(camPos);
  else camera.position.lerp(camPos, 1 - Math.pow(0.001, dt));
  if (shake > 0) { camera.position.x += (Math.random() - 0.5) * shake; camera.position.y += (Math.random() - 0.5) * shake; shake = Math.max(0, shake - dt * 1.4); }
  camera.lookAt(camTarget);
}

function renderRacePresentation() {
  const reduce = reducedMotion.matches;
  arena.presentCheckpoint(ribbonPose(presentation, raceTime, reduce));
  const visual = deathPose(presentation, raceTime, reduce);
  if (deathStage !== visual.phase) {
    deathStage = visual.phase;
    if (deathStage === "hidden") {
      delete ui.app.dataset.death;
      ui.wasted.hidden = true;
    } else {
      ui.app.dataset.death = deathStage;
      ui.wasted.hidden = false;
      if (deathStage === "falling") ui.wastedStatus.textContent = "Wasted. Resetting to safe court.";
      if (deathStage === "recovering") ui.wastedStatus.textContent = "Back on safe court.";
    }
  }
  if (!ui.wasted.hidden) ui.wasted.style.opacity = String(visual.opacity);
}

// ---------- main loop ----------
function frame(now) {
  requestAnimationFrame(frame);
  const dtMs = Math.min(100, now - lastFrame); lastFrame = now;
  const dt = dtMs / 1000;
  const inp = sanitiseInput(input.poll(dt));
  let snapCamera = false;

  if (phase === "countdown" || phase === "running") {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= SIM.dt && steps < SIM.maxSubSteps) {
      if (phase === "countdown") {
        raceTime += SIM.dt;
        if (raceTime >= 0) { raceTime = 0; phase = "running"; setStatus("GO!"); }
        else setStatus(String(Math.ceil(-raceTime)));
      } else {
        const events = stepPlayer(p, inp, raceTime);
        raceTime += SIM.dt;
        for (const e of events) {
          if (recordRacePresentationEvent(presentation, e, raceTime)) { snapCamera = true; shake = 0; }
          if (e.startsWith("hit:")) shake = reducedMotion.matches ? 0 : 0.5;
          if (e === "fall") shake = reducedMotion.matches ? 0 : 0.25;
          if (e === "finish") finishRun();
        }
        if (raceTime >= SIM.raceLimit && !p.finished) {
          p.finished = true;
          finishRun(true);
        }
      }
      accumulator -= SIM.dt; steps++;
      if (phase === "finished") { accumulator = 0; break; }
    }
    if (steps === SIM.maxSubSteps) accumulator = 0; // dropped frames: don't spiral
  }

  if (phase === "finished" && !ui.reel.open) finishFlair.step(dt);

  // obstacles animate from raceTime (frozen at 0 before the gun; visible so players can read the course)
  const worldTime = Math.max(0, raceTime);
  arena.update(worldTime, p.z);
  rocketRunway.visible = Math.abs(p.z - ROCKET_PLATFORM.z) < 150;
  const rocketDeck = rocketRunway.visible ? obstacleState(ROCKET_PLATFORM, worldTime).platform : null;
  if (rocketDeck) rocketRunway.position.y = rocketDeck.yOffset;

  // head pose
  const rise = p.grounded && rocketDeck && !rocketDeck.dropped && Math.abs(p.x) < ROCKET_PLATFORM.platformHalf
    ? rocketRampRise(p.z) : 0;
  headMesh.position.set(p.x, p.y + rise, p.z);
  headMesh.rotation.y = p.facing;
  const squash = p.dive > 0 ? 0.55 : p.stun > 0 ? 0.85 : 1;
  headMesh.scale.set(1 + (1 - squash) * 0.5, squash, 1 + (1 - squash) * 0.5);
  headMesh.rotation.x = p.dive > 0 ? 0.9 : 0;
  if (p.stun > 0) headMesh.rotation.z = Math.sin(now / 40) * 0.25; else headMesh.rotation.z = 0;

  updateCamera(dt, snapCamera);
  renderRacePresentation();

  const rocketTicks = phase === "running" ? p.rocketTicks : 0;
  presentRocketFlames(rocketFlames, rocketTicks, reducedMotion.matches);
  const rocketActive = rocketTicks > 0;
  if (ui.rocket.hidden === rocketActive) {
    ui.rocket.hidden = !rocketActive;
    ui.rocketStatus.textContent = rocketActive ? "Rocket Mode: speed boost." : "";
  }

  // HUD
  if (phase === "running") { ui.timer.textContent = formatTime(raceTime); setStatus(deathStage !== "hidden" ? "WASTED" : p.stun > 0 ? "OUCH" : p.falling ? "FALLING" : p.dive > 0 ? "DIVE" : "RACING"); }
  else if (phase === "finished") ui.timer.textContent = formatTime(p.finishTime ?? SIM.raceLimit);
  ui.fill.style.width = `${Math.min(100, (p.z / FINISH_Z) * 100).toFixed(1)}%`;
  ui.obstacle.textContent = obstacleLabelAt(p.z) || districtLabelAt(p.z);

  renderer.render(scene, camera);
  perf.tick(dtMs, now);
}
requestAnimationFrame(frame);

// Export a tiny debug hook for the M1 check script (read-only)
const debugProjection = new THREE.Vector3();
window.__LOLNBA = {
  get state() {
    // Project the rendered avatar's centre using the same camera as the frame.
    const screenX = (debugProjection.set(0, PLAYER.radius, 0).applyMatrix4(headMesh.matrixWorld).project(camera).x + 1) * canvas.clientWidth / 2;
    return { phase, raceTime, x: p.x, y: p.y, z: p.z, screenX, finished: p.finished, finishTime: p.finishTime,
      rocketTicks: p.rocketTicks, rocketFlameVisible: rocketFlames.visible,
      checkpointReached: p.checkpointReached, ribbonVisible: arena.checkpointRibbons.some(({ mesh }) => mesh.visible), deathStage };
  },
  renderer, SIM, version: "m1",
};
