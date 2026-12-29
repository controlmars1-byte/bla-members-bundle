import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CUTS, createRace } from '../lolnba-race.mjs';
import { CUTS_SHOWN } from '../site/game/shared/race-rounds.js';
import { CHARACTERS, PICKS } from '../site/game/shared/characters.js';
import { clock, nth, resultWords } from '../site/game/results.js';

test('the results screen uses the same cuts as the race', () => assert.deepEqual([...CUTS_SHOWN], [...CUTS]));

test('places and times read naturally', () => {
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 42, 100].map(nth), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '42nd', '100th']);
  assert.equal(clock(127.4), '2:07.40'); assert.equal(clock(59.999), '1:00.00'); assert.equal(clock(65), '1:05.00');
});

test('every kind of result gets the right words', () => {
  const base = { raceId: 'r', level: 1, field: 60, tokens: 4, time: 127.4, top: [] };
  assert.deepEqual([resultWords({ ...base, place: 1, advanced: true }).title, resultWords({ ...base, place: 7, advanced: true }).title, resultWords({ ...base, place: 55, advanced: false }).title, resultWords({ ...base, place: null, advanced: false, time: null }).title], ['YOU WON THE ROUND!', "YOU'RE THROUGH!", 'KNOCKED OUT', 'OUT OF TIME']);
  assert.equal(resultWords({ ...base, level: 4, place: 1, advanced: false }).title, 'YOU ARE THE KING!'); assert.equal(resultWords({ ...base, level: 4, place: 3, advanced: false }).title, 'ON THE PODIUM!');
  assert.equal(resultWords({ ...base, place: 7, advanced: true }).place, '7th of 60'); assert.equal(resultWords({ ...base, field: 1, place: 1, advanced: true }).place, '1st');
  const late = resultWords({ ...base, place: 2, advanced: true, time: null, metres: 2310 }); assert.deepEqual([late.title, late.time], ["YOU'RE THROUGH!", 'Time ran out at 2,310 m']); assert.equal(resultWords({ ...base, place: null, time: null }).time, '');
  assert.match(resultWords({ ...base, place: 1, advanced: true, tokens: null }).tokens, /Saving/); assert.equal(resultWords({ ...base, place: 1, advanced: true, tokens: 1 }).tokens, '+1 token');
});

test('each result carries the top three with their times, and never a member id', () => {
  let at = 0; const racers = ['a', 'b', 'c', 'd'], times = { a: 140, b: 131, c: 150, d: null };
  const race = createRace({ now: () => at, heatFactory: (entries, startedAt) => ({ startedAt, racers: entries.map((e) => ({ ...e, hits: 0, collected: new Set(), dnf: false, sim: { finished: times[e.uid] !== null, finishTime: times[e.uid] } })), seats: new Map(),
    ranked() { return this.racers.filter((r) => r.sim.finished).sort((x, y) => x.sim.finishTime - y.sim.finishTime); }, advance() {} }) });
  racers.forEach((id, i) => race.join(id, PICKS[i].id)); at = 15000; race.advance(at); at += 240000; race.advance(at);
  const rows = race.drain(), mine = rows.find((r) => r.uid === 'a');
  assert.deepEqual(mine.top.map((r) => [r.seat, r.avatar, r.time]), [[2, PICKS[1].id, 131], [1, PICKS[0].id, 140], [3, PICKS[2].id, 150]]);
  assert.deepEqual([mine.place, mine.time, mine.field], [2, 140, 4]); assert.equal(rows.find((r) => r.uid === 'd').time, null);
  assert.ok(mine.top.every((r) => !('uid' in r)));
});

test('four racers to pick from, each with a portrait and a kart of its own', () => {
  assert.deepEqual(PICKS.map((c) => c.role), ['The Mushroom', 'The Alien', 'The Chef', 'The Reaper']); assert.ok(PICKS.every((c) => CHARACTERS.includes(c)));
  for (const c of CHARACTERS) assert.ok(readFileSync(new URL(`../site/art/race/face/${c.id}.webp`, import.meta.url)).length > 500, c.id);
});
