import test from "node:test";
import assert from "node:assert/strict";
import { Input } from "../input.js";
import { worldSteerFor, loadSteeringPreference, saveSteeringPreference } from "../steering.js";

test("standard and inverted steer in opposite world directions without changing strength", () => {
  assert.equal(worldSteerFor(0.45, "standard"), -0.45);
  assert.equal(worldSteerFor(-0.45, "standard"), 0.45);
  assert.equal(worldSteerFor(0.45, "inverted"), 0.45);
  assert.equal(worldSteerFor(-0.45, "inverted"), -0.45);
  assert.equal(worldSteerFor(0.45, "unknown"), -0.45);
  assert.equal(worldSteerFor(0, "standard"), 0);
  assert.equal(worldSteerFor(20, "standard"), -1);
  assert.equal(worldSteerFor(Number.NaN, "inverted"), 0);
});

test("preference is standard by default, persists, and survives blocked storage", () => {
  const map = new Map();
  const storage = { getItem: key => map.get(key), setItem: (key, value) => map.set(key, value) };
  assert.equal(loadSteeringPreference(storage), "standard");
  assert.equal(saveSteeringPreference("inverted", storage), "inverted");
  assert.equal(loadSteeringPreference(storage), "inverted");
  assert.equal(saveSteeringPreference("bad input", storage), "standard");
  assert.equal(loadSteeringPreference(storage), "standard");
  const blocked = { getItem() { throw Error("read blocked"); }, setItem() { throw Error("write blocked"); } };
  assert.equal(loadSteeringPreference(blocked), "standard");
  assert.equal(saveSteeringPreference("inverted", blocked), "inverted");
});

test("quick horizontal swipe lasts for rendered frames and uses the selected orientation", () => {
  const controls = {
    keys: new Set(),
    joy: { active: false },
    swipe: { steer: 0.8, remaining: 0.18 },
    steeringMode: "standard",
    state: {},
  };
  const frame = () => Input.prototype.poll.call(controls, 0.06).x;
  assert.equal(frame(), -0.8);
  controls.steeringMode = "inverted";
  assert.equal(frame(), 0.8);
  assert.equal(frame(), 0.8);
  assert.equal(frame(), 0);
});
