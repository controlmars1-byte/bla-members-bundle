import test from "node:test";
import assert from "node:assert/strict";
import { STARTER_POWER as POWER, createStarterPowerRound } from "../shared/starter-powerups.js";

const human = { id: "p1", active: true, human: true };
const rival = { id: "p2", active: true, human: true };
const bot = { id: "bot", active: true, human: false };
const placements = () => [
  { id: "turbo1", kind: POWER.TURBO },
  { id: "turbo2", kind: POWER.TURBO },
  { id: "banana1", kind: POWER.BANANA },
  { id: "banana2", kind: POWER.BANANA },
  { id: "shield1", kind: POWER.SHIELD },
  { id: "shield2", kind: POWER.SHIELD },
];
const round = (tickRate = 60) => createStarterPowerRound({ tickRate, pickups: placements() });
const placeBanana = (race, pickup = "banana1") => {
  assert.equal(race.collect(human, pickup).ok, true);
  const result = race.use(human, { dropPosition: { x: -1, z: 200 } });
  assert.equal(result.ok, true);
  return result.trap;
};

test("only active human karts claim or fire and each configured pickup has one winner", () => {
  const race = round();
  assert.equal(race.collect(bot, "turbo1").reason, "ineligible");
  assert.equal(race.collect({ ...human, active: false }, "turbo1").reason, "ineligible");
  assert.equal(race.collect(human, "invented-pickup").reason, "unavailable");
  assert.equal(race.collect(human, "turbo1").ok, true);
  assert.equal(race.collect(rival, "turbo1").reason, "unavailable");
  assert.equal(race.collect(human, "banana1").reason, "slot-full");
  assert.equal(race.use({ ...human, human: false }).reason, "ineligible");
  assert.equal(race.heldBy(human.id), POWER.TURBO);
  assert.equal(race.collect(rival, "banana1").ok, true);
  assert.equal(race.use(rival, { dropPosition: { x: NaN, z: 2 } }).reason, "unsafe-drop");
  assert.equal(race.heldBy(rival.id), POWER.BANANA);
});

test("turbo is bounded and uses equivalent wall duration at 30 Hz and 60 Hz", () => {
  for (const hz of [30, 60]) {
    const race = round(hz);
    const kart = Object.freeze({ ...human, steer: -1, checkpoint: 100, isBenched: false });
    race.advance(10);
    race.collect(kart, "turbo1");
    const { expiresAtTick } = race.use(kart);
    assert.equal(expiresAtTick, 10 + Math.ceil(hz * 1.25));
    assert.equal(race.kartModifiers(kart).speedFactor, 1.28);
    race.collect(kart, "turbo2");
    assert.equal(race.use(kart).reason, "already-active");
    assert.equal(race.heldBy(kart.id), POWER.TURBO);
    race.advance(expiresAtTick - 1);
    assert.equal(race.kartModifiers(kart).speedFactor, 1.28);
    race.advance(expiresAtTick);
    assert.equal(race.kartModifiers(kart).speedFactor, 1);
    assert.deepEqual(kart, { ...human, steer: -1, checkpoint: 100, isBenched: false });
  }
});

test("banana slows human or minion once, keeps steering, never touches course reset", () => {
  for (const target of [rival, bot]) {
    const race = round();
    const banana = placeBanana(race);
    const hit = { kind: POWER.BANANA, trapId: banana.id };
    assert.equal(race.contact(human, hit).applyOriginal, false);
    assert.equal(race.activeBananas().length, 1);
    const frozen = Object.freeze({ ...target, steer: 1, checkpoint: 42, isBenched: false });
    assert.deepEqual(race.contact(frozen, hit), { blocked: false, applyOriginal: false, bananaSpin: true });
    assert.deepEqual(race.kartModifiers(frozen), { speedFactor: 0.55, bananaSpin: true, shieldReady: false });
    assert.equal(race.activeBananas().length, 0);
    assert.equal(race.contact(rival, hit).bananaSpin, undefined);
    assert.equal(race.contact(frozen, { kind: "course" }).applyOriginal, true);
    assert.deepEqual(frozen, { ...target, steer: 1, checkpoint: 42, isBenched: false });
    race.advance(60);
    assert.equal(race.kartModifiers(frozen).speedFactor, 1);
  }
});

test("banana slowdown takes precedence over turbo and does not multiply it", () => {
  const race = round();
  race.collect(rival, "turbo1");
  race.use(rival);
  const trap = placeBanana(race);
  race.contact(rival, { kind: POWER.BANANA, trapId: trap.id });
  assert.equal(race.kartModifiers(rival).speedFactor, 0.55);
  race.advance(60);
  assert.equal(race.kartModifiers(rival).speedFactor, 1.28);
});

test("shield consumes one rival item hit, including a banana, but never a bump, lift or hazard", () => {
  for (const kind of ["laser", "turtle", "leader-rocket", POWER.BANANA]) {
    const race = round();
    race.collect(rival, "shield1");
    race.use(rival);
    for (const harmless of ["racer-bump", "lift", "course"]) {
      assert.deepEqual(race.contact(rival, { kind: harmless }), { blocked: false, applyOriginal: true });
      assert.equal(race.kartModifiers(rival).shieldReady, true);
    }
    const hit = kind === POWER.BANANA ? { kind, trapId: placeBanana(race).id } : { kind };
    assert.deepEqual(race.contact(rival, hit), { blocked: true, applyOriginal: false });
    assert.equal(race.kartModifiers(rival).shieldReady, false);
    assert.equal(race.kartModifiers(rival).speedFactor, 1);
    assert.equal(race.contact(rival, { kind: "turtle" }).applyOriginal, true);
  }
});

test("expired shield or banana can't absorb/apply a late hit; reset only clears item state", () => {
  const race = round();
  race.collect(rival, "shield1");
  const shield = race.use(rival);
  const banana = placeBanana(race);
  race.collect(rival, "shield2");
  assert.equal(race.use(rival).reason, "already-active");
  race.advance(shield.expiresAtTick);
  assert.equal(race.contact(rival, { kind: "laser" }).applyOriginal, true);
  assert.equal(race.use(rival).ok, true);
  race.advance(banana.expiresAtTick);
  assert.deepEqual(race.activeBananas(), []);
  assert.equal(race.contact(rival, { kind: POWER.BANANA, trapId: banana.id }).bananaSpin, undefined);
  race.clearKart(rival.id);
  assert.equal(race.kartModifiers(rival).shieldReady, false);
  assert.equal(race.heldBy(rival.id), null);
  assert.equal(race.collect(human, "shield2").reason, "unavailable");
});

test("new rooms have independent inventories and identical input yields identical effects", () => {
  const run = () => {
    const race = round();
    race.advance(10);
    const banana = placeBanana(race);
    race.activeBananas()[0].x = 1000;
    return [banana, race.activeBananas(), race.remainingPickupIds()];
  };
  assert.deepEqual(run(), run());
  assert.throws(() => round(1), RangeError);
  assert.throws(() => createStarterPowerRound({ tickRate: 30, pickups: [
    { id: "same", kind: POWER.BANANA }, { id: "same", kind: POWER.TURBO },
  ] }), TypeError);
  const race = round();
  race.advance(10);
  race.advance(10);
  assert.throws(() => race.advance(9), RangeError);
});
