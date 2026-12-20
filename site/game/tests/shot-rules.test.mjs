import test from "node:test";
import assert from "node:assert/strict";
import { createSoloShotRun, normaliseShotInput, SHOT_RULES } from "../shot/finish-shot.js";

const button = (aim = 0, power = 0.55) => ({ type: "button", aim, power });
const flick = (overrides = {}) => ({ type: "flick", dx: 0, dy: -55, width: 100, height: 100, pressedAt: 130, ...overrides });
const move = (kind, sourceId, outcome = SHOT_RULES.meter.events[kind].outcome) => ({ kind, sourceId, outcome });
const open = (run = createSoloShotRun()) => {
  assert.equal(run.openFinishShot("finish-1", 100).accepted, true);
  return run;
};
const fill = (run = createSoloShotRun()) => {
  for (const [kind, sourceId, tick] of [["jump", "hoop1", 7], ["dodge", "ball1", 8], ["trick", "trick1", 10], ["jump", "gap2", 16]]) {
    assert.equal(run.creditCompletedMove(move(kind, sourceId), tick).accepted, true);
  }
  assert.equal(run.snapshot().meter, 100);
  return run;
};
const fire = (r, input = button(), tick = 136, action = "shot") => r.resolveFinishShot("finish-1", action, input, tick);

test("flick strength uses the smaller pad dimension and preserves direction", () => {
  assert.deepEqual(normaliseShotInput(flick(), 136), { accepted: true, forward: true, power: 0.55, aim: 0 });
  assert.deepEqual(normaliseShotInput(flick({ width: 400, height: 200, dy: -110 }), 136), normaliseShotInput(flick(), 136));
  const diagonal = normaliseShotInput(flick({ dx: 30, dy: -55 }), 136);
  assert.ok(diagonal.power > 0.55 && diagonal.aim > SHOT_RULES.normal.maxAim);
  assert.equal(normaliseShotInput(flick({ dy: 55 }), 136).forward, false);
  assert.equal(normaliseShotInput(flick({ dx: Number.MAX_VALUE, dy: -55 }), 136).power, 1);
  assert.deepEqual(normaliseShotInput(button(-4, 20), 136), { accepted: true, forward: true, power: 1, aim: 2 });
});

test("tiny drags, malformed inputs and invalid temporal flicks cannot resolve a shot", () => {
  const r = open();
  assert.equal(fire(r, flick({ dy: -11 })).reason, "too-small");
  assert.equal(fire(r, flick({ dx: 0, dy: -12 })).shot.result, "miss"); // exact minimum is a weak shot
  const fresh = open();
  assert.equal(fire(fresh, flick({ dx: NaN })).reason, "invalid-input");
  assert.equal(fire(fresh, flick({ width: 0 })).reason, "invalid-input");
  assert.equal(fire(fresh, flick({ pressedAt: 137 })).reason, "invalid-flick-duration");
  assert.equal(fire(fresh, flick({ pressedAt: 117 })).reason, "invalid-flick-duration");
  assert.equal(fire(fresh, flick({ pressedAt: 99 }), 110).reason, "flick-started-before-open");
  assert.equal(fresh.snapshot().shot, null);
  assert.equal(fire(fresh, flick({ pressedAt: 118 })).shot.result, "perfect"); // 18 ticks exactly
  assert.equal(fire(open(), flick({ pressedAt: 136 })).shot.result, "perfect"); // same tick is a real fast flick
});

test("Perfect Release needs timing plus aim and produces green flame only on a good shot", () => {
  let shot = fire(open()).shot;
  assert.deepEqual(shot, { result: "perfect", timing: "perfect", releaseCue: "green-flame", reason: "made", points: 3, meter: 0, tick: 136 });
  shot = fire(open(), button(0.8)).shot;
  assert.equal(shot.timing, "perfect");
  assert.equal(shot.result, "miss");
  assert.equal(shot.releaseCue, null);
  assert.equal(shot.points, 0);
  shot = fire(open(), button(0.35)).shot;
  assert.equal(shot.result, "normal");
  assert.equal(shot.releaseCue, null);
  assert.equal(shot.points, 2);
  assert.equal(fire(open(), flick({ dy: 70 })).shot.result, "miss");
  assert.equal(fire(open(), flick({ dy: -300 })).shot.result, "miss");
});

test("launch, made, and exact Perfect Release window boundaries are inclusive", () => {
  for (const tick of [133, 139]) assert.equal(fire(open(), button(), tick).shot.result, "perfect");
  for (const tick of [126, 132, 140, 146]) assert.equal(fire(open(), button(), tick).shot.result, "normal");
  for (const tick of [100, 125, 147, 190]) assert.equal(fire(open(), button(), tick).shot.reason, "timing");
  assert.equal(fire(open(), button(), 191).shot.reason, "expired");
  const r = open();
  assert.deepEqual(r.preview(136), { timing: "perfect", canDunk: false });
  assert.equal(r.preview(191), null);
  assert.equal(r.advance(190).shot, null);
  assert.equal(r.advance(191).shot.reason, "expired");
  assert.equal(r.advance(192).shot.result, "miss");
  assert.equal(r.snapshot().awarded, 0);
});

