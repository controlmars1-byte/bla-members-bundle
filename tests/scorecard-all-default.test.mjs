import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';

const board = readFileSync(new URL('../site/court-kings/board.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../site/foundations/app.js', import.meta.url), 'utf8');
// These are the real mounted board's initial options, not a second UI default.
const initialTab = board.match(/\bscorecardTab:\s*'([^']+)'/)?.[1];
const initialGrade = board.match(/\bscorecardGrade:\s*'([^']+)'/)?.[1];
const initial = { tab: initialTab, gradeFilter: initialGrade };
const base = { team: 'EXA', game: 'EXA @ EXB', market: 'pts', marketLabel: 'Points', side: 'over', line: 11.5, originalScore: 73.4 };
const make = (snapshotKey, grade, values = {}) => Object.freeze({ ...base, snapshotKey, player: 'Fixture ' + snapshotKey, grade, ...values });
const hit = make('hit', 'hit', { finalStat: 14 });
const miss = make('miss', 'miss', { finalStat: 7 });
const push = make('push', 'push', { line: 12, finalStat: 12 });
const voided = make('void', 'void');
const pending = make('pending', 'pending');
const under = make('under', 'hit', { side: 'under', finalStat: 4 });
const queenHit = make('queen-alt', 'hit', { line: 8.5, openingLine: 12.5, finalStat: 10, isQueenAltLine: true, signals: ['Queen'] });
const queenMiss = make('queen-miss', 'miss', { line: 8.5, openingLine: 12.5, finalStat: 5, isQueenAltLine: true, signals: ['Queen'] });
const data = Object.freeze({
  slateDate: '2026-12-26',
  availableDates: Object.freeze(['2026-12-26']),
  allResults: Object.freeze([hit, miss, push, voided, pending, under]),
  hits: Object.freeze([hit, under]),
  signalsBreakdown: Object.freeze({
    Queen: Object.freeze({ available: true, allResults: Object.freeze([queenHit, queenMiss]), hits: Object.freeze([queenHit]) }),
  }),
});
const getRows = html => [...html.matchAll(/data-testid="ck-scorecard-row"\s+data-grade="([^"]+)"\s+data-snapshot-key="([^"]+)"/g)].map(m => ({ grade: m[1], key: m[2] }));
const counts = html => Object.fromEntries([...html.matchAll(/data-testid="ck-sc-count-(total|hits|misses)">(\d+)</g)].map(m => [m[1], Number(m[2])]));
const render = opts => renderPropScorecardHtml({ scorecardData: data, ...initial, ...opts });
const sorted = rows => rows.map(r => r.key).sort();

test('the actual dashboard loader and fresh board select All Results and All grades', () => {
  assert.equal(initialTab, 'all');
  assert.equal(initialGrade, 'all');
  assert.match(app, /import\('\.\.\/court-kings\/board\.js\?v=[^']*scorecard-all-default-1'\)\.then\(module => module\.mountCourtKings\)/);
  assert.match(board, /tab: state\.scorecardTab,\s*gradeFilter: state\.scorecardGrade/);
  // Explicit member selections still change only the requested tab or grade.
  assert.match(board, /if \(act === 'scorecard-tab'\) \{\s*state\.scorecardTab = el\.dataset\.tab === 'all' \? 'all' : 'hits';\s*render\(\);/);
  assert.match(board, /if \(act === 'scorecard-grade'\) \{\s*state\.scorecardGrade = el\.dataset\.grade \|\| 'all';\s*render\(\);/);
  assert.equal((board.match(/state\.scorecardTab\s*=(?!=)/g) || []).length, 1, 'no background refresh resets the member selection');
  assert.equal((board.match(/state\.scorecardGrade\s*=(?!=)/g) || []).length, 1);
});

test('fresh Top Prop Results renders the full eligible slate, including real fixture HIT and MISS cards', () => {
  const before = JSON.stringify(data);
  const html = render();
  assert.match(html, /aria-selected="true"\s+class="is-active"\s+data-act="scorecard-tab"\s+data-tab="all"/);
  assert.deepEqual(counts(html), { total: 5, hits: 1, misses: 1 });
  assert.equal(getRows(html).length, counts(html).total);
  assert.deepEqual(sorted(getRows(html)), ['hit', 'miss', 'pending', 'push', 'void']);
  assert.match(html, /data-grade="hit"\s+data-snapshot-key="hit"[\s\S]*?Final: 14/);
  assert.match(html, /data-grade="miss"\s+data-snapshot-key="miss"[\s\S]*?Final: 7/);
  assert.equal(JSON.stringify(data), before, 'renders frozen fixtures without modifying grades or stored lines');
});

test('manual Hits and Misses views retain their existing filter semantics and full-slate totals', () => {
  const hits = render({ tab: 'hits' });
  assert.deepEqual(getRows(hits), [{ grade: 'hit', key: 'hit' }]);
  assert.match(hits, /aria-selected="true"\s+class="is-active"\s+data-act="scorecard-tab"\s+data-tab="hits"/);
  assert.deepEqual(counts(hits), { total: 5, hits: 1, misses: 1 });
  const misses = render({ tab: 'all', gradeFilter: 'miss' });
  assert.deepEqual(getRows(misses), [{ grade: 'miss', key: 'miss' }]);
  assert.match(misses, /class="cks-btn cks-btn-sm is-active"\s+data-act="scorecard-grade"\s+data-grade="miss"/);
  assert.deepEqual(counts(misses), { total: 5, hits: 1, misses: 1 });
  const allAgain = render({ tab: 'all', gradeFilter: 'all' });
  assert.deepEqual(sorted(getRows(allAgain)), ['hit', 'miss', 'pending', 'push', 'void']);
});

test('Queen filter still uses its own saved alternate lines and grade bucket', () => {
  const html = render({ selectedSignal: 'Queen' });
  assert.deepEqual(sorted(getRows(html)), ['queen-alt','queen-miss']);
  assert.deepEqual(counts(html), { total: 2, hits: 1, misses: 1 });
  assert.match(html, /Saved Alt Line:.*?Over 8\.5[\s\S]*?Opening 12\.5/);
  assert.deepEqual(getRows(render({ selectedSignal: 'Queen', tab: 'hits' })), [{ grade: 'hit', key: 'queen-alt' }]);
  assert.deepEqual(getRows(render({ selectedSignal: 'Queen', gradeFilter: 'miss' })), [{ grade: 'miss', key: 'queen-miss' }]);
});
