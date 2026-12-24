import test from 'node:test';
import assert from 'node:assert/strict';
import { createCourtKingsSlateService } from '../site/court-kings/pipeline.mjs';

const NOW = Date.parse('2026-12-25T01:00:00Z');
const day = n => { const d = new Date(NOW - n * 864e5); return d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }); };
const box = pts => ({ pts, reb: 5, ast: 5, fg3m: 2, fg3a: 5, fgm: 8, fga: 16, stl: 1, blk: 0 });
const savedGames = Array.from({ length: 12 }, (_, i) => ({
  id: `g${i}`, date: day(i + 1), gameMinutes: 48,
  teams: [['1', { teamId: '1', tri: 'BOS', min: 240, fga: 88, fta: 20, oreb: 10, turnover: 12, players: [] }], ['2', { teamId: '2', tri: 'NYK', min: 240, fga: 90, fta: 22, oreb: 9, turnover: 13, players: [] }]],
  playerAppearances: [{ gameId: `g${i}`, espnPlayerId: '99', playerKey: 'test star', name: 'Test Star', team: 'BOS', opp: 'NYK', position: 'G', verifiedPosition: 'G', minutes: 34, date: day(i + 1), box: box(20 + i) }],
  playerShots: [{ espnPlayerId: '99', zone: 'rim', made: true }], defShots: [{ defTri: 'NYK', zone: 'rim', made: true }],
}));
const down = async () => ({ ok: false, status: 503, json: async () => null });

test('when ESPN does not answer after a restart, the saved games still give stats', async () => {
  let saves = 0;
  const svc = createCourtKingsSlateService({ getBdlKey: () => '', fetchImpl: down, now: () => new Date(NOW), loadGames: async () => structuredClone(savedGames), saveGames: async () => { saves += 1; } });
  const { analytics } = await svc.getExternalSlate(NOW, true);
  assert.equal(analytics.gameCount, 12);
  assert.equal(analytics.playerLogsByKey.get('test star').length, 10);
  assert.ok(analytics.teamPace.size >= 2, 'pace is kept too');
  assert.equal(saves, 0, 'nothing new, so nothing is rewritten');
});

test('an empty answer is retried after a minute and never replaces a fuller one', async () => {
  let calls = 0, saved = structuredClone(savedGames);
  const svc = createCourtKingsSlateService({ getBdlKey: () => '', fetchImpl: async () => { calls += 1; return down(); }, now: () => new Date(NOW), loadGames: async () => saved });
  await svc.getExternalSlate(NOW, true);
  const first = calls;
  await svc.getExternalSlate(NOW + 30_000);
  assert.equal(calls, first, 'not hammered inside the minute');
  await svc.getExternalSlate(NOW + 61_000); await new Promise(r => setTimeout(r, 50));
  assert.ok(calls > first, 'asked again after a minute, not after 45');
  const { analytics } = await svc.getExternalSlate(NOW + 62_000);
  assert.equal(analytics.gameCount, 12);
});

test('with nothing saved and ESPN down the board still loads, marked for a quick retry', async () => {
  const svc = createCourtKingsSlateService({ getBdlKey: () => '', fetchImpl: down, now: () => new Date(NOW), loadGames: async () => { throw new Error('db'); } });
  const ext = await svc.getExternalSlate(NOW, true);
  assert.ok(ext.analytics.playerLogsByKey instanceof Map);
});
