import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { FINISH_Z, COURSE_RECORD_KEY } from "../shared/course.js";
import { SIM } from "../shared/constants.js";
import { makeLocalBotField, stepLocalBotField } from "../bot-race/field.js";
import { SPLIT_Z, SPLIT_COUNT, SPLIT_STORAGE, makeSplitTracker, isValidSplits, decodeSplits, encodeSplits,
  shouldSaveSplits, splitDelta, formatDelta, deltaTone } from "../shared/personal-best-splits.js";
import { makeSplitBoard } from "../split-board.js";

test("three evenly spaced splits plus the finish, on their own storage key", () => {
  assert.deepEqual(SPLIT_Z, [FINISH_Z * .25, FINISH_Z * .5, FINISH_Z * .75]);
  assert.equal(SPLIT_COUNT, 4);
  assert.notEqual(SPLIT_STORAGE, COURSE_RECORD_KEY);
  assert.match(SPLIT_STORAGE, /^lolnba\.splits\./);
});

test("tracker records each split once, in order, from a real course simulation", { timeout: 30000 }, () => {
  const f = makeLocalBotField(5, 7), sim = f.bots[0].sim, tr = makeSplitTracker();
  let t = 0, crossings = [];
  for (let i = 0; i < Math.round(SIM.raceLimit / SIM.dt) && !sim.finished; i++) {
    stepLocalBotField(f); t += SIM.dt;
    const k = tr.sample(sim.z, t); if (k >= 0) crossings.push(k);
  }
  assert.deepEqual(crossings, [0, 1, 2]);
  const all = tr.complete(sim.finishTime);
  assert.ok(isValidSplits(all));
  assert.equal(tr.sample(FINISH_Z, t + 1), -1, "no further splits after the third");
});

test("incomplete runs and bad data never produce a reference", () => {
  const tr = makeSplitTracker();
  tr.sample(SPLIT_Z[0], 30);
  assert.equal(tr.complete(120), null);
  for (const bad of ["", "{", "null", JSON.stringify({ v: 1, course: COURSE_RECORD_KEY, times: [1, 2, 3] }),
    JSON.stringify({ v: 1, course: "other", times: [1, 2, 3, 4] }), JSON.stringify({ v: 1, course: COURSE_RECORD_KEY, times: [1, 3, 2, 4] }),
    JSON.stringify({ v: 2, course: COURSE_RECORD_KEY, times: [1, 2, 3, 4] })]) assert.equal(decodeSplits(bad), null, bad);
  assert.deepEqual(decodeSplits(encodeSplits([30, 60, 90, 120], true)), { times: [30, 60, 90, 120], pb: true });
});

test("save rule: new Solo best, or the first complete run when no reference exists", () => {
  const times = [30, 60, 90, 120], stored = { times, pb: true };
  assert.equal(shouldSaveSplits({ times, isBest: true, stored }), true);
  assert.equal(shouldSaveSplits({ times, isBest: false, stored: null }), true);
  assert.equal(shouldSaveSplits({ times, isBest: false, stored }), false);
  assert.equal(shouldSaveSplits({ times: [30, 60], isBest: true, stored: null }), false);
});

test("deltas: -0.42s green, +0.31s red, ±0.00s neutral", () => {
  assert.equal(formatDelta(splitDelta([30.58], [31], 0)), "-0.42s");
  assert.equal(deltaTone(-0.42), "ahead");
  assert.equal(formatDelta(0.31), "+0.31s"); assert.equal(deltaTone(0.31), "behind");
  assert.equal(formatDelta(0.004), "±0.00s"); assert.equal(deltaTone(-0.004), "neutral");
  assert.equal(splitDelta([1], null, 0), null); assert.equal(formatDelta(null), "");
});

