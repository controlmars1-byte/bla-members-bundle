import assert from 'node:assert/strict';
import {test} from 'node:test';
import {breakdownScorePresentation, propIndicatorTone} from '../site/court-kings/breakdown-style.mjs';
test('Breakdown portrays score bands without changing score or inventing a missing value', () => {
  for (const [score, tone] of [[49.9,'red'],[50,'orange'],[60,'orange'],[60.1,'green'],[75.5,'green']]) {
    assert.deepEqual(breakdownScorePresentation(score), {fill:score,label:score.toFixed(1),tone,value:score});
  }
  for (const value of [null, undefined, NaN, Infinity, '75']) {
    assert.deepEqual(breakdownScorePresentation(value), {fill:0,label:'—',tone:'unknown',value:null});
  }
});

test('Favorability uses scored matchup and pace contributions, with missing distinct from neutral', () => {
  assert.equal(propIndicatorTone(true, 20), 'green'); // This is the favorable matchup component, not rank #30.
  assert.equal(propIndicatorTone(true, 3.2, 0.05), 'green');
  assert.equal(propIndicatorTone(true, 0, 0.05), 'orange');
  assert.equal(propIndicatorTone(true, -3.2, 0.05), 'red');
  assert.equal(propIndicatorTone(false, 0, 0.05), 'unknown');
  assert.equal(propIndicatorTone(true, null), 'unknown');
});
