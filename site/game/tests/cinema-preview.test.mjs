import assert from "node:assert/strict";
import test from "node:test";
import { createCinemaRecorder } from "../tournament/cinema-replay.mjs";
import { readReplay, formatTick, SAMPLE_REPLAY, MAX_FILE_BYTES } from "../kingz-cinema/preview.js";

test("server module export feeds the browser model without leaking metadata fields", () => {
  const recorder = createCinemaRecorder({
    tickRateHz: 60, seed: 12, physicsVersion: "private-v1", courseBytes: new Uint8Array([2]),
    sourceAliases: ["Café Hoops"],
  });
  recorder.record({ tick: 90, kind: "dunk", slot: 0 });
  const output = JSON.parse(JSON.stringify(recorder.finish(120)));
  output.accountId = "private-42";
  output.events[0].slot = 0;
  output.highlights[0].accountId = "private-42";
  const expected = [{ tick: 90, kind: "dunk", alias: "Café Hoops", label: "Dunk" }];
  const preview = readReplay(JSON.stringify(output));
  assert.deepEqual(preview.events, expected);
  assert.deepEqual(preview.highlights, expected);
  assert.equal(preview.finishTick, 120);
  assert.doesNotMatch(JSON.stringify(preview), /private-42|accountId|slot/);
});

test("sample is bounded and readable; times format correctly for either tick rate", () => {
  const sample = readReplay(JSON.stringify(SAMPLE_REPLAY));
  assert.equal(sample.events.length, 7);
  assert.equal(sample.finishTick, 7217);
  assert.equal(formatTick(3666, 60), "01:01.1");
  assert.equal(formatTick(1833, 30), "01:01.1");
});

test("reject malformed, oversize, unrecognized, out-of-order and disguised personal payloads", () => {
  const altered = (mutate) => {
    const value = JSON.parse(JSON.stringify(SAMPLE_REPLAY));
    mutate(value);
    return JSON.stringify(value);
  };
  assert.throws(() => readReplay("X".repeat(MAX_FILE_BYTES + 1)), /too large/);
  assert.throws(() => readReplay("{"), /invalid|valid JSON/);
  assert.throws(() => readReplay(altered((r) => { r.manifest.eventCount++; })), /supported Cinema/);
  assert.throws(() => readReplay(altered((r) => { r.events[0].kind = "a-custom-event"; })), /unsupported event/);
  assert.throws(() => readReplay(altered((r) => { r.events[0].alias = "<svg onload=alert(1)>"; })), /unsupported event/);
  assert.throws(() => readReplay(altered((r) => { r.events.reverse(); })), /out of order/);
  assert.throws(() => readReplay(altered((r) => { r.highlights[0].alias = "Not in race"; })), /not in the event timeline/);
  assert.throws(() => readReplay(altered((r) => { r.highlights[1] = r.highlights[0]; })), /not in the event timeline/);
});
