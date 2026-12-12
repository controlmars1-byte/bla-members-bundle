import test from "node:test";
import assert from "node:assert/strict";
import { CROSSOVER_COMBO, createCrossoverCombo } from "../shared/crossover-combo.js";

const move = (id, direction) => ({ completedDodge: { id, direction } });
const start = (tickRate = 30) => createCrossoverCombo({ tickRate });

test("alternate actual dodge events and keep the presentation bonus capped", () => {
  const combo = start();
  for (let i = 0; i < 8; i += 1) {
    const result = combo.step(i * 10, move(i + 1, i % 2 ? "right" : "left"));
    assert.equal(result.changed, "dodge");
    assert.equal(result.chain, Math.min(i + 1, CROSSOVER_COMBO.maxChain));
    assert.equal(result.cosmeticMultiplier, Math.min(1 + i * 0.25, CROSSOVER_COMBO.maxMultiplier));
  }
});

test("raw input, same direction, duplicate ID and older ID never pad or refresh a combo", () => {
  const combo = start();
  assert.equal(combo.step(0, { input: { x: 1 }, direction: "right", id: 1 }).chain, 0);
  const first = combo.step(1, move(10, "left"));
  assert.equal(combo.step(9, move(11, "left")).expiresAtTick, first.expiresAtTick);
  assert.equal(combo.step(10, move(11, "right")).chain, 1);
  assert.equal(combo.step(11, move(8, "right")).chain, 1);
  assert.equal(combo.step(12, move(12, "right")).chain, 2);
});

test("rapid events within the minimum spacing are consumed without contributing", () => {
  const combo = start(60);
  const first = combo.step(0, move(1, "left"));
  assert.equal(combo.step(1, move(2, "right")).expiresAtTick, first.expiresAtTick);
  assert.equal(combo.step(14, move(2, "right")).chain, 1);
  assert.equal(combo.step(15, move(3, "right")).chain, 2);
});

test("fixed-step expiry behaves at both candidate server rates", () => {
  for (const hz of [30, 60]) {
    const n = Math.ceil(hz * CROSSOVER_COMBO.windowSeconds);
    const combo = start(hz);
    assert.equal(combo.step(0, move(1, "left")).expiresAtTick, n);
    assert.equal(combo.step(n - 1).chain, 1);
    assert.equal(combo.step(n, move(2, "right")).chain, 1);
    assert.equal(combo.step(n * 2).cosmeticMultiplier, 1);
  }
});

test("falls and crashes reset, win over same-tick dodges, and don't revive replayed IDs", () => {
  for (const interrupt of ["fall", "crash"]) {
    const combo = start();
    combo.step(0, move(1, "right"));
    combo.step(10, move(2, "left"));
    assert.deepEqual(combo.step(20, { ...move(3, "right"), interrupt }), {
      chain: 0,
      direction: null,
      expiresAtTick: null,
      cosmeticMultiplier: 1,
      changed: "reset",
    });
    assert.equal(combo.step(21, move(3, "right")).chain, 0);
    assert.equal(combo.step(30, move(4, "right")).chain, 1);
  }
});

test("invalid signals cannot contribute and callers cannot backdate ticks", () => {
  const combo = start();
  assert.equal(combo.step(0, move(1, "forward")).chain, 0);
  assert.equal(combo.step(1, move(-1, "left")).chain, 0);
  assert.equal(combo.step(2, move(1, "left")).chain, 1);
  assert.throws(() => combo.step(1), RangeError);
  assert.throws(() => combo.step(2), RangeError);
  assert.throws(() => combo.step(NaN), RangeError);
  assert.throws(() => start(0), RangeError);
});

test("identical replay events yield identical results and no state leaks across racers or rounds", () => {
  const replay = () => {
    const combo = start();
    return [combo.step(0, move(1, "left")), combo.step(10, move(2, "right")), combo.step(20, { interrupt: "fall" })];
  };
  const a = start();
  const b = start();
  a.step(0, move(1, "left"));
  assert.equal(b.step(0).chain, 0);
  a.view().chain = 999;
  assert.equal(a.view().chain, 1);
  assert.deepEqual(replay(), replay());
});
