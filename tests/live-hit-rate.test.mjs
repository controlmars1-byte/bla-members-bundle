import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';
const rows = (n, grade, signals = []) => Array.from({ length: n }, (_, i) => ({ snapshotKey: `${grade}${i}`, player: `${grade} ${i}`, market: 'pts', side: 'over', line: 10, grade, signals }));
const page = (allResults, o = {}) => renderPropScorecardHtml({ scorecardData: { slateDate: '2026-12-27', availableDates: ['2026-12-27'], allResults, signalsAvailable: true, signalsBreakdown: { King: { available: true, allResults: allResults.filter((r) => r.signals.includes('King')), summary: {} } } }, tab: 'all', ...o });

test('live hit rate counts hits and misses only; pending has its own box', () => {
  const html = page([...rows(10, 'hit'), ...rows(1, 'miss'), ...rows(29, 'pending')]);
  assert.match(html, /Live hit rate/);
  assert.match(html, /ck-live-rate">90\.9%/);
  assert.match(html, /cks-live-hit" data-testid="ck-live-hits">10 hits</);
  assert.match(html, /cks-live-miss" data-testid="ck-live-misses">1 miss</);
  assert.match(html, /ck-live-pending">29</);
  assert.doesNotMatch(html, /Blowout-adjusted|for research only|How this works/);
});
test('before the first result there is no made-up rate, and a finished slate says final', () => {
  assert.match(page(rows(3, 'pending')), /ck-live-rate">—[\s\S]*ck-live-pending">3</);
  const done = page([...rows(3, 'hit'), ...rows(1, 'miss')]);
  assert.match(done, /ck-live-rate">75\.0%<\/dd><dd>final/); assert.doesNotMatch(done, /Live hit rate/);
});
test('a chosen signal shows its own numbers', () => {
  const html = page([...rows(2, 'hit', ['King']), ...rows(5, 'miss'), ...rows(4, 'pending')], { selectedSignal: 'King' });
  assert.match(html, /ck-live-rate">100\.0%/); assert.match(html, /ck-live-pending">0</);
});
test('hits are green, misses are red, and running slates are rechecked every minute', () => {
  const css = readFileSync(new URL('../site/court-kings/scorecard-stamps.css', import.meta.url), 'utf8');
  assert.match(css, /\.cks-live-hit \{ color: #4dffa0/); assert.match(css, /\.cks-live-miss \{ color: #ff7a7a/);
  assert.match(readFileSync(new URL('../site/court-kings/scorecard-server.mjs', import.meta.url), 'utf8'), /LIVE_SLATE_TTL_MS = 60 \* 1000/);
});
