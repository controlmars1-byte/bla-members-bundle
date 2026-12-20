import test from "node:test";
import assert from "node:assert/strict";
import { CROSSOVER_TIERS, GATE_COUNT, STEP_HZ, createCrossoverDrill, createSteeringInput } from "../training/crossover/drill.js";
import { mountCrossoverDrill } from "../training/crossover/screen.js";

test("lateral movement through all eight alternating gates builds but does not exceed ×2", () => {
  const drill = createCrossoverDrill();
  let state = drill.view();
  for (let i = 0; i < 600 && !state.done; i += 1) {
    const delta = state.target - state.x;
    state = drill.step(Math.abs(delta) > 0.03 ? Math.sign(delta) : 0);
  }
  assert.equal(state.done, true);
  assert.equal(state.clears, GATE_COUNT);
  assert.equal(state.best, 5);
  assert.equal(state.cosmeticMultiplier, 2);
  assert.deepEqual(drill.step(1), state);
});

test("no movement never earns a dodge; a missed gate breaks an earned chain", () => {
  const hint = (d, axis, ticks) => { for (let i = 0; i < ticks; i += 1) d.step(axis); return d.view(); };
  const idle = createCrossoverDrill();
  assert.equal(hint(idle, 0, 600).clears, 0);
  const drill = createCrossoverDrill();
  hint(drill, -1, 13);
  assert.equal(hint(drill, 0, 47).chain, 1);
  const miss = hint(drill, 0, 52);
  assert.equal(miss.lastResult, "miss");
  assert.equal(miss.chain, 0);
  assert.equal(miss.cosmeticMultiplier, 1);
});

test("keyboard repeat is idempotent and opposed inputs cancel until release or clear", () => {
  const input = createSteeringInput();
  for (let i = 0; i < 200; ++i) input.key("ArrowLeft", true);
  assert.equal(input.axis(), -1);
  input.pointer(42, 1);
  assert.equal(input.axis(), 0);
  input.key("ArrowLeft", false);
  assert.equal(input.axis(), 1);
  input.pointer(42, 0);
  assert.equal(input.axis(), 0);
  input.key("KeyD", true);
  input.clear();
  assert.equal(input.axis(), 0);
});

