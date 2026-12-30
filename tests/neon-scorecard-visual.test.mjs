import assert from 'node:assert/strict';
import {test} from 'node:test';
import {renderPropScorecardHtml} from '../site/court-kings/scorecard.js';
import {existsSync} from 'node:fs';

const base = { id:'one', snapshotKey:'one', player:'Fixture only', side:'over', market:'pts', marketLabel:'Points', line:11.5, originalScore:73.4 };
const data = { slateDate:'2026-12-22', availableDates:['2026-12-22'], allResults:[
  {...base, grade:'hit', finalStat:14},
  {...base, id:'two', snapshotKey:'two', grade:'miss', finalStat:7},
] };
test('art is local; both unavailable breakdowns do not masquerade as scores', ()=>{
  const html = renderPropScorecardHtml({scorecardData:data, tab:'all'});
  assert.equal((html.match(/No saved breakdown/g)||[]).length,2);
  assert.equal((html.match(/class="cks-neon-hit"/g)||[]).length,1);
  assert.doesNotMatch(html,/73\.4/, "the pregame score was removed from result cards");
  assert.match(html,/Final: 14/);
  assert.match(html,/Final: 7/);
  assert.match(html,/ck-sc-count-total">2</);
  assert.match(html,/ck-sc-count-hits">1</);
  for(const [,file] of html.matchAll(/src="(\/court-kings\/scorecard-art\/[^"]+)"/g)) assert.ok(existsSync(new URL('../site'+file,import.meta.url)),file);
});
test('scorecard keeps date/refresh and does not show HIT art on misses', ()=>{
  const html = renderPropScorecardHtml({ scorecardData:data, tab:'all', gradeFilter:'miss' });
  assert.match(html,/data-testid="ck-scorecard-date"/);
  assert.match(html,/data-act="refresh-scorecard"/);
  assert.doesNotMatch(html,/class="cks-neon-hit"/);
});
test('date chevrons move chronologically on recorded dates and stop at either boundary', ()=>{
  const multiDate = {...data, availableDates: ['2026-12-23','2026-12-21','2026-12-22']};
  const center = renderPropScorecardHtml({scorecardData:multiDate, selectedDate:'2026-12-22'});
  assert.match(center,/data-date="2026-12-21" aria-label="Previous slate"/);
  assert.match(center,/data-date="2026-12-23" aria-label="Next slate"/);
  const oldest = renderPropScorecardHtml({scorecardData:multiDate, selectedDate:'2026-12-21'});
  assert.match(oldest,/data-date="" aria-label="Previous slate" disabled/);
  const newest = renderPropScorecardHtml({scorecardData:multiDate, selectedDate:'2026-12-23'});
  assert.match(newest,/data-date="" aria-label="Next slate" disabled/);
});
test('each market is one drop-down with its own player props, and the result filters sit above the Results box', () => {
  const row = (player, marketLabel, grade) => ({ player, market: marketLabel, marketLabel, side: 'over', line: 1.5, game: 'A @ B', grade, snapshotKey: player });
  const rows = [row('Steal One', 'Steals', 'pending'), row('Point One', 'Points', 'hit'), row('Steal Two', 'Steals', 'miss')];
  const html = renderPropScorecardHtml({ scorecardData: { slateDate: '2026-12-26', allResults: rows }, tab: 'all' });
  assert.ok(html.indexOf('ck-scorecard-tabs') < html.indexOf('ck-scorecard-summary'), 'filters are at the top');
  const markets = [...html.matchAll(/<details class="cks-sc-market" data-market="([^"]+)"[\s\S]*?<\/details>/g)];
  assert.deepEqual(markets.map(m => m[1]), ['Points', 'Steals']);
  assert.match(markets[1][0], /Steal One[\s\S]*Steal Two/); assert.doesNotMatch(markets[1][0], /Point One/);
  assert.equal(html.match(/data-testid="ck-scorecard-row"/g).length, 3, 'no player card is shown twice');
});

test('result filters show every count once, with the chosen one pressed (owner, 29 Dec 2026)', () => {
  const allResults = ['miss', 'miss', 'pending'].map((grade, i) => ({ player: 'P' + i, market: 'pts', marketLabel: 'Points', side: 'over', line: 1.5, game: 'A @ B', grade, snapshotKey: 'k' + i }));
  const data = { slateDate: '2026-12-28', allResults };
  const buttons = o => [...renderPropScorecardHtml({ scorecardData: data, ...o }).matchAll(/data-act="scorecard-grade"\s+data-grade="(\w+)"\s+aria-pressed="(\w+)"\s*>([^<]+)</g)].map(m => m.slice(1));
  assert.deepEqual(buttons({}).map(b => b[2]), ['All (3)', 'Hits (0)', 'Misses (2)', 'Pending (1)', 'Pushes (0)', 'Voids (0)']);
  assert.deepEqual(buttons({ gradeFilter: 'miss' }).filter(b => b[1] === 'true').map(b => b[0]), ['miss']);
  assert.doesNotMatch(renderPropScorecardHtml({ scorecardData: data }), /data-act="scorecard-tab"|All Results \(/);
});
