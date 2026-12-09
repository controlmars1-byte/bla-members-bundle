import test from "node:test";
import assert from "node:assert/strict";
import { COURSE, COURSE_RECORD_KEY } from "../shared/course.js";
import { SIM } from "../shared/constants.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";
import { decodeGhost } from "../shared/race-ghost.js";
import { makeGhostPractice, PRACTICE_KEY, PRACTICE_STORAGE } from "../ghost-practice.js";

function harness(saved = new Map(), fail = false) {
  const elements = [], markers = [];
  globalThis.document = {
    createElement(tag) {
      const e = { tag, style: {}, children: [], append(...v) { this.children.push(...v); },
        setAttribute() {}, addEventListener(name, listener) { this[name] = listener; } };
      elements.push(e); return e;
    },
  };
  const THREE = {
    TorusGeometry: class {},
    MeshBasicMaterial: class {},
    Mesh: class { rotation = {}; position = { set: (...values) => { this.xyz = values; } }; },
  };
  const practice = makeGhostPractice({
    THREE, scene: { add: marker => markers.push(marker) }, settings: document.createElement("div"),
    formatTime: n => n.toFixed(2),
    getStorage: () => {
      if (fail) throw new Error("Local storage disabled");
      return { getItem: k => saved.get(k), setItem: (k, v) => saved.set(k, v) };
    },
  });
  return { practice, saved, markers, input: elements.find(e => e.tag === "input"), hint: elements.find(e => e.tag === "p") };
}

function select({ input }, checked) { input.checked = checked; input.change(); }

test("opt-in, persistence after reload, and visible noninteractive ghost", () => {
  const saved = new Map([[COURSE_RECORD_KEY, "112.05"]]);
  const first = harness(saved), p = { x: 0, y: 0, z: 0 };
  assert.equal(first.practice.seed, null);
  select(first, true);
  assert.equal(first.practice.seed, PRACTICE_KEY.seed);
  assert.match(first.hint.textContent, /Finish a run/);
  first.practice.begin(p);
  first.practice.sample(6, { ...p, z: 3 });
  assert.deepEqual(first.practice.finish(12, { ...p, z: 3840, finished: true }, false), { isBest: true, time: 12 * SIM.dt });
  assert.equal(saved.get(COURSE_RECORD_KEY), "112.05");

  const second = harness(saved);
  assert.equal(second.practice.seed, null);
  select(second, true);
  assert.match(second.hint.textContent, /Local ghost ready/);
  second.practice.begin(p);
  second.practice.render(4, p, true);
  const [ring] = second.markers;
  assert.equal(ring.name, "Personal best ghost");
  assert.equal(ring.visible, true);
  assert.deepEqual(ring.xyz, [0, 1.18, 2]);
  assert.deepEqual(p, {x: 0, y: 0, z: 0});
  second.practice.render(4, p, false);
  assert.equal(ring.visible, false);
  second.practice.begin(p);
  assert.equal(second.practice.finish(24, { ...p, z: 3840, finished: true }, false).isBest, false);
  second.practice.begin(p);
  assert.equal(second.practice.finish(30, { ...p, finished: true }, true).isBest, false);
  assert.equal(decodeGhost(saved.get(PRACTICE_STORAGE), PRACTICE_KEY).finishTick, 12);
});

test("blocked storage preserves play and shows an honest warning", () => {
  const h = harness(new Map(), true);
  const p = { x: 0, y: 0, z: 0 };
  select(h, true);
  h.practice.begin(p);
  assert.equal(h.practice.finish(12, { ...p, z: 3840, finished: true }, false).isBest, true);
  assert.match(h.hint.textContent, /could not be saved/);
  assert.equal(h.saved.size, 0);
});

test("actual solo simulation finishes twice on the same seed and leaves one identical trace", () => {
  const springs = COURSE.filter(o => o.type === "spring-pads");
  const sneakers = COURSE.filter(o => o.type === "sneaker-cannon");
  const h = harness();
  select(h, true);
  function run() {
    const p = makePlayerState("chef-curry", h.practice.seed);
    h.practice.begin(p);
    let tick = 0;
    for (; tick < Math.round(SIM.raceLimit/SIM.dt) && !p.finished;) {
      const spring = springs.find(o => p.z >= o.z-18 && p.z < o.z+o.gapZ);
      const lane = -11.65;
      const x = Math.abs(p.x-lane)<.13 ? 0 : Math.sign(lane-p.x);
      const jump = !!spring && p.grounded && p.z >= spring.z-3;
      const dive = sneakers.some(o => p.z>=o.z-4 && p.z<o.z+o.length+1) && p.grounded && !spring && p.diveCd<.01 && tick%12===0;
      const events = stepPlayer(p, { x, forward: 0, jump, dive }, tick * SIM.dt);
      h.practice.sample(++tick, p, events.includes("respawn"));
    }
    assert.equal(p.finished, true);
    assert.equal(p.z, SIM.courseLength);
    assert.equal(p.hits, 0);
    assert.equal(p.falls, 0);
    assert.equal(p.padSeed, PRACTICE_KEY.seed);
    return h.practice.finish(tick, p, false);
  }
  const first = run(), trace = h.saved.get(PRACTICE_STORAGE);
  const second = run();
  assert.equal(first.isBest, true);
  assert.equal(second.isBest, false);
  assert.equal(first.time, second.time);
  assert.equal(h.saved.get(PRACTICE_STORAGE), trace);
});
