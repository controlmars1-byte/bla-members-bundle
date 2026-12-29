import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COURSE, FINISH_Z } from '../shared/course.js';
import { SIM } from '../shared/constants.js';
import { BALLS, KINDS, knock, looseBalls, restingBall } from '../shared/loose-balls.js';

const balls = looseBalls([[-60, FINISH_Z + 240]], COURSE, SIM.laneHalfWidth, FINISH_Z);
test('all five sports balls lie around the whole course, on the court and clear of obstacles', () => {
  assert.ok(balls.length > 60, String(balls.length));
  for (const kind of KINDS) assert.ok(balls.filter((b) => b.kind === kind).length > 8, kind);
  for (const b of balls) {
    assert.ok(Math.abs(b.x) < SIM.laneHalfWidth && b.z > 20 && b.z < FINISH_Z - 20);
    assert.ok(COURSE.every((d) => b.z < d.z - 8 || b.z > d.z + d.length + 8), 'clear of ' + b.z);
  }
  assert.deepEqual(looseBalls([[0, 50]], [], 10, FINISH_Z).filter((b) => b.z > 47), [], 'never over a gap');
});
test('a ball flies ahead and away when a racer touches it, and is left alone otherwise', () => {
  const b = { ...balls[0], x: 1 }, at = restingBall(b, 0, true), racer = { x: 0, y: 0, z: b.z, vz: 30 }, before = JSON.stringify(racer);
  const push = knock(at, b.r, racer, 30);
  assert.ok(push.x > 0 && push.y > 0 && push.z > 30);
  assert.equal(JSON.stringify(racer), before, 'the racer is not changed');
  assert.equal(knock(at, b.r, { ...racer, x: -6 }, 30), null);
  assert.equal(knock(at, b.r, { ...racer, y: 6 }, 30), null);
});
test('the race rules never load the loose balls', () => {
  for (const f of ['shared/sim.js', 'shared/course.js']) assert.doesNotMatch(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), /loose|track-life/);
});
