// LOLNBA 3D — Member knockout and local ghost practice. Three.js 0.170.0 pinned via import map in index.html.

import * as THREE from "three";
import { createCountdownPresenter } from "./shared/race-countdown.js";
import { makeRaceAudio, pickRaceCue } from "./graphics/race-audio.js";
import { SPRING_SHORTCUT_TICKS } from "./shared/spring-shortcut.js";
import { PLAYER, SIM } from "./shared/constants.js";
import { makeRaceHud, makeResults } from './results.js';
import { CHARACTERS, PICKS, characterById } from "./shared/characters.js";
import { paintSky } from './graphics/sky.js';
import { dressField, dressRacer } from './graphics/race-models.js';
import { makeShowroom } from './graphics/showroom.js';
import { HIT_TICKS, impactPose } from './shared/item-impact.js';
import { COURSE_RECORD_KEY, FINISH_Z, districtLabelAt, obstacleLabelAt, ROCKET_PLATFORM, obstacleState } from "./shared/course.js";
import { makePlayerState, stepPlayer, sanitiseInput } from "./shared/sim.js";
import { Arena } from "./arena.js";
import { makeGlide, makePacer, makeSharpness, trail, writer } from "./smooth.js";
import { raceStep, startPlace } from "./shared/race-step.js";
import { goOver } from "./netplay.js";
import { LEAN } from "./graphics/race-grid.js";
import { aimCamera, bendPoint } from "./graphics/loop-track.js";
import { makeLoopMap } from "./graphics/loop-map.js";
import { buildHead } from "./heads.js";
import { makeRocketFlames, makeRocketRunway, presentRocketFlames } from "./graphics/rocket-visuals.js";
import { rocketRampRise } from "./shared/rocket-mode.js";
import { createHeadAssets } from "./graphics/head-assets.js";
import { Input } from "./input.js";
import { makeGhostPractice } from "./ghost-practice.js";
import { loadSteeringPreference, saveSteeringPreference } from "./steering.js";
import { connectLobby } from "./lobby.js";
import { qualityMeter } from "./quality.js";
import { fieldView } from "./field.js";
import { makeRacePresentation, recordRacePresentationEvent, ribbonPose, deathPose } from "./presentation.js";

import { purpleReleaseIsOpen } from "./shared/purple-bank.js";

const $ = (s) => document.querySelector(s);
const canvas = $("#gl");

// ---------- renderer ----------
const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1;
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, powerPreference: "high-performance" }); }
catch (e) { $("#queue").textContent = "This browser cannot show 3D games. Please open it in Chrome, Safari or Firefox."; throw e; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2));
renderer.shadowMap.enabled = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog("#0b1326", 60, 170);

const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 260);

// Lights: one hemisphere + one directional, no shadows (phone budget)
const hemi = new THREE.HemisphereLight("#d8e4ff", "#2a1d12", 1.7); scene.add(hemi);
const sun = new THREE.DirectionalLight("#ffe7b8", 1.6); sun.position.set(-18, 40, -20); scene.add(sun);
const rim = new THREE.DirectionalLight("#65e6c1", 0.5); rim.position.set(20, 15, 40); scene.add(rim);
const paintLevel = (level) => paintSky({ scene, sun, rim, hemi }, level); paintLevel(1);

const arena = new Arena(scene);
const rocketRunway = makeRocketRunway(ROCKET_PLATFORM.platformHalf);
rocketRunway.visible = false;
scene.add(rocketRunway);

// ---------- player ----------
// The racer asked for in the link, then the last one used here, then the first.
let selected = PICKS[0];
try { const asked = new URLSearchParams(location.search).get("racer") || localStorage.getItem("lolnba.racer"); selected = PICKS.find((c) => c.id === asked) ?? PICKS[0]; } catch { /* the first one is fine */ }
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
  void dressRacer(selected.id, headMesh, (rig) => rig === headMesh, arena.light);
}
spawnHead();