test("input hold, replays, another opportunity ID and stale ticks do not duplicate scoring", () => {
  const run = open();
  assert.equal(run.openFinishShot("finish-2", 101).reason, "already-opened");
  assert.equal(run.resolveFinishShot("finish-2", "shot", button(), 136).reason, "wrong-opportunity");
  assert.equal(run.advance(135).accepted, true);
  assert.equal(fire(run, button(), 134).reason, "stale-tick");
  assert.equal(fire(run, button(), 136).shot.points, 3);
  assert.equal(fire(run, button(), 136).reason, "already-resolved");
  assert.equal(fire(run, button(), 140).reason, "already-resolved");
  assert.equal(run.snapshot().awarded, 3);
});

test("meter only accrues for distinct completed opportunities, never presses or replays", () => {
  const r = createSoloShotRun();
  assert.equal(r.creditCompletedMove(move("jump", "a", "pressed"), 2).reason, "move-not-completed");
  assert.equal(r.creditCompletedMove({ kind: "button", sourceId: "a", outcome: "landed-clear" }, 2).reason, "invalid-move");
  assert.equal(r.creditCompletedMove({ kind: "__proto__", sourceId: "a", outcome: "landed-clear" }, 2).reason, "invalid-move");
  assert.equal(r.creditCompletedMove(move("jump", "a"), 4).charge, 20);
  assert.equal(r.creditCompletedMove(move("jump", "a"), 10).reason, "already-credited");
  assert.equal(r.creditCompletedMove(move("dodge", "a"), 10).reason, "already-credited"); // same physical event, different action
  assert.equal(r.creditCompletedMove(move("jump", "b"), 5).reason, "move-too-close");
  assert.equal(r.creditCompletedMove(move("jump", "b"), 3).reason, "stale-tick");
  assert.equal(r.creditCompletedMove(move("jump", "b"), 10).charge, 20); // exact 6 tick guard
  assert.equal(r.creditCompletedMove(move("dodge", "c"), 10).charge, 25);
  assert.equal(r.creditCompletedMove(move("trick", "d"), 10).charge, 35);
  assert.equal(r.creditCompletedMove(move("dodge", "e"), 16).charge, 0);
  assert.equal(r.snapshot().meter, 100);
  open(r);
  assert.equal(r.creditCompletedMove(move("dodge", "f"), 101).reason, "course-finished");
});

test("only a successful dunk spends meter; a miss or insufficient meter cannot spend it", () => {
  let r = open();
  assert.equal(fire(r, button(), 136, "dunk").reason, "meter-not-full");
  assert.equal(r.snapshot().shot, null);
  assert.equal(fire(r).shot.result, "perfect");

  r = open(fill());
  assert.equal(r.preview(136).canDunk, true);
  const miss = fire(r, button(0.8), 136, "dunk").shot;
  assert.equal(miss.result, "miss");
  assert.equal(miss.releaseCue, null);
  assert.equal(r.snapshot().meter, 100);
  assert.equal(fire(r, button(), 137, "dunk").reason, "already-resolved");

  r = open(fill());
  assert.equal(fire(r, button(), 136).shot.result, "perfect");
  assert.equal(r.snapshot().meter, 100);
  r = open(fill());
  assert.equal(fire(r, button(), 136, "dunk").shot.points, 4);
  assert.equal(r.snapshot().shot.releaseCue, "green-flame");
  assert.equal(r.snapshot().meter, 0);
  assert.equal(fire(r, button(), 137, "dunk").reason, "already-resolved");
  assert.equal(r.snapshot().awarded, 4);
});

test("accessible aim/power and matching flick use identical scoring; no ambient clocks, RNG, or network", () => {
  const oldFetch = globalThis.fetch;
  const oldRandom = Math.random;
  const oldNow = Date.now;
  const forbidden = () => { throw Error("deterministic rules cannot use ambient I/O"); };
  globalThis.fetch = Math.random = Date.now = forbidden;
  try {
    const a = fire(open(fill()), button(), 136, "dunk");
    const b = fire(open(fill()), flick(), 136, "dunk");
    assert.deepEqual(a, b);
    assert.equal(fire(open(fill()), flick(), 146, "dunk").shot.releaseCue, null);
  } finally {
    globalThis.fetch = oldFetch;
    Math.random = oldRandom;
    Date.now = oldNow;
  }
});