function fakeDom() {
  globalThis.document = { createElement(tag) {
    return { tag, hidden: false, dataset: {}, attributes: {}, children: [], textContent: "", className: "",
      setAttribute(k, v) { this.attributes[k] = v; }, append(...c) { this.children.push(...c); } };
  } };
}
function memoryStorage() { const m = new Map(), writes = []; return { m, writes, s: { getItem: k => m.get(k) ?? null, setItem: (k, v) => { writes.push(k); m.set(k, v); } } }; }

test("board: disabled runs (Bot Race / Ghost Practice) read and write nothing", () => {
  fakeDom(); const st = memoryStorage(), results = document.createElement("ol");
  const b = makeSplitBoard({ hud: document.createElement("div"), results, formatTime: String, getStorage: () => st.s, timers: { schedule: () => 1, cancel() {} } });
  b.begin(false);
  for (const z of [...SPLIT_Z, FINISH_Z]) b.sample(z, z / 30);
  assert.equal(b.finish({ dnf: false, finishTime: 128, isBest: true }), null);
  assert.deepEqual(st.writes, []); assert.equal(results.children.length, 0);
});

test("board: first run saves a reference; a faster PB replaces it; slower runs only compare", () => {
  fakeDom(); const st = memoryStorage(), hud = document.createElement("div"); let results = document.createElement("ol");
  const timers = { schedule: () => 1, cancel() {} };
  const b = makeSplitBoard({ hud, get results() { return results; }, formatTime: n => n.toFixed(2), getStorage: () => st.s, timers });
  const race = (ts, isBest, dnf = false) => { results = document.createElement("ol"); const bb = makeSplitBoard({ hud, results, formatTime: n => n.toFixed(2), getStorage: () => st.s, timers });
    bb.begin(true); SPLIT_Z.forEach((z, i) => bb.sample(z, ts[i])); return bb.finish({ dnf, finishTime: ts[3], isBest }); };
  const r1 = race([31, 62, 93, 124], true);
  assert.equal(r1.saved, true); assert.equal(r1.reference, null);
  assert.deepEqual(decodeSplits(st.m.get(SPLIT_STORAGE)).times, [31, 62, 93, 124]);
  const r2 = race([31.31, 62.5, 93.5, 125], false);
  assert.equal(r2.saved, false);
  assert.deepEqual(decodeSplits(st.m.get(SPLIT_STORAGE)).times, [31, 62, 93, 124]);
  const deltas = results.children.filter(li => li.className === "split-row").map(li => li.children[0].children[0]);
  assert.deepEqual(deltas.map(e => [e.textContent.trim(), e.dataset.tone]), [["+0.31s","behind"],["+0.50s","behind"],["+0.50s","behind"],["+1.00s","behind"]]);
  const r3 = race([30.58, 61, 92, 123], true);
  assert.equal(r3.saved, true);
  assert.deepEqual(decodeSplits(st.m.get(SPLIT_STORAGE)).times, [30.58, 61, 92, 123]);
  assert.equal(race([30, 60, 90, 120], true, true), null, "DNF never saves");
  assert.deepEqual([...new Set(st.writes)], [SPLIT_STORAGE], "only the split key is ever written");
  void b;
});

test("main.js wiring is read-only and limited to ordinary Solo", async () => {
  const s = await readFile(new URL("../main.js", import.meta.url), "utf8");
  assert.match(s, /splitBoard\.begin\(!botField && !ghostPractice\.active\);/);
  assert.match(s, /splitBoard\.sample\(p\.z, raceTime\);/);
  assert.match(s, /if \(!practice\) splitBoard\.finish\(\{ dnf, finishTime: t, isBest \}\);/);
  const finish = s.slice(s.indexOf("function finishRun"), s.indexOf("ui.start.addEventListener"));
  assert.ok(finish.indexOf("splitBoard.finish") > finish.indexOf("updateLocalBotResults();\n    return;"), "Bot Race returns before splits");
  const src = await readFile(new URL("../split-board.js", import.meta.url), "utf8") + await readFile(new URL("../shared/personal-best-splits.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /fetch\(|XMLHttpRequest|sendBeacon|WebSocket|setItem\(COURSE_RECORD_KEY/);
});
