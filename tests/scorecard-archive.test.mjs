import test from 'node:test';
import assert from 'node:assert/strict';
import { splitByMinutesRule } from '../site/court-kings/minutes-rule.mjs';
import { renderDatePicker, renderPropScorecardHtml } from '../site/court-kings/scorecard.js';
import { readLatestResults } from '../site/court-kings/all-dates.mjs';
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

test('older days run through the current Elite rules; anything not saved or not verified stays out, and signals are not guessed', () => {
  const e = (playerKey, over = {}) => ({ playerKey, ruleFamily: 'points', originalRawScore: 70, signals: ['Queen'], signalsEvaluated: true, greenIndicators: { matchupGreen: true, shotZonesGreen: true, paceGreen: false, l5InForm: true }, ...over });
  const g = over => ({ greenIndicators: { matchupGreen: true, shotZonesGreen: true, paceGreen: false, l5InForm: true, ...over } });
  const run = (entry, slateDate = '2026-12-23') => splitByMinutesRule({ slateDate, signalsEvaluated: true, entries: [entry] });
  const kept = entry => run(entry).doc.entries.length === 1;
  assert.equal(kept(e('stephen curry')) || kept(e('lebron james')) || kept(e('jayson tatum')), true);
  const who = ['stephen curry', 'lebron james', 'jayson tatum'].find(k => kept(e(k)));
  assert.equal(kept(e('nobody we know')), false, 'no minutes on record');
  assert.equal(kept(e('jake laravia')), false, '26.7 minutes');
  assert.equal(kept(e(who, { originalRawScore: 60 })), false);
  assert.equal(kept(e(who, g({ shotZonesGreen: false }))), false);
  assert.equal(kept(e(who, { ruleFamily: 'other' })), false, 'shot zones only count for points');
  assert.equal(kept(e(who, g({ l5InForm: undefined }))), false, 'last 5 was not saved');
  const { doc: d } = run(e(who));
  assert.deepEqual([d.signalsEvaluated, d.entries[0].signals], [false, undefined]);
  const live = splitByMinutesRule({ slateDate: '2026-12-26', entries: [e('nobody we know')] });
  assert.equal(live.doc.entries.length, 1, 'days saved under the rules are left alone');
});

test('day picker: an All dates button, then months, then dates, with no weeks; the chosen month is open', () => {
  const days = ['2026-12-20', '2026-12-21', '2026-12-26', '2027-01-02'], html = renderDatePicker(days, '2026-12-21');
  assert.deepEqual([...html.matchAll(/<summary>([^<]+)<small>([^<]+)/g)].map(m => [m[1], m[2]]), [['January 2027', '1 day'], ['December 2026', '3 days']]);
  assert.doesNotMatch(html, /Week/); assert.equal(html.match(/ open>/g).length, 1);
  assert.match(html, /data-act="scorecard-step-date" data-date="all" >All dates<small>Latest 20 results/);
  assert.match(html, /data-act="scorecard-step-date" data-date="2026-12-21" aria-current="date">Mon,? 21 Dec</);
  const all = renderDatePicker(days, 'all'); assert.match(all, /a results day">All dates</); assert.match(all, /data-date="all" aria-current="date"/); assert.match(all, /month" open><summary>January/);
});

test('All dates: the newest 20 finished results, each with its own day, and it stops reading once it has them', async () => {
  const day = n => `2026-12-${String(n).padStart(2, '0')}`, row = (d, i, grade) => ({ player: `P${d}-${i}`, market: 'pts', marketLabel: 'Points', side: 'over', line: 1, grade, finalStat: 2, snapshotKey: 'k' + i, signals: ['King', 'Queen'], passedChecks: [] });
  const read = [], graded = d => { read.push(d); const n = +d.slice(8), allResults = [row(n, 0, 'pending'), row(n, 1, 'hit'), row(n, 2, 'miss'), row(n, 3, 'void'), row(n, 4, 'hit')], b = { available: true, allResults }; return { slateDate: d, allResults, signalsBreakdown: { King: b, Queen: b, Steal: b } }; };
  const dates = Array.from({ length: 26 }, (_, i) => day(26 - i)), out = await readLatestResults(dates, async d => graded(d));
  assert.equal(out.allResults.length, 20); assert.deepEqual([out.summary.hits, out.summary.misses, out.summary.pending], [13, 7, 0]);
  assert.deepEqual([out.allResults[0].date, out.allResults.at(-1).date], [day(26), day(20)]); assert.equal(new Set(out.allResults.map(r => r.snapshotKey)).size, 20);
  assert.deepEqual(Object.keys(out.signalsBreakdown), ['King', 'Queen']); assert.equal(out.signalsBreakdown.Queen.allResults.length, 20);
  assert.equal(read.length, 8, 'older days are not read when they are not needed'); assert.deepEqual(out.availableDates, dates);
  const html = renderPropScorecardHtml({ scorecardData: out, tab: 'all', selectedDate: 'all' });
  assert.match(html, /Latest 20 results<\/strong>/); assert.match(html, /Dec 26, 2026|26 Dec 2026/); assert.match(html, new RegExp(`data-date="${day(26)}" aria-label="Previous slate"`));
  assert.equal(html.split('data-testid="ck-scorecard-row"').length - 1, 20);
});
