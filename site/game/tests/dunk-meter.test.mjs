import test from "node:test";
import assert from "node:assert/strict";
import { createDunkMeter, reduceDunkMeter, dunkMeterView, DUNK_METER_RULES } from "../shared/dunk-meter.js";

const skill = (seq, tick, kind, sourceId, outcome = "success") => ({ seq, tick, kind, sourceId, outcome });
const hit = (seq, tick) => ({ seq, tick, kind: "collision" });
const dunk = (seq, tick, eligible = true) => ({ seq, tick, kind: "dunk", eligible });
const drive = (events, start = createDunkMeter()) =>
  events.reduce((result, event) => reduceDunkMeter(result.state, event), { state: start });
const charge = [
  skill(0, 0, "jump", "gap-a"),
  skill(1, 15, "dodge", "ball-a"),
  skill(2, 30, "trick", "ramp-a"),
  skill(3, 45, "dodge", "ball-b"),
];

test("resolved jumps, dodges and tricks award integers and saturate at 100", () => {
  const initial = createDunkMeter();
  const history = charge.map((_, index) => drive(charge.slice(0, index + 1), initial).state.charge);
  assert.deepEqual(history, [20, 45, 80, 100]);
  assert.deepEqual(dunkMeterView(drive(charge).state), { charge: 100, capacity: 100, ready: true });
  assert.equal(initial.charge, 0);
  assert.deepEqual(initial.usedOpportunities, []);
});

test("raw inputs, failed actions, malformed IDs, and prototype keys cannot charge", () => {
  const initial = createDunkMeter();
  for (const bad of [
    null, { seq: 0, tick: 0, kind: "jump-button" }, { seq: 0, tick: 0, kind: "trick" },
    skill(0, 0, "constructor", "gap"), skill(0, 0, "jump", ""), skill(0, 0, "trick", null),
    skill(0, 0, "trick", "a".repeat(97)), skill(-1, 0, "jump", "gap"), skill(0, 0.5, "dodge", "ball"),
    skill(0, Number.MAX_SAFE_INTEGER + 1, "dodge", "ball"), dunk(0, 1, "true"),
  ]) {
    assert.deepEqual(reduceDunkMeter(initial, bad), { state: initial, status: "invalid-event" });
  }
  const failed = drive([skill(0, 0, "jump", "gap", "failure")]);
  assert.equal(failed.status, "failed-skill");
  assert.equal(failed.state.charge, 0);
  assert.equal(reduceDunkMeter(failed.state, skill(0, 1, "jump", "gap")).status, "stale-event");
});

test("duplicate events, reordered ticks, and different moves reusing one opportunity cannot farm charge", () => {
  const once = drive([charge[0]]).state;
  assert.equal(reduceDunkMeter(once, charge[0]).status, "stale-event");
  const later = drive([charge[0], charge[1]]).state;
  assert.equal(reduceDunkMeter(later, skill(2, 14, "trick", "ramp")).status, "stale-event");
  assert.equal(reduceDunkMeter(later, skill(2, 60, "trick", "gap-a")).status, "opportunity-used");
  const spent = drive([...charge, dunk(4, 46)]).state;
  assert.equal(reduceDunkMeter(spent, skill(5, 100, "dodge", "gap-a")).status, "opportunity-used");
});

test("minimum charge interval tracks tick rate at both 30 and 60 Hz", () => {
  for (const tickRate of [30, 60]) {
    const start = createDunkMeter({ tickRate });
    const ticks = tickRate / 2;
    const attempt = drive([charge[0], skill(1, ticks - 1, "dodge", "ball")], start);
    assert.equal(attempt.status, "skill-cooldown");
    assert.equal(attempt.state.charge, 20);
    assert.equal(reduceDunkMeter(attempt.state, skill(1, ticks, "dodge", "ball")).status, "stale-event");
    const next = reduceDunkMeter(attempt.state, skill(2, ticks, "dodge", "ball"));
    assert.equal(next.status, "charged");
    assert.equal(next.state.charge, 45);
  }
});

test("collision gives zero points, rejects same-tick skill and blocks spend until recovery", () => {
  const sameTick = drive([hit(0, 10), skill(1, 10, "trick", "ramp")]);
  assert.equal(sameTick.status, "collision-lockout");
  assert.equal(sameTick.state.charge, 0);
  for (const tickRate of [30, 60]) {
    const full = drive(charge.map((event) => ({ ...event, tick: event.tick * (tickRate / 30) })),
      createDunkMeter({ tickRate })).state;
    const ticks = Math.ceil(tickRate * 0.75);
    const collided = reduceDunkMeter(full, hit(4, 100));
    assert.equal(collided.status, "collision-logged");
    assert.equal(collided.state.charge, 100);
    const locked = reduceDunkMeter(collided.state, dunk(5, 100 + ticks - 1));
    assert.equal(locked.status, "collision-lockout");
    const recovered = reduceDunkMeter(locked.state, dunk(6, 100 + ticks));
    assert.equal(recovered.status, "spent");
  }
});

test("only a full, eligible meter spends once; a later legitimate refill can spend again", () => {
  assert.equal(drive([dunk(0, 0)]).status, "not-ready");
  const full = drive(charge).state;
  const away = reduceDunkMeter(full, dunk(4, 46, false));
  assert.equal(away.status, "dunk-ineligible");
  assert.equal(away.state.charge, 100);
  const use = dunk(5, 47);
  const spent = reduceDunkMeter(away.state, use);
  assert.equal(spent.status, "spent");
  assert.equal(spent.state.charge, 0);
  assert.equal(reduceDunkMeter(spent.state, use).status, "stale-event");
  assert.equal(reduceDunkMeter(spent.state, dunk(6, 47)).status, "not-ready");
  const refill = charge.map((e) => ({ ...e, seq: e.seq + 7, tick: e.tick + 60, sourceId: e.sourceId + "-new" }));
  assert.equal(drive([...refill, dunk(11, 107)], spent.state).status, "spent");
});

test("state is replayable after snapshot serialization and isolated between racers and races", () => {
  const mid = drive(charge.slice(0, 2)).state;
  const tail = [...charge.slice(2), dunk(4, 46)];
  assert.deepEqual(drive(tail, JSON.parse(JSON.stringify(mid))), drive([...charge, dunk(4, 46)]));
  const fresh = createDunkMeter();
  assert.equal(fresh.version, DUNK_METER_RULES.version);
  assert.equal(fresh.charge, 0);
  assert.deepEqual(dunkMeterView(fresh), { charge: 0, capacity: 100, ready: false });
  for (const tickRate of [0, 1.1, 241, "30"]) assert.throws(() => createDunkMeter({ tickRate }), RangeError);
});

test("long sessions bound the one-time opportunity ledger without forgetting spent sources", () => {
  let state = createDunkMeter();
  for (let index = 0; index < DUNK_METER_RULES.opportunityLimit; index++) {
    const tick = index * 15;
    const credit = reduceDunkMeter(state, skill(index * 2, tick, "jump", "jump-" + index));
    assert.equal(credit.status, "charged");
    state = credit.state;
    if (dunkMeterView(state).ready) state = reduceDunkMeter(state, dunk(index * 2 + 1, tick)).state;
  }
  assert.equal(state.usedOpportunities.length, DUNK_METER_RULES.opportunityLimit);
  assert.equal(reduceDunkMeter(state, skill(512, 4000, "jump", "new")).status, "opportunity-limit");
  assert.equal(reduceDunkMeter(state, skill(512, 4000, "jump", "jump-0")).status, "opportunity-used");
});
