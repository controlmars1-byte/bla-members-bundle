// Cushion filter: last-5 average must beat the line by 15%+ (owner request, 21 Dec 2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateCushion, CUSHION_PCT } from '../site/court-kings/scoring.mjs';

const logs = (...v) => v.map(stat => ({ stat }));

test('Cushion passes players who clear the line easily and drops ones who scrape over', () => {
  assert.equal(CUSHION_PCT, 15);
  assert.equal(evaluateCushion({ line: 20, side: 'over', logs: logs(28, 26, 30, 25, 15) }).ok, true);
  assert.equal(evaluateCushion({ line: 20, side: 'over', logs: logs(21, 21, 22, 21, 15) }).ok, false);
  assert.equal(evaluateCushion({ line: 10, side: 'over', logs: logs(11.5, 11.5, 11.5) }).ok, true);
  assert.equal(evaluateCushion({ line: 10, side: 'under', logs: logs(7, 8, 9) }).ok, true);
  assert.equal(evaluateCushion({ line: 10, side: 'under', logs: logs(9, 9.5, 9) }).ok, false);
  assert.equal(evaluateCushion({ line: 10, side: 'over', logs: logs(20, 20) }).ok, false, 'needs 3+ games');
  assert.equal(evaluateCushion({ line: 10, side: 'over', logs: logs(20, 20, 20, 20, 20, 1, 1) }).avg, 20, 'last 5 only');
});

test('Cushion chip sits right after Top 50 scorers, with short plain labels', () => {
  const board = readFileSync(new URL('../site/court-kings/board.js', import.meta.url), 'utf8');
  const order = ["id: 'leaders'", "id: 'cushion'", "id: 'minutes_up'"].map(s => board.indexOf(s));
  assert.ok(order.every(i => i > 0) && order[0] < order[1] && order[1] < order[2]);
  for (const label of ["'Cushion'", "'More minutes'", "'Big 3pt shooters'", "'Hot form'", "'Easy matchup'"]) assert.ok(board.includes(label), label);
  assert.match(board, /cushion: state\.cushion/);
});
