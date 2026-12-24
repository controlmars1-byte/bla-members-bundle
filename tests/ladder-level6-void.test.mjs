// Level 6 retry: SGA replaces the active card; the Jaylen Wells void stays as audit history on the same level.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CK_OFFICIAL_LADDER, ckOfficialLadderView, ckOfficialLadderLevel, ckOfficialLadderCompound,
  ckTiffanyAlertLadderBet } from '../site/ladder-official.mjs';

import { unsettledLadderView } from './helpers/unsettled-day6.mjs';

const day6 = CK_OFFICIAL_LADDER.days.find((d) => d.day === 6);
const without6 = CK_OFFICIAL_LADDER.days.filter((d) => d.day !== 6);
test('before settlement the active Level 6 card was the SGA retry with owner-supplied odds', () => {
  const v = unsettledLadderView();
  assert.deepEqual(v.pendingSlot.labels, ['Shai Gilgeous-Alexander Over 29.5 Points']);
  assert.equal(v.pendingSlot.outcome, 'PENDING');
  assert.equal(v.pendingSlot.game, 'DET @ OKC');
  assert.equal(v.pendingSlot.odds, 1.9);
  assert.match(day6.note, /owner-supplied only and NOT independently market-verified/);
  const alert = ckTiffanyAlertLadderBet(v);
  assert.equal(alert.pick, 'Shai Gilgeous-Alexander Over 29.5 Points');
  assert.equal(alert.level, 6);
});
test('the Jaylen Wells void is preserved untouched as an owner-declared prior attempt', () => {
  assert.equal(day6.priorAttempts.length, 1);
  assert.deepEqual(day6.priorAttempts[0], {
    legs: ['Jaylen Wells Over 2.5 Rebounds'],
    slipLegs: [{ player: 'Jaylen Wells', market: 'Rebounds', line: 'Over 2.5', lineNum: 2.5, side: 'over', odds: 1.84 }],
    game: 'MEM vs NOP', date: '2026-12-22', odds: 1.84, result: 'VOID', declaredBy: 'owner',
    declaredNote: 'Owner-declared void (reported injury). Not an official result; kept for audit.',
  });
  const card = ckOfficialLadderView().days.find((d) => d.day === 6);
  assert.equal(card.priorAttempts[0].result, 'VOID');
  assert.equal(card.priorAttempts[0].declaredBy, 'owner');
});
test('one entry per day; only the SGA win moves the ladder; the void never counts', () => {
  const v = ckOfficialLadderView();
  assert.deepEqual(v.days.map((d) => d.day), [1, 2, 3, 4, 5, 6]);
  assert.equal(v.level, 7);
  assert.equal(v.done, 6);
  assert.equal(v.compound.multiplier, 7.8);
  assert.equal(ckOfficialLadderLevel(without6).done, 5);
  assert.equal(ckOfficialLadderCompound(without6).multiplier, 4.11);
  const voidOnly = CK_OFFICIAL_LADDER.days.map((d) => d.day === 6 ? { ...d, result: undefined, statResult: undefined } : d);
  assert.deepEqual(ckOfficialLadderCompound(voidOnly), ckOfficialLadderCompound(without6));
  assert.deepEqual(v.days.filter((d) => d.day < 6).map((d) => [d.day, d.outcome, d.odds]),
    [[1, 'HIT', 1.4], [2, 'HIT', 1.88], [3, 'HIT', null], [4, 'HIT', null], [5, 'HIT', 1.56]]);
});
