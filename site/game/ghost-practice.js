import { SIM } from "./shared/constants.js";
import { COURSE_RECORD_KEY } from "./shared/course.js";
import { bestGhost, decodeGhost, ghostPose, makeGhostRecorder, seedForRace } from "./shared/race-ghost.js";

// Bump when changing simulation, course collision geometry or fixed-step timing.
export const PRACTICE_PHYSICS = "solo-pose-v1";
export const PRACTICE_KEY = Object.freeze({
  course: COURSE_RECORD_KEY.replace(/[^A-Za-z0-9._:-]/g, "_"),
  physics: PRACTICE_PHYSICS,
  seed: seedForRace(COURSE_RECORD_KEY, "ghost-practice"),
});
export const PRACTICE_STORAGE = "lolnba.ghost." + [PRACTICE_KEY.course, PRACTICE_KEY.physics, PRACTICE_KEY.seed].join(".");

export function makeGhostPractice({ THREE, scene, settings, formatTime, getStorage = () => globalThis.localStorage }) {
  const label = document.createElement("label");
  label.style.cssText = "min-height:40px;display:inline-flex;align-items:center;gap:.45em;cursor:pointer";
  const enabled = document.createElement("input");
  enabled.type = "checkbox";
  enabled.id = "ghost-practice";
  enabled.setAttribute("aria-describedby", "ghost-practice-hint");
  label.append(enabled, "Ghost practice");
  const hint = document.createElement("p");
  hint.id = "ghost-practice-hint";
  settings.append(label, hint);
  function read() {
    try { return decodeGhost(getStorage().getItem(PRACTICE_STORAGE), PRACTICE_KEY); }
    catch { return null; }
  }
  function refreshHint(unsaved = false) {
    const pb = read();
    hint.textContent = !enabled.checked ? "Optional local time trial on the same course layout each run." :
      unsaved ? "New ghost could not be saved on this device." :
      pb ? "Local ghost ready · " + formatTime(pb.finishTick * SIM.dt) :
      "Finish a run to save a ghost on this device.";
  }
  enabled.addEventListener("change", () => refreshHint());
  refreshHint();

  let marker = null;
  let recorder = null;
  let rival = null;
  let active = false;

  return {
    get active() { return active; },
    get seed() { return enabled.checked ? PRACTICE_KEY.seed : null; },
    begin(state) {
      active = enabled.checked;
      rival = active ? read() : null;
      recorder = active ? makeGhostRecorder(PRACTICE_KEY) : null;
      recorder?.sample(0, state);
      if (marker) marker.visible = false;
    },
    sample(tick, state, respawned) { recorder?.sample(tick, state, respawned); },
    finish(tick, state, dnf) {
      if (!active) return null;
      const t = dnf ? null : recorder?.finish(tick, state);
      recorder = null;
      const fastest = bestGhost(rival, t, PRACTICE_KEY);
      const isBest = !!t && fastest === t;
      let unsaved = false;
      if (isBest) {
        try { getStorage().setItem(PRACTICE_STORAGE, JSON.stringify(t)); }
        catch { unsaved = true; }
      }
      refreshHint(unsaved);
      return { isBest, time: fastest ? fastest.finishTick * SIM.dt : null };
    },
    render(fractionalTick, state, running) {
      const pose = running ? ghostPose(rival, fractionalTick) : null;
      if (!pose || Math.abs(pose.z - state.z) > 100 || pose.z < state.z - 10) {
        if (marker) marker.visible = false;
        return;
      }
      if (!marker) {
        const material = new THREE.MeshBasicMaterial({
          color: "#82eaff", transparent: true, opacity: .52, depthWrite: false,
        });
        marker = new THREE.Mesh(new THREE.TorusGeometry(1.04, .095, 5, 11), material);
        marker.name = "Personal best ghost";
        marker.rotation.x = Math.PI / 2;
        scene.add(marker);
      }
      marker.position.set(pose.x, pose.y + 1.18, pose.z);
      marker.visible = true;
    },
  };
}
