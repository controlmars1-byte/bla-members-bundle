import test from "node:test";
import assert from "node:assert/strict";
import { shouldOfferFinishShot as gate } from "../shot/offer-gate.js";

const ok = { dnf: false, practice: null, mode: "solo", finished: true, finishTime: 48.21, offered: false };

test("offers once after a valid natural Solo finish", () => { assert.equal(gate(ok), true); });
test("never offers on DNF (finishRun(true) means time ran out)", () => {
  assert.equal(gate({ ...ok, dnf: true }), false);
  assert.equal(gate({ ...ok, dnf: undefined }), false);
});
test("never offers in Ghost Practice", () => { assert.equal(gate({ ...ok, practice: { isBest: true, time: 40 } }), false); });
test("never offers in Bot Race or Online modes", () => {
  for (const mode of ["bot-race", "online", "ghost", ""]) assert.equal(gate({ ...ok, mode }), false, mode);
});
test("requires a settled finite finish time", () => {
  for (const finishTime of [NaN, 0, -1, Infinity, undefined]) assert.equal(gate({ ...ok, finishTime }), false, String(finishTime));
  assert.equal(gate({ ...ok, finished: false }), false);
});
test("duplicate finish events do not re-offer", () => { assert.equal(gate({ ...ok, offered: true }), false); });
test("no args is safe", () => { assert.equal(gate(), false); });
