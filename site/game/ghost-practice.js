import { SIM } from "./shared/constants.js";
import { COURSE_RECORD_KEY, FINISH_Z, START_SPAWN } from "./shared/course.js";
import { bestGhost, decodeGhost, ghostPose, makeGhostRecorder, seedForRace } from "./shared/race-ghost.js";

// Bump when changing simulation, course collision geometry or fixed-step timing.
export const PRACTICE_PHYSICS = "solo-pose-v1";
export const PRACTICE_KEY = Object.freeze({
  course: COURSE_RECORD_KEY.replace(/[^A-Za-z0-9._:-]/g, "_"),
  physics: PRACTICE_PHYSICS,
  seed: seedForRace(COURSE_RECORD_KEY, "ghost-practice"),
});
export const PRACTICE_STORAGE = "lolnba.ghost." + [PRACTICE_KEY.course, PRACTICE_KEY.physics, PRACTICE_KEY.seed].join(".");

function makeSaveToast(host, results, timers) {
  const status = document.createElement("div");
  status.className = "benched-sr";
  status.id = "ghost-saved-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  status.setAttribute("aria-atomic", "true");
  const slot = document.createElement("div");
  slot.hidden = true;
  slot.style.cssText = "min-height:34px;margin:4px 0 6px;text-align:center;line-height:34px";
  const toast = document.createElement("span");
  toast.id = "ghost-saved-toast";
  toast.hidden = true;
  toast.textContent = "New ghost saved";
  toast.setAttribute("aria-hidden", "true"); // The separate persistent live region speaks once.
  // Centre this in the results card; it cannot cover controls and has no motion.
  toast.style.cssText = "background:#142538;color:#fff;border:1px solid #82eaff;border-radius:999px;padding:6px 14px;font:700 14px system-ui;white-space:nowrap;pointer-events:none";
  host.append(status);
  slot.append(toast);
  if (results) results.after(slot);
  else host.append(slot);
  let timeout = null;
  function clear(reset = true) {
    if (timeout !== null) timers.cancel(timeout);
    timeout = null;
    toast.hidden = true;
    if (reset) slot.hidden = true;
    status.textContent = "";
  }
  return {
    clear,
    show() {
      clear();
      slot.hidden = false;
      toast.hidden = false;
      status.textContent = toast.textContent;
      // Keep the space until another run starts, so controls do not jump at dismissal.
      timeout = timers.schedule(() => clear(false), 3000);
    },
  };
}

export function makeGhostPractice({ THREE, scene, settings, formatTime, getStorage = () => globalThis.localStorage,
  toastTimers = { schedule: (fn, ms) => setTimeout(fn, ms), cancel: id => clearTimeout(id) } }) {
  const toast = makeSaveToast(document.body, document.getElementById("results"), toastTimers);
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
      toast.clear();
      active = enabled.checked;
      rival = active ? read() : null;
      recorder = active ? makeGhostRecorder(PRACTICE_KEY) : null;
      recorder?.sample(0, state);
      if (marker) marker.visible = false;
    },
    sample(tick, state, respawned) { recorder?.sample(tick, state, respawned); },
    finish(tick, state, dnf) {
      if (!active) return null;
      const trace = !dnf && state?.z === FINISH_Z ? recorder?.finish(tick, state) : null;
      const t = trace?.frames[0][3] === START_SPAWN.z ? trace : null;
      recorder = null;
      // A different tab could have recorded a new best while this race was running.
      const previous = bestGhost(rival, read(), PRACTICE_KEY);
      const fastest = bestGhost(previous, t, PRACTICE_KEY);
      const isBest = !!t && fastest === t;
      let unsaved = false;
      if (isBest) {
        try {
          const stored = getStorage(), payload = JSON.stringify(t);
          stored.setItem(PRACTICE_STORAGE, payload);
          unsaved = stored.getItem(PRACTICE_STORAGE) !== payload;
        } catch { unsaved = true; }
        if (!unsaved) toast.show();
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