// ---------- HUD / overlay ----------
const ui = {
  app: $("#app"), benched: $("#benched"), benchedStatus: $("#benched-status"),
  rocket: $("#rocket-mode"), rocketStatus: $("#rocket-status"),
  timer: $("#timer"), status: $("#status"), fill: $("#progress-fill"), obstacle: $("#obstacle-label"),
  overlay: $("#overlay"), kicker: $("#ov-kicker"), title: $("#ov-title"), copy: $("#ov-copy"),
  chars: $("#characters"), results: $("#results"), start: $("#btn-start"),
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
// A few words over the track for a moment: a rocket has appeared, or one is on its way here.
let note = "", noteUntil = 0;
const tell = (words, ms) => { note = words; noteUntil = performance.now() + ms; };
const field = fieldView(scene, (what) => {
  if (what === "rocket-here") tell("ROCKET ON THE TRACK", 2600); else raceAudio.play("rocket");
  if (what === "rocket-coming") tell("ROCKET INCOMING", 1100);
});
const quality = $("#quality");
const sharp = makeSharpness({ top: Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2), apply: (v) => renderer.setPixelRatio(v) }), clearest = sharp.value;
const meter = qualityMeter(light => {
  arena.light = light;
  sharp.set(light ? .75 : clearest);
  camera.far = light ? 155 : 260;
  camera.updateProjectionMatrix();
  scene.fog.far = light ? 120 : 170;
  ui.app.dataset.graphics = light ? "light" : "full";
});
let preference = "auto";
try { preference = localStorage.getItem("lolnba.graphics"); } catch {}
quality.value = meter.select(preference);
quality.onchange = () => {
  meter.select(quality.value);
  try { localStorage.setItem("lolnba.graphics", quality.value); } catch {}
};

setTimeout(() => dressField(field.installRacer, () => arena.light), 1500);

PICKS.forEach((c, i) => {
  const b = document.createElement("button");
  b.type = "button"; b.className = "character"; b.dataset.id = c.id;
  b.innerHTML = `<span class="avatar" style="background:${c.skin}"><img src="/art/race/face/${c.id}.webp" alt="" width="88" height="88"></span><b>${c.name}</b><small>${c.role}</small>`;
  b.addEventListener("click", () => {
    chooseRacer(c, i >= PICKS.indexOf(selected) ? 1 : -1);
  });
  ui.chars.append(b);
});

// ---------- the 3D lobby ----------
const showroom = makeShowroom(scene), idle = { x: 0, y: 0, z: 3, finished: true };
function showChoice(way) {
  for (const n of ui.chars.children) { const on = n.dataset.id === selected.id; n.classList.toggle("selected", on); n.setAttribute("aria-pressed", String(on)); if (on) ui.chars.scrollTo?.({ left: n.offsetLeft - (ui.chars.clientWidth - n.offsetWidth) / 2, behavior: way ? "smooth" : "auto" }); }
  $("#racer-name").textContent = selected.name; $("#racer-team").textContent = `#${selected.number} \u00b7 ${selected.role ?? selected.team}`;
  showroom.choose(selected.id, way);
}
function chooseRacer(c, way = 1) {
  if (c === selected || ui.chars.firstElementChild.disabled) return;
  selected = c; spawnHead(); showChoice(way);
  try { localStorage.setItem("lolnba.racer", c.id); } catch { /* not remembered, still chosen */ }
}
const turnRacer = (way) => chooseRacer(PICKS[(PICKS.indexOf(selected) + way + PICKS.length) % PICKS.length], way);
$("#racer-prev").onclick = () => turnRacer(-1); $("#racer-next").onclick = () => turnRacer(1);
{ let from = null; const stage = $("#racer-stage");
  stage.addEventListener("pointerdown", (e) => { from = e.target.closest("button") ? null : e.clientX; });
  window.addEventListener("pointerup", (e) => { if (from !== null && Math.abs(e.clientX - from) > 40) turnRacer(e.clientX < from ? 1 : -1); from = null; }); }
showChoice(0);
const raceHud = makeRaceHud(), results = makeResults({ show: (top) => showroom.podium(top), again: () => { const b = $("#btn-race"); if (b.dataset.role === "idle" && !b.disabled) b.click(); } });
let lastShow = 0, hudAt = 0;
function drawLobby(now) {
  // Nothing to draw behind an open table, the hoops, or a panel scrolled over the stage.
  if (arena.light && now - lastShow < 30 || document.querySelector("dialog[open]") || !$("#hoops").hidden || !results.open && ui.overlay.scrollTop > window.innerHeight * 0.45 && window.innerWidth < 900) return;
  lastShow = now;
  arena.update(reducedMotion.matches ? 0 : (now / 1000) % 600, idle.z, null, idle);
  showroom.draw(now, headMesh, camera, window.innerWidth, window.innerHeight, { light: arena.light, calm: reducedMotion.matches });
  renderer.render(scene, camera);
}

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
  if (lobby.active || ui.start.disabled) return;
  $("#end-practice").hidden = false;
  raceAudio.unlock(); countdown.reset();
  p = makePlayerState(selected.id, ghostPractice.seed ?? crypto.getRandomValues(new Uint32Array(1))[0]); glide.reset(p);
  ghostPractice.begin(p);
  presentation = makeRacePresentation();
  raceTime = -3; accumulator = 0; phase = "countdown";
  ui.overlay.classList.add("hidden");
  ui.results.hidden = true; ui.chars.hidden = false;
  setStatus("3");
}
function restart() { if (!lobby.active && phase !== "ready") startRun(); }

