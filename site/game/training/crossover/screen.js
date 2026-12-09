import { createCrossoverDrill, createSteeringInput, CROSSOVER_TIERS, GATE_COUNT, STEP_HZ } from "./drill.js";

const STEP_MS = 1000 / STEP_HZ;
const percentX = (x) => (50 + x * 43) + "%";

export function mountCrossoverDrill(window, document) {
  const steering = createSteeringInput();
  const ui = Object.fromEntries([
    "start", "next", "left", "right", "chain", "multiplier", "progress", "approach", "gate", "kart", "prompt", "tier", "goal",
  ].map((id) => [id, document.getElementById(id)]));
  let tier = 1;
  let unlockedTier = 1;
  let running = false;
  let drill = null;
  let frameId = null;
  let previousAt = null;
  let elapsed = 0;

  const text = (element, value) => {
    if (element.textContent !== value) element.textContent = value;
  };
  function render(state) {
    text(ui.chain, String(state.chain));
    text(ui.multiplier, "×" + state.cosmeticMultiplier);
    text(ui.progress, state.gate + " / " + GATE_COUNT);
    text(ui.tier, "Tier " + state.tier + " · " + state.tierName);
    if (state.nextUnlocked) unlockedTier = Math.max(unlockedTier, state.tier + 1);
    const hasNext = state.tier < CROSSOVER_TIERS.length;
    const nextReady = hasNext && unlockedTier > state.tier;
    ui.next.hidden = !nextReady;
    ui.next.disabled = !nextReady;
    if (nextReady) text(ui.next, "Start Tier " + (state.tier + 1));
    text(ui.goal, nextReady ? "Tier " + (state.tier + 1) + " unlocked by a chain of " + state.chainTarget + "." :
      state.targetMet ? "Final tier mastered." : "Build a chain of " + state.chainTarget + " verified dodges. No time target.");
    ui.kart.style.setProperty("--x", percentX(state.x));
    ui.gate.hidden = state.done;
    ui.approach.value = state.done ? 1 : state.approach;
    if (state.done) {
      text(ui.prompt, "Drill complete. " + state.clears + " gate clears • best chain " + state.best + ".");
    } else {
      ui.gate.style.setProperty("--x", percentX(state.target));
      ui.gate.style.setProperty("--gate-width", (state.halfGate * 86) + "%");
      ui.gate.style.setProperty("--y", (8 + state.approach * 72) + "%");
      const side = state.target < 0 ? "left" : "right";
      const previous = state.lastResult === "clear" ? "Gate clear. " : state.lastResult === "miss" ? "Gate missed. " : "";
      text(ui.prompt, previous + "Steer " + side + ".");
    }
  }

  function pauseClock() {
    if (frameId !== null) window.cancelAnimationFrame(frameId);
    frameId = null;
    previousAt = null;
    elapsed = 0;
    steering.clear();
  }
  function schedule() {
    if (running && frameId === null && !document.hidden) frameId = window.requestAnimationFrame(frame);
  }
  function frame(at) {
    frameId = null;
    if (!running || document.hidden) {
      pauseClock();
      return;
    }
    if (previousAt !== null) elapsed += Math.max(0, Math.min(100, at - previousAt));
    previousAt = at;
    let state = drill.view();
    while (elapsed + 0.00001 >= STEP_MS && !state.done) {
      elapsed -= STEP_MS;
      state = drill.step(steering.axis());
    }
    render(state);
    if (state.done) {
      running = false;
      ui.left.disabled = true;
      ui.right.disabled = true;
      text(ui.start, "Play again");
      pauseClock();
    } else {
      schedule();
    }
  }

  function start() {
    pauseClock();
    drill = createCrossoverDrill(tier);
    running = true;
    ui.left.disabled = false;
    ui.right.disabled = false;
    text(ui.start, "Restart drill");
    render(drill.view());
    schedule();
  }

  window.addEventListener("keydown", (event) => {
    if (running && !event.metaKey && !event.ctrlKey && !event.altKey && steering.key(event.code, true)) {
      event.preventDefault();
    }
  });
  window.addEventListener("keyup", (event) => {
    if (steering.key(event.code, false) && running) event.preventDefault();
  });
  window.addEventListener("blur", () => steering.clear());
  document.addEventListener("visibilitychange", () => document.hidden ? pauseClock() : schedule());

  for (const [button, direction] of [[ui.left, -1], [ui.right, 1]]) {
    button.addEventListener("pointerdown", (event) => {
      if (!running || (event.pointerType === "mouse" && event.button !== 0)) return;
      steering.pointer(event.pointerId, direction);
      button.setPointerCapture?.(event.pointerId);
      event.preventDefault();
    });
    const release = (event) => steering.pointer(event.pointerId, 0);
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"]) {
      button.addEventListener(name, release);
    }
  }
  ui.start.addEventListener("click", start);
  ui.next.addEventListener("click", () => {
    if (tier >= unlockedTier) return;
    tier += 1;
    start();
    ui.start.focus?.();
  });
}

if (typeof window !== "undefined" && typeof document !== "undefined") mountCrossoverDrill(window, document);
