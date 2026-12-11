import assert from "node:assert/strict";
import test from "node:test";
import { createCinemaRecorder } from "../tournament/cinema-replay.mjs";

const input = (overrides = {}) => ({
  physicsVersion: "race-v1",
  courseBytes: new Uint8Array([0x01, 0x02, 0x03]),
  seed: 128,
  tickRateHz: 30,
  sourceAliases: ["Street King", "Café.Hoops"],
  ...overrides,
});

const replay = (overrides) => {
  const recorder = createCinemaRecorder(input(overrides));
  recorder.record({ tick: 12, kind: "dunk", slot: 0 });
  recorder.record({ tick: 241, kind: "photo-finish", slot: 1 });
  return recorder.finish(241);
};

test("manifest is stable for equal authoritative inputs and distinguishes replay versions and course bytes", () => {
  const expected = replay();
  assert.deepEqual(replay(), expected);
  assert.match(expected.manifest.courseHash, /^[a-f0-9]{64}$/);
  assert.match(expected.manifest.digest, /^[a-f0-9]{64}$/);
  for (const overrides of [
    { physicsVersion: "race-v2" }, { seed: 129 }, { tickRateHz: 60 },
    { courseBytes: new Uint8Array([0x01, 0x02, 0x04]) },
  ]) assert.notEqual(replay(overrides).manifest.digest, expected.manifest.digest);
  assert.equal(expected.manifest.eventCount, 2);
  assert.equal(expected.manifest.truncated, false);
});

test("export allowlists public aliases and event fields, omitting closed slots and personal payloads", () => {
  const recorder = createCinemaRecorder(input({
    sourceAliases: ["Café.Hoops", null, "private@example.com", { accountId: "private-42" }, "Bad\u202eName"],
  }));
  assert.equal(recorder.record({ tick: 1, kind: "dunk", slot: 0, accountId: "private-42", ip: "192.0.2.42" }), true);
  for (const slot of [1, 2, 3, 4]) assert.equal(recorder.record({ tick: 2, kind: "dunk", slot }), false);
  const output = recorder.finish(3);
  const event = { tick: 1, kind: "dunk", alias: "Café.Hoops" };
  assert.deepEqual(output.events, [event]);
  assert.deepEqual(output.highlights, [event]);
  assert.doesNotMatch(JSON.stringify(output), /private-42|192\.0\.2|accountId|example\.com|slot/);
});

test("invalid ticks and arbitrary event types are discarded and a full log reports truncation", () => {
  const recorder = createCinemaRecorder(input({ eventCap: 2 }));
  assert.equal(recorder.record({ tick: 5, kind: "dunk", slot: 0 }), true);
  assert.equal(recorder.record({ tick: 5, kind: "dunk", slot: 0 }), false);
  for (const event of [
    null,
    { tick: 4, kind: "dunk", slot: 1 }, { tick: 5, kind: "toString", slot: 0 },
    { tick: 5, kind: "dunk", slot: -1 }, { tick: 54_001, kind: "collision", slot: 0 },
  ]) assert.equal(recorder.record(event), false);
  assert.equal(recorder.record({ tick: 5, kind: "collision", slot: 1 }), true);
  assert.equal(recorder.record({ tick: 5, kind: "dunk", slot: 0 }), false);
  assert.throws(() => recorder.finish(3), /finish tick/);
  assert.equal(recorder.record({ tick: 8, kind: "comeback-win", slot: 0 }), false);
  const output = recorder.finish(9);
  assert.equal(output.manifest.truncated, true);
  assert.equal(output.manifest.eventCount, 2);
  assert.equal(recorder.record({ tick: 10, kind: "collision", slot: 0 }), false);
  assert.equal(recorder.finish(10), output);
  assert.throws(() => output.events.push({}), TypeError);
});

test("highlight selection is bounded, prioritizes dunks, and suppresses nearby repeats", () => {
  const recorder = createCinemaRecorder(input({ highlightCap: 3 }));
  for (const [tick, kind, slot] of [
    [1, "collision", 0], [2, "dunk", 0], [3, "dunk", 0],
    [4, "photo-finish", 1], [61, "dunk", 0], [62, "dunk", 0],
    [63, "comeback-win", 1],
  ]) assert.equal(recorder.record({ tick, kind, slot }), true);
  assert.deepEqual(recorder.finish(63).highlights.map(({ tick }) => tick), [2, 62, 63]);
});

test("rejects oversize or malformed technical configuration", () => {
  for (const options of [{ courseBytes: new Uint8Array(2 * 1024 * 1024 + 1) }, { seed: -1 },
    { physicsVersion: "version@private" }, { tickRateHz: 120 }, { eventCap: 2049 },
    { highlightCap: 13 }, { sourceAliases: Array(101).fill("A") },
  ]) assert.throws(() => createCinemaRecorder(input(options)));
});