function finishRun(dnf = false) {
  $("#end-practice").hidden = true;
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
  ui.start.textContent = "PRACTICE AGAIN";
  ui.overlay.classList.remove("hidden");
}

ui.start.addEventListener("click", startRun);

let slowUntil = 0, impactUntil = 0, mySeat = null;
let snapSoon = false, blastedAt = 0, blast = null; // the last rocket that hit this racer: the server's step, and this phone's own step when it heard
// News from the server, about this racer or the others. Only something this phone could not know, like a hit or a swerve, changes anything.
function news(hear) {
  const here = Math.round(raceTime / SIM.dt), fix = goOver(lobby.own, field.others, p, here, () => hear(here)); if (!fix) return;
  if (fix.p.finished && !p.finished) raceHud.finish(fix.p.finishTime, false);
  if (Math.abs(fix.p.z - p.z) > 40) snapSoon = true; // a move that far is a cut, not a flight back over the course
  // The cover for a fall follows what really happened: a fall this phone had not seen, one that never was, or one already over.
  if (fix.p.falling && !p.falling && !(blast && !blast.covered)) recordRacePresentationEvent(presentation, "fall", raceTime);
  if (!fix.p.falling && presentation.fallAt !== null && presentation.respawnAt === null) { if (fix.p.falls > p.falls || snapSoon) snapSoon = recordRacePresentationEvent(presentation, "respawn", raceTime); else presentation.fallAt = null; }
  if (fix.tick === here) glide.shift(p, fix.p); else { raceTime = fix.tick * SIM.dt; accumulator = 0; glide.correct(fix.p); }
  p = fix.p;
}
const onGrid = (id, seed, i, n) => { p = Object.assign(makePlayerState(id, seed), startPlace(Math.max(0, i), Math.max(1, n))); glide.reset(p); };

