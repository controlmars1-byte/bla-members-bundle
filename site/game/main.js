// LOLNBA 3D — M1 solo time trial. Three.js 0.170.0 pinned via import map in index.html.

import * as THREE from "three";
import { createCountdownPresenter } from "./shared/race-countdown.js";
import { makeRaceAudio, pickRaceCue } from "./graphics/race-audio.js";
import { SPRING_SHORTCUT_TICKS } from "./shared/spring-shortcut.js";
import { PLAYER, SIM } from "./shared/constants.js";
import { CHARACTERS, characterById } from "./shared/characters.js";
import { COURSE_RECORD_KEY, FINISH_Z, districtLabelAt, obstacleLabelAt, ROCKET_PLATFORM, obstacleState } from "./shared/course.js";
import { makePlayerState, stepPlayer, sanitiseInput } from "./shared/sim.js";
import { Arena } from "./arena.js";
import { makeGlide, makePacer, makeSharpness, trail, writer } from "./smooth.js";
import { aimCamera, bendPoint } from "./graphics/loop-track.js";
import { makeLoopMap } from "./graphics/loop-map.js";
import { buildHead } from "./heads.js";
import { makeRocketFlames, makeRocketRunway, presentRocketFlames } from "./graphics/rocket-visuals.js";
import { rocketRampRise } from "./shared/rocket-mode.js";
import { createHeadAssets } from "./graphics/head-assets.js";
import { Input } from "./input.js";
import { makeGhostPractice } from "./ghost-practice.js";
import { loadSteeringPreference, saveSteeringPreference } from "./steering.js";
import { PerfLogger } from "./perf.js";
import { makeRacePresentation, recordRacePresentationEvent, ribbonPose, deathPose } from "./presentation.js";

import { purpleReleaseIsOpen } from "./shared/purple-bank.js";

const $ = (s) => document.querySelector(s);
const canvas = $("#gl");

// ---------- renderer ----------
const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: "high-performance" });
const sharp = makeSharpness({ top: Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2), apply: (v) => renderer.setPixelRatio(v) });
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
const glide = makeGlide(), pacer = makePacer(); glide.reset(p);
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
  app: $("#app"), benched: $("#benched"), benchedStatus: $("#benched-status"),
  rocket: $("#rocket-mode"), rocketStatus: $("#rocket-status"),
  timer: $("#timer"), status: $("#status"), fill: $("#progress-fill"), obstacle: $("#obstacle-label"),
  overlay: $("#overlay"), kicker: $("#ov-kicker"), title: $("#ov-title"), copy: $("#ov-copy"),
  chars: $("#characters"), results: $("#results"), start: $("#btn-start"), perfBtn: $("#btn-perf"), perf: $("#perf"),
};
const showOnMap = makeLoopMap($("#hud"));
const raceAudio = makeRaceAudio();
const countdown = createCountdownPresenter($("#race-countdown"), () => raceAudio.play("go"));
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
let bestTime = null;
try { bestTime = Number(localStorage.getItem(COURSE_RECORD_KEY) || 0) || null; } catch {}

