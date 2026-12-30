import test from 'node:test';
import assert from 'node:assert/strict';
import {describeSignalAudit} from '../site/court-kings/results-settings-info.js';
import {renderPropScorecardHtml} from '../site/court-kings/scorecard.js';

test('selected signal detail uses graded rows, not other signals or unders', () => {
 const day='2026-12-22', s={available:true,allResults:[{grade:'hit'},{grade:'push'},{grade:'void'},{grade:'pending'},{side:'under',grade:'miss'}]};
 const d={slateDate:day,allResults:[],signalsBreakdown:{King:s},availableDates:[day]};
 assert.match(describeSignalAudit(d,day,'King'),/100.0% hit rate · 1 wins \/ 1 decided · 1 pending · 1 pushes · 1 voids/);
 assert.match(describeSignalAudit(d,day,'Steal'),/No saved breakdown/);
 assert.match(describeSignalAudit(d,'2026-12-21','King'),/No saved breakdown/);
 assert.match(describeSignalAudit(d,day,''),/No decided hit rate yet/);
 const html=renderPropScorecardHtml({scorecardData:d,selectedSignal:'King'});
 assert.doesNotMatch(html,/>RESULTS<|of \d+ Elite\)/); // owner, 27 Dec 2026: no heading or line above the counts
 assert.match(html,/ck-scorecard-signal-name">Kingz Prop</);
 assert.match(html,/slate=2026-12-22&amp;signal=King#signal-results-info/);
});

test('a signal with no props shows only a big Loading..... (owner, 29 Dec 2026)', () => {
  const day = '2026-12-28';
  const d = { slateDate: day, availableDates: [day], signalsAvailable: true, allResults: [], signalsBreakdown: { King: { available: true, allResults: [], summary: { total: 0, hits: 0, misses: 0, pushes: 0, voids: 0, pending: 0, decided: 0, hitRatePct: null } } } };
  const html = renderPropScorecardHtml({ scorecardData: d, selectedSignal: 'King' });
  assert.match(html, /cks-sc-loading[^>]*><p role="status">Loading\.{5}<\/p>/);
  assert.doesNotMatch(html, /No props matched|choose another Signal tab/);
  assert.doesNotMatch(renderPropScorecardHtml({ scorecardData: d }), /cks-sc-loading/);
});

test('the dated King audit uses the same settled filter as the results page', () => {
  const day = '2026-12-29';
  const hit = {date:day, side:'over',grade:'hit'};
  const excluded = {...hit,grade:'miss'};
  const pending = {...hit,grade:'pending'};
  const data = {slateDate:day, signalsBreakdown:{King:{available:true,allResults:[hit,excluded,pending]}},
    settledHistory:{kingHistory:[hit,{...hit,date:'2026-12-28'}]}};
  assert.match(describeSignalAudit(data,day,'King'),/100.0% hit rate · 1 wins \/ 1 decided · 1 pending/);
});
