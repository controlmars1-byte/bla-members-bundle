import { Input } from "../input.js";

export const STARTER_HINT_KEY = "lolnba.starter-hints.dismissed.v1";
export const LESSONS = Object.freeze(["steer", "jump", "dive"]);

const hint = {
  steer: ["Steer", "Drag left or right with one thumb.", "Press A/D or the left/right arrows."],
  jump: ["Jump", "Tap the practice area once.", "Press Space."],
  dive: ["Dive", "Flick straight down quickly.", "Press Shift."],
};

export function createTraining() {
  return { step: 0, previous: { steer: false, jump: false, dive: false } };
}

export function advanceTraining(state, input) {
  if (state.step >= LESSONS.length) return state;
  const current = {
    steer: Number.isFinite(input.x) && Math.abs(input.x) >= 0.35,
    jump: input.jump === true,
    dive: input.dive === true,
  };
  const action = LESSONS[state.step];
  return {
    step: state.step + Number(current[action] && !state.previous[action]),
    previous: current,
  };
}

export function readStarterDismissed(storage) {
  try { return (storage ?? globalThis.localStorage)?.getItem(STARTER_HINT_KEY) === "1"; }
  catch { return false; }
}

export function writeStarterDismissed(dismissed, storage) {
  try {
    const target = storage ?? globalThis.localStorage;
    if (dismissed) target?.setItem(STARTER_HINT_KEY, "1");
    else target?.removeItem(STARTER_HINT_KEY);
  } catch {
    // Disabled/denied local storage must not prevent using the tutorial.
  }
}

export function mountStarterTraining(root) {
  const pick = (id) => root.querySelector("#" + id);
  const surface = pick("practice-pad");
  const lesson = pick("lesson");
  const terminal = pick("terminal");
  const finish = pick("back-to-game");
  let training = createTraining();
  let hidden = readStarterDismissed();
  let frame = null, lastTick = null;

  // Keep normal link/button navigation. Input globally captures game keys, so
  // only allow it to receive keys while the practice surface has focus.
  for (const type of ["keydown", "keyup"]) {
    root.addEventListener(type, (event) => {
      if (event.target !== surface) event.stopPropagation();
    });
  }
  surface.addEventListener("pointerdown", () => surface.focus({ preventScroll: true }));
  const input = new Input({
    joystick: pick("unused-joystick"), stick: pick("unused-stick"),
    jump: pick("unused-jump"), dive: pick("unused-dive"), canvas: surface,
  });
  surface.addEventListener("focus", () => input.keys.clear());
  surface.addEventListener("pointercancel", (event) => {
    if (event.pointerId !== input.g.id) return;
    input.g.id = null;
    input.g.steer = 0;
    input.swipe.remaining = 0;
  }, { capture: true });
  surface.addEventListener("blur", () => {
    input.keys.clear();
    input.swipe.remaining = 0;
    training = { ...training, previous: createTraining().previous };
  });

  function draw(notice = "") {
    lesson.hidden = hidden;
    terminal.hidden = !hidden;
    if (hidden) {
      pick("terminal-message").textContent = notice || "Starter hints are hidden on this device.";
      return;
    }
    const [title, touch, keyboard] = hint[LESSONS[training.step]];
    pick("lesson-step").textContent = "Step " + (training.step + 1) + " of " + LESSONS.length + ": " + title;
    pick("touch-instruction").textContent = touch;
    pick("keyboard-instruction").textContent = keyboard;
  }

  function hide(notice, focus) {
    hidden = true;
    writeStarterDismissed(true);
    if (frame !== null) cancelAnimationFrame(frame);
    frame = lastTick = null;
    draw(notice);
    focus?.focus();
  }

  function poll(now) {
    if (hidden) return;
    if (document.activeElement === surface) {
      const elapsed = lastTick === null ? 1 / 60 : Math.min(0.05, (now - lastTick) / 1000);
      const next = advanceTraining(training, input.poll(elapsed));
      const changed = next.step !== training.step;
      training = next;
      if (changed && next.step === LESSONS.length) {
        hide("Nice work. You’re ready to race.", finish);
        return;
      }
      if (changed) draw();
    }
    lastTick = now;
    frame = requestAnimationFrame(poll);
  }

  pick("skip-hints").addEventListener("click", () => hide("Starter hints hidden.", pick("try-again")));
  pick("try-again").addEventListener("click", () => {
    writeStarterDismissed(false);
    training = createTraining();
    hidden = false;
    draw();
    surface.focus();
    frame = requestAnimationFrame(poll);
  });
  draw();
  if (!hidden) frame = requestAnimationFrame(poll);
}

// Only the dedicated, optional training page includes this entry point.
const trainingRoot = globalThis.document?.querySelector("#starter-training");
if (trainingRoot) mountStarterTraining(trainingRoot);
