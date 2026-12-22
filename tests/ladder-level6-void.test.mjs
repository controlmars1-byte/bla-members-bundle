// Level 6 Jaylen Wells leg is an owner-declared void: cleared from the actionable card, kept in history,
// and nothing about level, multiplier, profit, other legs or member coins changes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CK_OFFICIAL_LADDER, ckOfficialLadderView, ckOfficialLadderLevel, ckOfficialLadderCompound,
  ckActivePendingSlot, ckTiffanyAlertLadderBet } from '../site/ladder-official.mjs';

const day6 = CK_OFFICIAL_LADDER.days.find((d) => d.day === 6);
const without6 = CK_OFFICIAL_LADDER.days.filter((d) => d.day !== 6);
test('the voided leg is kept for audit and marked owner-declared, not official', () => {
  assert.equal(day6.result, 'VOID');
  assert.equal(day6.declaredBy, 'owner');
  assert.equal(day6.slipLegs[0].player, 'Jaylen Wells');
  assert.equal(day6.odds, 1.84);
  const card = ckOfficialLadderView().days.find((d) => d.day === 6);
  assert.equal(card.outcome, 'VOID');
  assert.equal(card.declaredBy, 'owner');
  assert.match(card.declaredNote, /not an official result/i);
});
test('current actionable card no longer carries the stale leg; no alert is published for it', () => {
  const v = ckOfficialLadderView();
  assert.equal(v.pendingSlot.placeholder, true);
  assert.deepEqual(v.pendingSlot.legs, []);
  assert.equal(v.pendingSlot.game, null);
  assert.equal(ckTiffanyAlertLadderBet(v), null);
  assert.doesNotMatch(JSON.stringify([v.pendingSlot, v.pendingPicks, v.lastThreeProps[0]]), /Jaylen Wells/);
});
test('level, done, multiplier, profit and the other legs are exactly what they were without Day 6', () => {
  const v = ckOfficialLadderView();
  assert.equal(v.level, 6);
  assert.equal(v.done, 5);
  assert.deepEqual(ckOfficialLadderLevel(without6), ckOfficialLadderLevel(CK_OFFICIAL_LADDER.days));
  assert.deepEqual(ckOfficialLadderCompound(without6), ckOfficialLadderCompound(CK_OFFICIAL_LADDER.days));
  assert.deepEqual(v.days.filter((d) => d.day < 6).map((d) => [d.day, d.outcome, d.odds]),
    [[1, 'HIT', 1.4], [2, 'HIT', 1.88], [3, 'HIT', null], [4, 'HIT', null], [5, 'HIT', 1.56]]);
});