function returnToLobby() {
  phase = "ready"; field.reset(); raceHud.stop(); arena.setWorld(1); arena.ballAt = null; paintLevel(1);
  ui.overlay.classList.remove("hidden");
  ui.kicker.textContent = "COURT KINGZ";
  ui.title.textContent = "LOL NBA";
  ui.copy.textContent = "100 racers. Four rounds. One king.";
  ui.chars.hidden = false; ui.results.hidden = true;
  $("#end-practice").hidden = true;
  setStatus("READY"); countdown.reset();
}
$("#end-practice").onclick = returnToLobby;
const lobby = connectLobby({
  avatar: () => selected.id,
  ready: () => { raceAudio.unlock(); countdown.reset(); },
  countdown(time, state) {
    if (phase !== "starting") {
      results.hide(); onGrid(selected.id, null, ...(state.grid ?? [0, 1]));
      phase = "starting";
      ui.overlay.classList.add("hidden");
      countdown.reset();
    }
    raceTime=time;
  },
  start(m, state) {
    mySeat = m.seat;
    const id = m.roster.find(([seat])=>seat===m.seat)[1];
    if (selected.id !== id) { selected=characterById(id); spawnHead(); showChoice(0); }
    onGrid(id, m.seed, m.roster.findIndex(([seat])=>seat===m.seat), m.roster.length);
    results.hide(); field.start(m); raceHud.start(m.seat, m.roster.length);
    phase="running"; raceTime=accumulator=slowUntil=impactUntil=blastedAt=0; blast=null;
    ui.overlay.classList.add("hidden");
    presentation=makeRacePresentation();
    const edge=paintLevel(state.level);
    arena.setWorld(state.level); arena.ballAt = field.ballAt;
    ui.app.style.setProperty("--race-accent", edge);
    $(".brand small").textContent=state.theme+" · #"+m.seat;
  },
  // Everyone is compared at the same moment, so somebody whose news is slower to arrive is not shown a place too low.
  field: m=>{ news(() => field.receive(m, raceTime / SIM.dt)); raceHud.frame(m.pos.map((r) => r[6] ? [r[0], r[1], r[2], r[3] + r[6] * 51.6, r[4]] : r)); },
  result: m=>results.show(m, mySeat),
  self(m) {
    news((here) => {
      const missed = field.told(m, here), until = field.until(m); lobby.own.hear({ ...m, impactUntil: until }, here);
      if (missed.includes("token")) raceAudio.play("coin");
      if (missed.includes("kart-bump")) raceAudio.play("bump");
      slowUntil=m.slowUntil;
      if (until>impactUntil+30 && m.now<until) raceAudio.play('kart-hit'); // not twice for a hit this phone has seen already
      impactUntil=until;
      if ((m.blastedAt ?? 0) > blastedAt) { blastedAt = m.blastedAt; blast = { at: here, covered: false }; raceAudio.play('kart-hit'); shake = reducedMotion.matches ? 0 : 0.7; }
    });
  },
  end:returnToLobby,
});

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
      ui.benched.hidden = true; blast = null;
      ui.benchedStatus.textContent = "";
    } else {
      ui.app.dataset.death = deathStage;
      ui.benched.hidden = false; const rocket = !!blast?.covered;
      put(ui.benched.querySelector("strong"), rocket ? "ROCKET HIT" : "BENCHED"); put(ui.benched.querySelector(".benched-copy"), rocket ? "Back to the start line" : "Back on court in a moment");
      ui.benchedStatus.textContent = deathStage === "falling" ? rocket ? "Hit by a rocket. Back to the start line." : "Benched. Resetting on safe court." : "Back on court.";
    }
  }
  if (!ui.benched.hidden) ui.benched.style.opacity = String(visual.opacity);
}