function harness() {
  const target = () => {
    const handlers = new Map();
    return {
      addEventListener(name, callback) { handlers.set(name, callback); },
      emit(name, input = {}) {
        let prevented = false;
        handlers.get(name)?.({ ...input, preventDefault() { prevented = true; } });
        return prevented;
      },
    };
  };
  const nodes = new Map();
  const byId = (id) => {
    if (!nodes.has(id)) {
      const style = new Map();
      const n = { ...target(), textContent: "", style: { setProperty: style.set.bind(style) }, css: style };
      nodes.set(id, n);
    }
    return nodes.get(id);
  };
  const doc = { ...target(), getElementById: byId, hidden: false };
  let seq = 0;
  let time = 0;
  const frames = new Map();
  const win = {
    ...target(),
    requestAnimationFrame(callback) { frames.set(++seq, callback); return seq; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  const frame = (count) => {
    for (let i = 0; i < count; ++i) {
      time += 1000 / STEP_HZ;
      const scheduled = [...frames.values()];
      frames.clear();
      scheduled.forEach((callback) => callback(time));
    }
  };
  mountCrossoverDrill(win, doc);
  return { win, doc, frame, byId, frames };
}

test("page loop, keys and touch gate inputs update the HUD, pause safely and restart", () => {
  const { win, doc, frame, byId, frames } = harness();
  const text = (id) => byId(id).textContent;
  byId("start").emit("click");
  frame(1); // Establish the requestAnimationFrame clock.
  assert.equal(text("prompt"), "Steer left.");
  assert.equal(win.emit("keydown", { code: "KeyA" }), true);
  frame(13);
  win.emit("keyup", { code: "KeyA" });
  frame(47);
  assert.equal(text("chain"), "1");
  assert.equal(text("progress"), "1 / 8");
  assert.equal(text("prompt"), "Gate clear. Steer right.");

  assert.equal(byId("right").emit("pointerdown", { pointerType: "touch", pointerId: 2 }), true);
  frame(26);
  byId("right").emit("pointercancel", { pointerId: 2 });
  // A hidden training tab freezes its own clock; returning does not jump gates.
  doc.hidden = true;
  doc.emit("visibilitychange");
  frame(380);
  assert.equal(text("progress"), "1 / 8");
  doc.hidden = false;
  doc.emit("visibilitychange");
  frame(27);
  assert.equal(text("multiplier"), "×1.25");
  assert.equal(text("progress"), "2 / 8");
  frame(52);
  assert.equal(text("chain"), "0");
  assert.equal(text("prompt"), "Gate missed. Steer right.");

  frame(52 * 5);
  assert.equal(text("start"), "Play again");
  assert.match(text("prompt"), /2 gate clears • best chain 2/);
  assert.equal(byId("gate").hidden, true);
  assert.equal(byId("left").disabled, true);
  assert.equal(frames.size, 0);

  byId("start").emit("click");
  assert.equal(text("chain"), "0");
  assert.equal(text("progress"), "0 / 8");
  assert.equal(byId("left").disabled, false);
  assert.equal(byId("gate").hidden, false);
});

test("unlock conditions count verified consecutive dodges, not elapsed time or total clears", () => {
  const replay = (tier, waitRatio, skipOdds) => {
    const drill = createCrossoverDrill(tier);
    let state = drill.view();
    let unlocking = null;
    for (let tick = 0; tick < 600 && !state.done; tick += 1) {
      const aim = skipOdds && state.gate % 2 ? 0 : state.target;
      const delta = aim - state.x;
      state = drill.step(state.approach >= waitRatio && Math.abs(delta) > 0.03 ? Math.sign(delta) : 0);
      if (state.targetMet && !unlocking) unlocking = state;
    }
    return { state, unlocking };
  };
  for (const wait of [0, 0.35]) {
    for (let tier = 1; tier <= CROSSOVER_TIERS.length; tier += 1) {
      const { state, unlocking } = replay(tier, wait, false);
      assert.equal(unlocking.clears, CROSSOVER_TIERS[tier - 1].chainTarget);
      assert.equal(unlocking.done, false);
      assert.equal(unlocking.nextUnlocked, tier < CROSSOVER_TIERS.length);
      assert.equal(state.targetMet, true);
    }
  }
  const brokenRun = replay(1, 0, true);
  assert.equal(brokenRun.state.clears, 4);
  assert.equal(brokenRun.state.best, 1);
  assert.equal(brokenRun.state.nextUnlocked, false);
  assert.equal(brokenRun.unlocking, null);
  assert.throws(() => createCrossoverDrill(4), RangeError);
});

test("the page cannot open the next tier until its chain is earned", () => {
  const { win, frame, byId } = harness();
  const text = (id) => byId(id).textContent;
  const steerThenWait = (code, moving, waiting) => {
    win.emit("keydown", { code });
    frame(moving);
    win.emit("keyup", { code });
    frame(waiting);
  };
  byId("start").emit("click");
  frame(1);
  assert.match(text("tier"), /Tier 1/);
  assert.equal(byId("next").hidden, true);
  byId("next").emit("click");
  assert.match(text("tier"), /Tier 1/);
  steerThenWait("ArrowLeft", 13, 47);
  steerThenWait("ArrowRight", 26, 26);
  assert.equal(byId("next").disabled, true);
  steerThenWait("ArrowLeft", 26, 26);
  assert.equal(text("chain"), "3");
  assert.match(text("goal"), /Tier 2 unlocked/);
  assert.equal(byId("next").disabled, false);
  byId("next").emit("click");
  assert.match(text("tier"), /Tier 2/);
  assert.equal(text("chain"), "0");
  assert.match(text("goal"), /chain of 4/);
  assert.equal(byId("next").hidden, true);
});
