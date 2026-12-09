import assert from "node:assert/strict";
import test from "node:test";
import { createTournamentWindows } from "../shared/tournament-windows.js";

const first = { id: "arena-a", checkInAtMs: 1000, startAtMs: 2000, endAtMs: 3000 };
const second = { id: "arena-b", checkInAtMs: 3000, startAtMs: 4000, endAtMs: 5000 };
const join = (windowId) => ({ mode: "tournament", windowId });

test("check-in is inclusive at open and exclusive at the exact scheduled start", () => {
  let time = 999;
  const windows = createTournamentWindows([first], { now: () => time });
  assert.deepEqual(windows.classifyJoin(join(first.id)),
    { eligible: false, reason: "not-open", phase: "upcoming" });
  time = 1000;
  const accepted = { eligible: true, route: "tournament", windowId: first.id, startAtMs: 2000 };
  assert.deepEqual(windows.classifyJoin(join(first.id)), accepted);
  time = 1999;
  assert.deepEqual(windows.classifyJoin(join(first.id)), accepted);
  time = 2000;
  assert.deepEqual(windows.classifyJoin(join(first.id)),
    { eligible: false, reason: "check-in-closed", phase: "in-progress" });
  time = 3000;
  assert.deepEqual(windows.classifyJoin(join(first.id)),
    { eligible: false, reason: "check-in-closed", phase: "elapsed" });
});

test("casual remains available, with no fallback or auto-admission in tournaments", () => {
  const empty = createTournamentWindows([], { now: () => { throw Error("clock unavailable"); } });
  assert.deepEqual(empty.classifyJoin({ mode: "casual", windowId: "ignored" }),
    { eligible: true, route: "casual" });
  assert.deepEqual(empty.classifyJoin(join("missing")), { eligible: false, reason: "unknown-window" });
  assert.deepEqual(empty.classifyJoin(), { eligible: false, reason: "unknown-mode" });
  const windows = createTournamentWindows([first, second], { now: () => 3100 });
  assert.equal(windows.classifyJoin(join(first.id)).eligible, false);
  assert.equal(windows.classifyJoin(join()).eligible, false);
  assert.equal(windows.classifyJoin(join(second.id)).eligible, true);
});

test("snapshot sorts configured windows, preserves adjacent boundaries, and samples the clock once", () => {
  let time = 1500, reads = 0;
  const source = { ...first };
  const windows = createTournamentWindows([second, source], { now: () => { reads++; return time; } });
  source.startAtMs = 500;
  const view = windows.snapshot();
  assert.equal(reads, 1);
  assert.deepEqual(view, { nowMs: 1500, current: { ...first, phase: "check-in" },
    next: { ...second, phase: "upcoming" } });
  view.current.startAtMs = 9;
  assert.equal(windows.snapshot().current.startAtMs, first.startAtMs);
  time = 3000;
  assert.equal(windows.snapshot().current.id, second.id);
  time = 5000;
  assert.deepEqual(windows.snapshot(), { nowMs: 5000, current: null, next: null });
});

test("rejects malformed, overlapping and duplicate configuration", () => {
  assert.throws(() => createTournamentWindows([first, first]), /duplicate/);
  assert.throws(() => createTournamentWindows([first, { ...second, checkInAtMs: 2999 }]), /overlap/);
  assert.throws(() => createTournamentWindows([{ ...first, startAtMs: 1000 }]), /increasing/);
  assert.throws(() => createTournamentWindows([{ ...first, endAtMs: "3000" }]), /milliseconds/);
  assert.throws(() => createTournamentWindows([{ ...first, id: "../../" }]), /window ID/);
  assert.throws(() => createTournamentWindows([], { now: () => NaN }).snapshot(), /Server clock/);
});
