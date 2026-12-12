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
import { buildHead } from "./heads.js";
import { makeRocketFlames, makeRocketRunway, presentRocketFlames } from "./graphics/rocket-visuals.js";
import { rocketRampRise } from "./shared/rocket-mode.js";
import { createHeadAssets } from "./graphics/head-assets.js";
import { Input } from "./input.js";
import { makeGhostPractice } from "./ghost-practice.js";
import { makeSplitBoard } from "./split-board.js";
import { loadSteeringPreference, saveSteeringPreference } from "./steering.js";
import { PerfLogger } from "./perf.js";
import { makeRacePresentation, recordRacePresentationEvent, ribbonPose, deathPose } from "./presentation.js";

import { purpleReleaseIsOpen } from "./shared/purple-bank.js";
import { localBotCount, makeLocalBotField, stepLocalBotField, localBotStandings } from "./bot-race/field.js";
import { makeLocalBotVisuals } from "./bot-race/presentation.js";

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
  app: $("#app"), benched: $("#benched"), benchedStatus: $("#benched-status"),
  rocket: $("#rocket-mode"), rocketStatus: $("#rocket-status"),
  timer: $("#timer"), status: $("#status"), fill: $("#progress-fill"), obstacle: $("#obstacle-label"),
  overlay: $("#overlay"), kicker: $("#ov-kicker"), title: $("#ov-title"), copy: $("#ov-copy"),
  chars: $("#characters"), results: $("#results"), start: $("#btn-start"), perfBtn: $("#btn-perf"), perf: $("#perf"),
};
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
function setStatus(t) { ui.status.textContent = t; }
const ghostPractice = makeGhostPractice({ THREE, scene, settings: steeringControl.closest(".control-settings"), formatTime });
// Personal-best splits: ordinary Solo time trial only (no bots, no Ghost Practice). Read-only on the race.
const splitBoard = makeSplitBoard({ hud: $(".hud-mid"), results: ui.results, formatTime });
const localMode = $("#local-race-mode"), botChoice = $("#local-bot-count"), botPlace = $("#local-bot-place");
// Preserve the existing Ghost Practice deep link as Time Trial practice.
if (location.hash === "#game-settings") localMode.value = "solo";
let botField = null, botVisuals = null, botHumanDnf = false, nextBotHud = 0;
function chosenBotCount() { return localMode.value === "bots" ? localBotCount(botChoice.value) || 5 : 0; }
function previewBotChoice() {
  const count = chosenBotCount(), ghostOption = $("#ghost-practice");
  $("#local-bot-settings-count").hidden = count === 0;
  if (ghostOption) ghostOption.disabled = count > 0;
  if (phase === "ready") ui.start.textContent = count ? "START BOT RACE →" : "START RUN →";
}
botChoice.addEventListener("change", previewBotChoice);
localMode.addEventListener("change", () => {
  if (localMode.value === "bots") botChoice.value = "5";
  previewBotChoice();
});
previewBotChoice();

function updateLocalBotHud() {
  const scores = localBotStandings(botField,p);
  const place = scores.findIndex(row => row.order === 0) + 1;
  botPlace.textContent = "Position " + place + " / " + scores.length + " · " + botField.bots.length + " bots";
}
function updateLocalBotResults() {
  const scores = localBotStandings(botField,p,botHumanDnf);
  const rows = scores.map((row,index) => {
    const li = document.createElement("li"), progress = document.createElement("span");
    li.textContent = (row.state === "dnf" ? "—" : index + 1) + ". " + row.label + " ";
    progress.textContent = row.state === "finished" ? formatTime(row.time) : row.state === "dnf" ? "DNF" : "Still racing";
    li.append(progress);
    return li;
  });
  ui.results.replaceChildren(...rows);
  ui.copy.textContent = botField.complete
    ? "Local Bot Race · Results are not saved to Solo or Ghost Practice."
    : "Your run is over. Remaining bots are finishing locally…";
}


function startRun() {
  raceAudio.unlock(); countdown.reset();
  const count = chosenBotCount();
  const seed = (count ? null : ghostPractice.seed) ?? crypto.getRandomValues(new Uint32Array(1))[0];
  p = makePlayerState(selected.id, seed);
  botField = count ? makeLocalBotField(count,seed) : null;
  if (botField) {
    botVisuals ??= makeLocalBotVisuals(THREE,scene);
    nextBotHud = 0;
    botHumanDnf = false;
    updateLocalBotHud();
  } else ghostPractice.begin(p);
  botPlace.hidden = !botField;
  splitBoard.begin(!botField && !ghostPractice.active);
  if (!botField) botVisuals?.sync(null,p);
  presentation = makeRacePresentation();
  raceTime = -3; accumulator = 0; phase = "countdown";
  ui.overlay.classList.add("hidden");
  ui.results.hidden = true; ui.chars.hidden = false;
  ui.results.toggleAttribute("data-bot-results", Boolean(botField));
  setStatus("3");
}
function restart() { if (phase !== "ready") startRun(); }