// ---------- main loop ----------
function frame(now) {
  requestAnimationFrame(frame);
  if (!pacer.due(now, phase !== "ready" && phase !== "finished")) return;
  if (document.hidden || phase==="ready" || phase==="finished") {
    meter.sample(0,false);
    lastFrame=now;
    if (!document.hidden) drawLobby(now);
    return;
  }
  if (showroom.on) { showroom.hide(camera, headMesh); resize(); headMesh.scale.setScalar(1); }
  // Sharpness gives way first. Only a phone still struggling at the lowest one changes to the lighter look.
  meter.sample(now-lastFrame,!document.hidden && phase==="running" && (arena.light || sharp.value<=1 || quality.value!=="auto"));
  if (quality.value === "auto" && phase === "running") sharp.sample(now - lastFrame, Math.max(1000 / 60, pacer.refresh));
  const dtMs = Math.min(100, now - lastFrame); lastFrame = now;
  const dt = dtMs / 1000;
  const inp = lobby.controls(sanitiseInput(input.poll(dt)), now, Math.round(raceTime / SIM.dt));
  let snapCamera = snapSoon; snapSoon = false;
  const frameAudioEvents = [];

  if (phase === "countdown" || phase === "running") {
    accumulator += lobby.active ? dt * lobby.own.rate : dt;
    let steps = 0;
    while (accumulator >= SIM.dt && steps < SIM.maxSubSteps) {
      if (phase === "countdown") {
        raceTime += SIM.dt;
        if (raceTime >= 0) { raceTime = 0; phase = "running"; setStatus("GO!"); }
        else setStatus(String(Math.ceil(-raceTime)));
      } else {
        glide.before(p);
        const at = Math.round(raceTime / SIM.dt), from = p.z, events = [...(lobby.active ? raceStep(p, inp, at, slowUntil, impactUntil) : stepPlayer(p, inp, raceTime))]; // a list of its own: a quiet step gives back a shared, locked one
        if (lobby.active) {
          events.push(...field.step(p, from, at + 1, impactUntil));
          if (events.includes("ball-hurt")) { impactUntil = at + 1 + HIT_TICKS; field.others.slowed(impactUntil); raceAudio.play("kart-hit"); tell("HIT BY A BALL", 1100); }
          if (events.includes("ball-kick")) raceAudio.play("kick");
          // Hit by a rocket: seen flying for a moment, then the usual cover while the racer is taken back.
          if (blast && !blast.covered && (at >= blast.at + 34 || events.includes("respawn"))) { blast.covered = true; events.unshift("fall"); }
          if (events.includes("token")) raceAudio.play("coin");
          if (events.includes("section")) tell("CHECKPOINT", 1300);
        }
        frameAudioEvents.push(...events);
        raceTime = lobby.active ? (at + 1) * SIM.dt : raceTime + SIM.dt;
        if (lobby.active) lobby.own.note(at + 1, inp, p);
        if (!lobby.active && ghostPractice.active) ghostPractice.sample(Math.round(raceTime / SIM.dt), p, events.includes("respawn"));
        for (const e of events) {
          if (recordRacePresentationEvent(presentation, e, raceTime)) { snapCamera = true; shake = 0; glide.reset(p); }
          if (e.startsWith("hit:")) shake = reducedMotion.matches ? 0 : 0.5;
          if (e === "kart-bump") shake = reducedMotion.matches ? 0 : 0.18;
          if (e === "fall") shake = reducedMotion.matches ? 0 : 0.25;
          if (e === "finish" && !lobby.active) finishRun();
          if (e === "finish" && lobby.active) raceHud.finish(p.finishTime, false);
        }
        if (!lobby.active && raceTime >= SIM.raceLimit && !p.finished) {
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
  if (lobby.active && phase==="running" && !reducedMotion.matches) {
    const step=raceTime/SIM.dt, hurt=impactPose(impactUntil,step), pose=hurt.angle||!blast?hurt:impactPose(blast.at+HIT_TICKS,step);
    headMesh.rotation.x+=pose.angle;
    headMesh.position.y+=pose.lift+1-Math.cos(pose.angle);
    headMesh.position.z-=Math.sin(pose.angle);
  }
  if (p.stun > 0) headMesh.rotation.z = Math.sin(now / 40) * 0.25; else headMesh.rotation.z = lobby.active && phase === "running" && !reducedMotion.matches ? -LEAN * field.lean(raceTime / SIM.dt) : 0;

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
  countdown.update(phase==="starting"?"countdown":phase, raceTime);

  // HUD
  // The map and the bar follow the racer in every phase, so a new run starts them at zero and a run out of time stops them where it got to.
  if (now - hudAt > 45 || phase === "finished") { hudAt = now; showOnMap(me.z); ui.fill.style.transform = `scaleX(${Math.max(0, Math.min(1, me.z / FINISH_Z)).toFixed(4)})`; if (phase === "running") put(ui.timer, formatTime(raceTime)); }
  if (phase === "running") { setStatus(p.finished ? "FINISHED" : deathStage !== "hidden" ? "BENCHED" : p.stun > 0 ? "OUCH" : p.falling ? "FALLING" : p.dive > 0 ? "DIVE" : "RACING"); }
  else if (phase === "finished") put(ui.timer, formatTime(p.finishTime ?? SIM.raceLimit));
  const releaseOpen=purpleReleaseIsOpen(p.purpleFlight);
  const perfect=Boolean(purpleTicks&&p.purplePerfect);
  ui.obstacle.classList.toggle("perfect-release",releaseOpen||perfect);
  const noted = now < noteUntil && phase === "running"; ui.obstacle.classList.toggle("race-note", noted);
  put(ui.obstacle, noted ? note : p.courtLiftId ? "COURT LIFT · WAIT" : releaseOpen ? "RELEASE NOW · JUMP" : p.purpleFlight ? "AIM · TAP JUMP ON GREEN" : perfect ? "PERFECT RELEASE" : purpleTicks ? "BANK SHOT · BONUS BOOST" : p.springShortcut ? "GREEN SHORTCUT · AIRBORNE" : obstacleLabelAt(p.z) || districtLabelAt(p.z));

  ghostPractice.render(worldTime / SIM.dt, p, !lobby.active && phase === "running");
  if (lobby.active) field.draw(me,now,arena.light,reducedMotion.matches,worldTime/SIM.dt);
  renderer.render(scene, camera);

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
      bumps: field.bumps, hurtAt: impactUntil ? impactUntil - HIT_TICKS : 0, checkpointReached: p.checkpointReached, ribbonVisible: arena.checkpointRibbons.some(({ mesh }) => mesh.visible), deathStage };
  },
  renderer, SIM, version: "m1",
};
