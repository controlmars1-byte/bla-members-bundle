import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { COURSE_RECORD_KEY } from "../shared/course.js";
import { SIM } from "../shared/constants.js";
import { makeGhostPractice, PRACTICE_STORAGE } from "../ghost-practice.js";

// GD-05: the Ghost save notice must only follow a real, persisted Ghost Practice save,
// and each mode keeps writing to its own key only.
function setup() {
  const writes = [], saved = new Map(), els = [];
  globalThis.document = {
    getElementById() { return null; },
    createElement(tag) {
      const e = { tag, style: {}, attributes: {}, children: [], append(...v) { this.children.push(...v); },
        setAttribute(k, v) { this.attributes[k] = v; }, addEventListener(n, l) { this[n] = l; } };
      els.push(e); return e;
    },
  };
  document.body = document.createElement("body");
  const practice = makeGhostPractice({
    THREE: { TorusGeometry: class {}, MeshBasicMaterial: class {}, Mesh: class { constructor() { this.position = { set() {} }; this.rotation = {}; } } },
    scene: { add() {} }, settings: document.createElement("div"), formatTime: n => n.toFixed(2),
    toastTimers: { schedule: () => 1, cancel() {} },
    getStorage: () => ({ getItem: k => saved.get(k), setItem: (k, v) => { writes.push(k); saved.set(k, v); } }),
  });
  const input = els.find(e => e.tag === "input");
  const notice = els.find(e => e.id === "ghost-saved-toast");
  return { practice, writes, saved, input, notice };
}
const start = { x: 0, y: 0, z: 0 }, end = { x: 0, y: 0, z: SIM.courseLength, finished: true };

test("ordinary Solo (Ghost Practice off) never writes the Ghost key or shows the notice", () => {
  const h = setup();
  h.practice.begin(start);
  assert.ok(!h.practice.active);
  assert.equal(h.practice.finish(100, end, false), null);
  assert.deepEqual(h.writes, []);
  assert.equal(h.notice.hidden, true);
});

test("a Ghost Practice save writes only the Ghost key, never the Solo course record", () => {
  const h = setup();
  h.input.checked = true; h.input.change();
  h.practice.begin(start);
  const r = h.practice.finish(100, end, false);
  assert.equal(r.isBest, true);
  assert.deepEqual([...new Set(h.writes)], [PRACTICE_STORAGE]);
  assert.notEqual(PRACTICE_STORAGE, COURSE_RECORD_KEY);
  assert.equal(h.saved.has(COURSE_RECORD_KEY), false);
  assert.equal(h.notice.hidden, false);
});

test("Solo's own record write stays gated off whenever Ghost Practice handled the run", async () => {
  const main = await readFile(new URL("../main.js", import.meta.url), "utf8");
  const finish = main.slice(main.indexOf("function finishRun"), main.indexOf("ui.start.addEventListener"));
  assert.match(finish, /const practice = ghostPractice\.finish\(/);
  assert.match(finish, /if \(isBest && !practice\) \{[^}]*localStorage\.setItem\(COURSE_RECORD_KEY/);
  // Ghost Practice storage is only touched inside ghost-practice.js.
  assert.doesNotMatch(main, /PRACTICE_STORAGE/);
});
