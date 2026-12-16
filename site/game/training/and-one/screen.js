import { createAndOneDrill, DRILL } from "./drill.js";

const MESSAGES = {
  approach: "Stay near the centre to take the bump.",
  recover: "Bumped! Steer right into the striped recovery lane.",
  release: "Control restored. Hit Trick when the marker reaches the striped window.",
  airborne: "Hold the recovery lane to land the trick.",
  complete: "AND ONE! You recovered and landed the trick.",
  "missed-bump": "You avoided the bump. Restart and stay near the centre.",
  mistimed: "Missed the release window. Give it another shot.",
  "left-lane": "Get back in the recovery lane before you perform the trick.",
  "bad-landing": "The kart landed outside the recovery lane. Try holding the line.",
  late: "The recovery window closed. Try again.",
};
const KEY_DIR = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const ms = 1000 / DRILL.tickRate;

export function mountAndOne(window, document) {
  const ui = Object.fromEntries(["start", "left", "right", "trick", "status", "rival", "kart", "needle"]
    .map((key) => [key, document.getElementById(key)]));
  const held = new Map();
  let drill = null;
  let queuedTrick = false;
  let rafId = null;
  let last = null;
  let carry = 0;
  let running = false;
  const showText = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  const x = (n) => (50 + n * 43) + "%";

  function draw(state) {
    ui.kart.style.setProperty("--left", x(state.x));
    ui.kart.style.setProperty("--top", (76 - 18 * state.jumpHeight) + "%");
    ui.rival.hidden = state.phase !== "approach";
    ui.rival.style.setProperty("--left", x(state.opponentX));
    ui.rival.style.setProperty("--top", (10 + 66 * state.opponentDepth) + "%");
    ui.needle.style.setProperty("--meter", (100 * state.meter) + "%");
    ui.trick.disabled = state.phase !== "release";
    const message = MESSAGES[state.reason || state.phase];
    showText(ui.status, message);
  }

  function clearInput() { held.clear(); queuedTrick = false; }
  function freeze() {
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    rafId = null;
    last = null;
    carry = 0;
    clearInput();
  }
  function request() {
    if (running && rafId === null && !document.hidden) rafId = window.requestAnimationFrame(update);
  }
  function update(now) {
    rafId = null;
    if (!running || document.hidden) { freeze(); return; }
    if (last !== null) carry += Math.min(100, Math.max(0, now - last));
    last = now;
    let state = drill.view();
    while (carry + 0.00001 >= ms && !state.done) {
      carry -= ms;
      const values = [...held.values()];
      const axis = Number(values.includes(1)) - Number(values.includes(-1));
      state = drill.step({ axis, trick: queuedTrick });
      queuedTrick = false;
    }
    draw(state);
    if (state.done) {
      running = false;
      ui.left.disabled = ui.right.disabled = true;
      showText(ui.start, "Try again");
      freeze();
    } else request();
  }

  ui.start.addEventListener("click", () => {
    freeze();
    drill = createAndOneDrill();
    running = true;
    ui.left.disabled = ui.right.disabled = false;
    showText(ui.start, "Restart drill");
    draw(drill.view());
    ui.left.focus?.({ preventScroll: true });
    request();
  });
  ui.trick.addEventListener("click", () => { if (running && !ui.trick.disabled) queuedTrick = true; });
  window.addEventListener("keydown", (e) => {
    if (!running || e.ctrlKey || e.metaKey || e.altKey) return;
    const direction = KEY_DIR[e.code];
    if (direction === -1 || direction === 1) {
      held.set("key:" + e.code, direction);
      e.preventDefault();
    } else if (e.code === "Space" && e.target !== ui.start) {
      e.preventDefault();
      if (!e.repeat && !ui.trick.disabled) queuedTrick = true;
    }
  });
  window.addEventListener("keyup", (e) => held.delete("key:" + e.code));
  window.addEventListener("blur", clearInput);
  document.addEventListener("visibilitychange", () => document.hidden ? freeze() : request());

  for (const [control, direction] of [[ui.left, -1], [ui.right, 1]]) {
    control.addEventListener("pointerdown", (e) => {
      if (!running || (e.pointerType === "mouse" && e.button !== 0)) return;
      held.set("pointer:" + e.pointerId, direction);
      control.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    for (const release of ["pointerup", "pointercancel", "lostpointercapture"]) {
      control.addEventListener(release, (e) => held.delete("pointer:" + e.pointerId));
    }
  }
}

if (typeof window !== "undefined" && typeof document !== "undefined") mountAndOne(window, document);