function finishRun(dnf = false) {
  phase = "finished";
  recordRacePresentationEvent(presentation, "finish", raceTime);
  setStatus(dnf ? "DNF" : "FINISHED");
  const t = dnf ? SIM.raceLimit : p.finishTime;
  if (botField) {
    botHumanDnf = dnf;
    ui.kicker.textContent = "RUN COMPLETE · LOCAL BOT RACE";
    ui.title.textContent = dnf ? "Time ran out" : "Finish line!";
    ui.chars.hidden = false;
    ui.results.hidden = false;
    ui.start.textContent = "START ANOTHER RUN →";
    ui.overlay.classList.remove("hidden");
    botPlace.hidden = true;
    botVisuals?.sync(null,p);
    updateLocalBotResults();
    return;
  }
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
  if (!practice) splitBoard.finish({ dnf, finishTime: t, isBest });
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
function frame(now) {
  requestAnimationFrame(frame);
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
        const events = stepPlayer(p, inp, raceTime);
        if (botField) stepLocalBotField(botField);
        frameAudioEvents.push(...events);
        raceTime += SIM.dt;
        splitBoard.sample(p.z, raceTime);
        if (!botField && ghostPractice.active) ghostPractice.sample(Math.round(raceTime / SIM.dt), p, events.includes("respawn"));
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

  // obstacles animate from raceTime (frozen at 0 before the gun; visible so players can read the course)
  const worldTime = Math.max(0, raceTime);
  arena.update(worldTime, p.z, p.padSeed);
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
  if (phase === "running") { ui.timer.textContent = formatTime(raceTime); setStatus(deathStage !== "hidden" ? "BENCHED" : p.stun > 0 ? "OUCH" : p.falling ? "FALLING" : p.dive > 0 ? "DIVE" : "RACING"); }
  else if (phase === "finished") ui.timer.textContent = formatTime(p.finishTime ?? SIM.raceLimit);
  ui.fill.style.width = `${Math.min(100, (p.z / FINISH_Z) * 100).toFixed(1)}%`;
  const releaseOpen=purpleReleaseIsOpen(p.purpleFlight);
  const perfect=Boolean(purpleTicks&&p.purplePerfect);
  ui.obstacle.classList.toggle("perfect-release",releaseOpen||perfect);
  ui.obstacle.textContent = p.courtLiftId ? "COURT LIFT · WAIT" : releaseOpen ? "RELEASE NOW · JUMP" : p.purpleFlight ? "AIM · TAP JUMP ON GREEN" : perfect ? "PERFECT RELEASE" : purpleTicks ? "BANK SHOT · BONUS BOOST" : p.springShortcut ? "GREEN SHORTCUT · AIRBORNE" : obstacleLabelAt(p.z) || districtLabelAt(p.z);

  if (botField && phase !== "finished") {
    botVisuals.sync(botField,p);
    if (raceTime >= nextBotHud) { updateLocalBotHud(); nextBotHud = raceTime + .25; }
  } else if (botField && !botField.complete) {
    // Finish remaining bots on the same clock, in short bounded chunks.
    const deadline = performance.now() + 2;
    for (let i = 0; i < 80 && !botField.complete && performance.now() < deadline; i++) stepLocalBotField(botField);
    if (botField.complete || performance.now() >= nextBotHud) {
      updateLocalBotResults();
      nextBotHud = performance.now() + 320;
    }
  }
  ghostPractice.render(worldTime / SIM.dt, p, phase === "running" && !botField);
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
      rocketTicks: p.rocketTicks, purpleFlight: !!p.purpleFlight, purpleDash: p.purpleDashTicks, springShortcutTicks: p.springShortcut ? SPRING_SHORTCUT_TICKS - p.springShortcut.tick : 0, rocketFlameVisible: rocketFlames.visible,
      checkpointReached: p.checkpointReached, ribbonVisible: arena.checkpointRibbons.some(({ mesh }) => mesh.visible), deathStage };
  },
  get localBots() {
    return botField ? { total:botField.bots.length, complete:botField.complete,
      scores:localBotStandings(botField,p,botHumanDnf) } : null;
  },
  renderer, SIM, version: "m1",
};
