import test from "node:test";
import assert from "node:assert/strict";
import {
  advanceTraining, createTraining, LESSONS,
  readStarterDismissed, writeStarterDismissed, STARTER_HINT_KEY,
} from "../starter-training/training.js";

const input = (options = {}) => ({ x: 0, jump: false, dive: false, ...options });
const drive = (...frames) => frames.reduce(advanceTraining, createTraining());

test("steer, jump, then dive, and only one lesson can advance per sampled frame", () => {
  assert.deepEqual(LESSONS, ["steer", "jump", "dive"]);
  const ordered = drive(input({ x: -0.5 }), input({ jump: true }), input({ dive: true }));
  assert.equal(ordered.step, 3);
  assert.equal(advanceTraining(ordered, input()), ordered);
  assert.equal(drive(input({ x: 1, jump: true, dive: true })).step, 1);
});

test("wrong-order or pre-held inputs and background jitter do not complete later steps", () => {
  for (const x of [0, 0.34, -0.34, NaN, Infinity, "1"]) {
    assert.equal(drive(input({ dive: true, jump: true, x })).step, 0);
  }
  assert.equal(drive(input({ jump: true }), input({ x: 1, jump: true }), input({ jump: true })).step, 1);
  assert.equal(drive(input({ x: 1 }), input({ dive: true }), input({ jump: true, dive: true }),
    input({ dive: true })).step, 2);
  assert.equal(drive(input({ x: 1 }), input({ jump: true, dive: true }), input(), input({ dive: true })).step, 3);
});

test("the device only persists one dismissal bit, with restart removing it", () => {
  const m = new Map();
  const storage = { getItem: (key) => m.get(key), setItem: (key, value) => m.set(key, value),
    removeItem: (key) => m.delete(key) };
  assert.equal(readStarterDismissed(storage), false);
  writeStarterDismissed(true, storage);
  assert.deepEqual([...m.entries()], [[STARTER_HINT_KEY, "1"]]);
  assert.equal(readStarterDismissed(storage), true);
  writeStarterDismissed(false, storage);
  assert.equal(m.size, 0);
  assert.equal(readStarterDismissed(storage), false);
});

test("storage errors degrade to in-memory use without blocking the starter practice", () => {
  const blocked = () => { throw new Error("Storage is disabled"); };
  const storage = { getItem: blocked, setItem: blocked, removeItem: blocked };
  assert.equal(readStarterDismissed(storage), false);
  assert.doesNotThrow(() => writeStarterDismissed(true, storage));
  assert.doesNotThrow(() => writeStarterDismissed(false, storage));
});
