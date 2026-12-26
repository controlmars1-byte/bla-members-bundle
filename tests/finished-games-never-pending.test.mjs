import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveOfficialFinalsForDate } from '../site/court-kings/scorecard-server.mjs';

const status = { type: { completed: true, state: 'post', name: 'STATUS_FINAL' } };
const game = (id, away, home) => ({ id, competitions: [{ status, competitors: [{ homeAway: 'away', team: { abbreviation: away }, score: '100' }, { homeAway: 'home', team: { abbreviation: home }, score: '110' }] }] });
const box = { boxscore: { players: [{ statistics: [{ keys: ['minutes', 'points'], athletes: [{ athlete: { id: '1', displayName: 'A' }, stats: ['30', '20'] }] }] }] } };
const T = Date.parse('2026-11-12T12:00:00Z'), DATE = '2026-11-11';
let down = new Set(), scoreboardDown = false, asked = 0;
const fetchImpl = async url => {
  if (/scoreboard/.test(url)) return scoreboardDown ? Response.json({}, { status: 503 }) : Response.json({ events: [game('901', 'DEN', 'LAL'), game('902', 'BOS', 'MIA')] });
  asked++;
  const id = /event=(\d+)/.exec(url)[1];
  return down.has(id) ? Response.json({}, { status: 503 }) : Response.json(box);
};
const read = nowMs => resolveOfficialFinalsForDate(DATE, { fetchImpl, nowMs });

test('a finished game whose box score did not load is retried soon, then stays final through later outages', async () => {
  down = new Set(['902']);
  let f = await read(T);
  assert.deepEqual([f.get('901').officialFinal, f.get('902').officialFinal], [true, false], 'nothing is guessed while the box score is missing');
  assert.equal(asked, 3, 'the missing one was asked for twice');
  down = new Set();
  assert.equal((await read(T + 5000)).get('902').officialFinal, false, 'not hammered');
  assert.equal((await read(T + 16000)).get('902').officialFinal, true, 'fixed within seconds, not minutes');
  down = new Set(['901', '902']);
  f = await read(T + 16000 + 4 * 60000);
  assert.deepEqual([f.get('901').officialFinal, f.get('BOS-MIA').officialFinal], [true, true], 'graded games never go back to pending');
  scoreboardDown = true;
  assert.equal((await read(T + 60 * 60000)).get('901').officialFinal, true);
});
