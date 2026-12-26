import test from 'node:test';
import assert from 'node:assert/strict';
import { renderDatePicker } from '../site/court-kings/scorecard.js';
import { getGradedScorecardFromKv, getWeekResults, SCORECARD_FRESH_START } from '../site/court-kings/scorecard-server.mjs';
const mem = seed => { const m = new Map(Object.entries(seed)); return { get: async k => m.get(k) ?? null, set: async (k, v) => { m.set(k, v); }, m }; };
const doc = d => ({ slateDate: d, updatedAt: null, entries: [], missingSnapshotGames: [] });
const fetchImpl = async () => ({ ok: true, json: async () => ({ events: [] }) });
test('results are listed from 25 Dec; earlier days are kept in storage but not listed or counted', async () => {
  const kv = mem({ 'court-kings/scorecard/v1/index': { dates: ['2026-12-23', '2026-12-25', '2026-12-26'], archived: ['2026-12-21', '2026-12-22'] }, 'court-kings/scorecard/v1/2026-12-23': doc('2026-12-23') });
  const nowMs = Date.parse('2026-12-26T15:00:00Z');
  const r = await getGradedScorecardFromKv({ kv, nowMs, fetchImpl });
  assert.equal(SCORECARD_FRESH_START, '2026-12-25');
  assert.deepEqual(r.availableDates, ['2026-12-26', '2026-12-25']);
  assert.deepEqual(r.archivedDates, ['2026-12-23', '2026-12-22', '2026-12-21']);
  assert.equal((await getWeekResults({ kv, nowMs, fetchImpl })).from, '2026-12-25');
  assert.ok(kv.m.has('court-kings/scorecard/v1/2026-12-23'), 'nothing is deleted');
});

test('day picker: months, then weeks from Monday, then days; the chosen one is open', () => {
  const html = renderDatePicker(['2026-12-20', '2026-12-21', '2026-12-26', '2027-01-02'], '2026-12-21');
  assert.deepEqual([...html.matchAll(/<summary>([^<]+)<small>([^<]+)/g)].map(m => [m[1], m[2]]), [['January 2027', '1 day'], ['Week of 28 Dec', '1 day'], ['December 2026', '3 days'], ['Week of 21 Dec', '2 days'], ['Week of 14 Dec', '1 day']]);
  assert.equal(html.match(/ open>/g).length, 2);
  assert.match(html, /data-act="scorecard-step-date" data-date="2026-12-21" aria-current="date">Mon,? 21 Dec</);
});
