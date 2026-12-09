import test from "node:test";
import assert from "node:assert/strict";
import { COURSE, ROCKET_PLATFORM, groundAt, obstacleState } from "../shared/course.js";
import { HALF_COURT_PLATFORM_ID, halfCourtPlan, usesHalfCourtArt } from "../graphics/shot-clock-half-court.js";
import { PURPLE_PAD_Z } from "../shared/purple-bank.js";

const decks = COURSE.filter(usesHalfCourtArt);
test("all ordinary shot-clock platforms get half-court art, except the rocket ramp", () => {
  assert.equal(decks.length, 9);
  assert.equal(usesHalfCourtArt(ROCKET_PLATFORM), false);
  assert.deepEqual(decks, COURSE.filter(d => d.type === "shot-clock-platform" && d !== ROCKET_PLATFORM));
  for (const deck of decks) {
    const plan = halfCourtPlan(deck);
    assert.ok(plan.innerR < plan.outerR && plan.freeThrowZ < plan.hoopZ);
    assert.ok(plan.lines.length > 70);
    for (const line of plan.lines)
      for (let i = 0; i < 4; i += 2) {
        assert.ok(Math.abs(line[i]) < deck.platformHalf);
        assert.ok(line[i+1] > 0 && line[i+1] < deck.length);
      }
  }
});
test("each painted deck still drops and keeps both side bridges open", () => {
  for (const deck of decks) {
    const drop = deck.cycle - deck.dropFor + .1;
    const z = deck.z + deck.length / 2;
    assert.equal(obstacleState(deck, drop).platform.dropped, true);
    assert.equal(groundAt(0, z, drop), false);
    for (const x of [-10.5, 10.5]) assert.equal(groundAt(x, z, drop), true);
    assert.equal(groundAt(0, z, 0), true);
  }
});
test("the purple bank-shot pad remains on the original deck only", () => {
  assert.deepEqual(decks.filter(d => PURPLE_PAD_Z > d.z && PURPLE_PAD_Z < d.z+d.length).map(d=>d.id),
    [HALF_COURT_PLATFORM_ID]);
});
