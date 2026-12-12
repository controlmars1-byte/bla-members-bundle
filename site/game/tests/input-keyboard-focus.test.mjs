import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";

// input.js imports only steering.js and touches window/document inside bind(), so the
// predicate can be imported without a browser.
const { keepsNativeKey } = await import("../input.js");

function el(matches, overlay = true) {
  const node = {
    closest(sel) {
      const parts = sel.split(",").map(s => s.trim());
      if (parts.some(s => s === "#overlay" || s === ".overlay")) return overlay ? {} : null;
      return parts.some(s => matches.includes(s.split(/[\[:]/)[0])) ? node : null;
    },
  };
  return node;
}

test("menu selects, checkboxes and text fields keep every native key", () => {
  for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Enter", "r", "a"]) {
    assert.equal(keepsNativeKey({ key, target: el(["select"]) }), true, "select " + key);
    assert.equal(keepsNativeKey({ key, target: el(["input"]) }), true, "input " + key);
  }
});

test("Space and Enter activate overlay buttons and links instead of jumping", () => {
  for (const key of [" ", "Enter"]) {
    assert.equal(keepsNativeKey({ key, target: el(["button"]) }), true);
    assert.equal(keepsNativeKey({ key, target: el(["a"]) }), true);
  }
  // Steering keys on a focused overlay button still reach the game (no menu meaning).
  assert.equal(keepsNativeKey({ key: "ArrowLeft", target: el(["button"]) }), false);
});

test("in-race touch buttons and the page itself still drive the kart", () => {
  assert.equal(keepsNativeKey({ key: " ", target: el(["button"], false) }), false, "JUMP button focused after a mouse click");
  assert.equal(keepsNativeKey({ key: " ", target: el([], false) }), false, "body/canvas");
  assert.equal(keepsNativeKey({ key: " ", target: null }), false);
  assert.equal(keepsNativeKey({ key: " ", target: {} }), false, "window-like target without closest()");
});

test("the existing steering selector exemption is preserved", () => {
  const steering = { closest: () => null };
  assert.equal(keepsNativeKey({ key: "ArrowDown", target: steering }, steering), true);
});

test("Input uses the predicate and releases held input when the tab is hidden", async () => {
  const s = await readFile(new URL("../input.js", import.meta.url), "utf8");
  assert.match(s, /if \(keepsNativeKey\(e, this\.steeringControl\)\) return;/);
  assert.match(s, /addEventListener\?\.\("visibilitychange"[\s\S]*?document\.hidden\) releaseAll\(\)/);
  assert.match(s, /addEventListener\("blur", releaseAll\)/);
});
