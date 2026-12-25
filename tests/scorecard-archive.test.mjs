import test from 'node:test';
import assert from 'node:assert/strict';
import { getGradedScorecardFromKv, SCORECARD_FRESH_START } from '../site/court-kings/scorecard-server.mjs';
const mem = seed => { const m = new Map(Object.entries(seed)); return { get: async k => m.get(k) ?? null, set: async (k, v) => { m.set(k, v); }, m }; };
const doc = d => ({ slateDate: d, updatedAt: null, entries: [], missingSnapshotGames: [] });
const fetchImpl = async () => ({ ok: true, json: async () => ({ events: [] }) });
test('days before the fresh start are archived: not listed, not deleted, still openable', async () => {
  const kv = mem({ 'court-kings/scorecard/v1/index': { dates: ['2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25'] }, 'court-kings/scorecard/v1/2026-12-23': doc('2026-12-23') });
  const nowMs = Date.parse('2026-12-25T15:00:00Z');
  const r = await getGradedScorecardFromKv({ kv, nowMs, fetchImpl });
  assert.equal(SCORECARD_FRESH_START, '2026-12-25');
  assert.deepEqual(r.availableDates, ['2026-12-25']);
  assert.deepEqual(r.archivedDates, ['2026-12-24', '2026-12-23', '2026-12-22']);
  assert.equal(r.slateDate, '2026-12-25');
  const old = await getGradedScorecardFromKv({ kv, nowMs, fetchImpl, requestedDate: '2026-12-23' });
  assert.equal(old.slateDate, '2026-12-23');
  assert.ok(kv.m.has('court-kings/scorecard/v1/2026-12-23'));
});