function formatTime(s) {
  const ms = Math.max(0, Math.round(s * 1000));
  const m = Math.floor(ms / 60000), sec = Math.floor(ms / 1000) % 60, cs = Math.floor((ms % 1000) / 10);
  return `${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}
const put = writer();
function setStatus(t) { put(ui.status, t); }
const ghostPractice = makeGhostPractice({ THREE, scene, settings: steeringControl.closest(".control-settings"), formatTime });

function startRun() {
  raceAudio.unlock(); countdown.reset();
  p = makePlayerState(selected.id, ghostPractice.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]); glide.reset(p);
  ghostPractice.begin(p);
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
  const practice = ghostPractice.finish(Math.round(raceTime / SIM.dt), p, dnf);
  const isBest = practice ? practice.isBest : !dnf && (!bestTime || t < bestTime);
  if (isBest && !practice) { bestTime = t; try { localStorage.setItem(COURSE_RECORD_KEY, String(t)); } catch {} }
  ui.kicker.textContent = practice ? "RUN COMPLETE · GHOST PRACTICE" : "RUN COMPLETE · SOLO TIME TRIAL";
  ui.title.textContent = dnf ? "Time ran out" : isBest ? "New best time!" : "Finish line!";
  ui.copy.textContent = `${selected.name} · ${p.hits} hits · ${p.falls} falls`;
  ui.chars.hidden = true;
  ui.results.hidden = dnf;
  const shownBest = practice ? practice.time : bestTime;
  ui.results.innerHTML = `<li>Your time <span>${formatTime(t)}</span></li><li>${practice ? "Local ghost best" : "Best time"} <span>${shownBest == null ? "—" : formatTime(shownBest)}</span></li>`;
  ui.start.textContent = "RUN IT BACK →";
  ui.overlay.classList.remove("hidden");
}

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
// `rig` is where the camera sits on the straight court; aimCamera then puts it on the loop.
const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3(), camWas = new THREE.Vector3(), rig = new THREE.Vector3(), jolt = new THREE.Vector3();
function updateCamera(dt, snap = false) {
  const behind = window.innerWidth < window.innerHeight ? 14 : 12;
  const up = window.innerWidth < window.innerHeight ? 9 : 7.5;
  const me = glide.shown;
  camWas.copy(camPos);
  camPos.set(me.x * 0.65, Math.max(me.y, 0) + up, me.z - behind);
  camTarget.set(me.x * 0.78, Math.max(me.y, 0) + 2.2, me.z + 15);
  if (snap) rig.copy(camPos);
  else trail(rig, camWas, camPos, dt);
  jolt.set(0, 0, 0);
  if (shake > 0) { jolt.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0); shake = Math.max(0, shake - dt * 1.4); }
  rig.add(jolt);
  aimCamera(camera, rig, camTarget, reducedMotion.matches ? 0 : 7);
}

function renderRacePresentation() {
  const reduce = reducedMotion.matches;
  arena.presentCheckpoint(ribbonPose(presentation, raceTime, reduce));
  const visual = deathPose(presentation, raceTime, reduce);
  if (deathStage !== visual.phase) {
    deathStage = visual.phase;
    if (deathStage === "hidden") {
      delete ui.app.dataset.death;
      ui.benched.hidden = true;
      ui.benchedStatus.textContent = "";
    } else {
      ui.app.dataset.death = deathStage;
      ui.benched.hidden = false;
      ui.benchedStatus.textContent = deathStage === "falling" ? "Benched. Resetting on safe court." : "Back on court.";
    }
  }
  if (!ui.benched.hidden) ui.benched.style.opacity = String(visual.opacity);
}

// ---------- main loop ----------
let hudAt = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (!pacer.due(now, phase !== "ready" && phase !== "finished")) return;
  if (phase === "running" && !document.hidden) sharp.sample(now - lastFrame, Math.max(1000 / 60, pacer.refresh));
  const dtMs = Math.min(100, now - lastFrame); lastFrame = now;
  const dt = dtMs / 1000;
  const inp = sanitiseInput(input.poll(dt));
  let snapCamera = false;
  const frameAudioEvents = [];

  if (phase === "countdown" || phase === "running") {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= SIM.dt && steps < SIM.maxSubSteps) {
      if (phase === "countdown") {
        raceTime += SIM.dt;
        if (raceTime >= 0) { raceTime = 0; phase = "running"; setStatus("GO!"); }
        else setStatus(String(Math.ceil(-raceTime)));
      } else {
        glide.before(p);
        const events = stepPlayer(p, inp, raceTime);
        frameAudioEvents.push(...events);
        raceTime += SIM.dt;
        if (ghostPractice.active) ghostPractice.sample(Math.round(raceTime / SIM.dt), p, events.includes("respawn"));
        for (const e of events) {
          if (recordRacePresentationEvent(presentation, e, raceTime)) { snapCamera = true; shake = 0; glide.reset(p); }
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

  // obstacles animate from raceTime (frozen at 0 before the gun; visible so players can read the course)
  // The race moves in fixed steps; the picture shows the moment between the last two, so movement is even on any screen.
  const share = phase === "running" ? Math.min(1, accumulator / SIM.dt) : 1, me = glide.at(p, share, dt);
  const worldTime = Math.max(0, raceTime - SIM.dt * (1 - share));
  arena.update(worldTime, me.z, p.padSeed, p);
  rocketRunway.visible = Math.abs(me.z - ROCKET_PLATFORM.z) < 150;
  const rocketDeck = rocketRunway.visible ? obstacleState(ROCKET_PLATFORM, worldTime).platform : null;
  if (rocketDeck) rocketRunway.position.y = rocketDeck.yOffset;

  // head pose
  const rise = p.grounded && rocketDeck && !rocketDeck.dropped && Math.abs(me.x) < ROCKET_PLATFORM.platformHalf
    ? rocketRampRise(me.z) : 0;
  headMesh.position.set(me.x, me.y + rise, me.z);
  headMesh.rotation.y = me.facing;
  const squash = p.dive > 0 ? 0.55 : p.stun > 0 ? 0.85 : 1;
  headMesh.scale.set(1 + (1 - squash) * 0.5, squash, 1 + (1 - squash) * 0.5);
  if (p.purpleFlight?.banked) headMesh.scale.multiplyScalar(0.45);
  headMesh.rotation.x = p.dive > 0 ? 0.9 : 0;
  if (p.stun > 0) headMesh.rotation.z = Math.sin(now / 40) * 0.25; else headMesh.rotation.z = 0;

  updateCamera(dt, snapCamera);
  renderRacePresentation();

  const rocketTicks = phase === "running" ? p.rocketTicks : 0;
  const purpleTicks = phase === "running" ? p.purpleDashTicks : 0;
  const springTicks = phase === "running" && p.springShortcut ? SPRING_SHORTCUT_TICKS - p.springShortcut.tick : 0;
  presentRocketFlames(rocketFlames, rocketTicks || springTicks || purpleTicks, reducedMotion.matches, springTicks > 0, Boolean(!rocketTicks && !springTicks && purpleTicks && p.purplePerfect));
  const rocketActive = rocketTicks > 0;
  if (ui.rocket.hidden === rocketActive) {
    ui.rocket.hidden = !rocketActive;
    ui.rocketStatus.textContent = rocketActive ? "Rocket Mode: speed boost." : "";
  }

  const raceCue = pickRaceCue(frameAudioEvents);
  if (raceCue) raceAudio.play(raceCue);
  countdown.update(phase, raceTime);

  // HUD
  // The map and the bar follow the racer in every phase, so a new run starts them at zero and a run out of time stops them where it got to.
  if (now - hudAt > 45 || phase === "finished") { hudAt = now; showOnMap(me.z); ui.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, me.z / FINISH_Z)).toFixed(4)})`; if (phase === "running") put(ui.timer, formatTime(raceTime)); }
  if (phase === "running") { setStatus(deathStage !== "hidden" ? "BENCHED" : p.stun > 0 ? "OUCH" : p.falling ? "FALLING" : p.dive > 0 ? "DIVE" : "RACING"); }
  else if (phase === "finished") put(ui.timer, formatTime(p.finishTime ?? SIM.raceLimit));
  const releaseOpen=purpleReleaseIsOpen(p.purpleFlight);
  const perfect=Boolean(purpleTicks&&p.purplePerfect);
  ui.obstacle.classList.toggle("perfect-release",releaseOpen||perfect);
  put(ui.obstacle, p.courtLiftId ? "COURT LIFT · WAIT" : releaseOpen ? "RELEASE NOW · JUMP" : p.purpleFlight ? "AIM · TAP JUMP ON GREEN" : perfect ? "PERFECT RELEASE" : purpleTicks ? "BANK SHOT · BONUS BOOST" : p.springShortcut ? "GREEN SHORTCUT · AIRBORNE" : obstacleLabelAt(p.z) || districtLabelAt(p.z));

  ghostPractice.render(worldTime / SIM.dt, p, phase === "running");
  renderer.render(scene, camera);
  perf.tick(dtMs, now);
}
requestAnimationFrame(frame);

// Export a tiny debug hook for the M1 check script (read-only)
const debugProjection = new THREE.Vector3();
window.__LOLNBA = {
  get state() {
    // Project the rendered avatar's centre using the same camera as the frame.
    const screenX = (bendPoint(debugProjection.set(0, PLAYER.radius, 0).applyMatrix4(headMesh.matrixWorld)).project(camera).x + 1) * canvas.clientWidth / 2;
    return { phase, raceTime, x: p.x, y: p.y, z: p.z, screenX, finished: p.finished, finishTime: p.finishTime,
      rocketTicks: p.rocketTicks, purpleFlight: !!p.purpleFlight, purpleDash: p.purpleDashTicks, springShortcutTicks: p.springShortcut ? SPRING_SHORTCUT_TICKS - p.springShortcut.tick : 0, rocketFlameVisible: rocketFlames.visible,
      checkpointReached: p.checkpointReached, ribbonVisible: arena.checkpointRibbons.some(({ mesh }) => mesh.visible), deathStage };
  },
  renderer, SIM, version: "m1",
};
