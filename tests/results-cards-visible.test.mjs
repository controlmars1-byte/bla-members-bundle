// Owner, 27 Dec 2026: tapping Misses looked like nothing happened, because the cards sat under the signal boxes in closed drop-downs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';
const row = (player, grade, market = 'points') => ({ player, grade, market, marketLabel: market, side: 'over', line: 5.5, game: 'A @ B', snapshotKey: player, signals: ['King'], passedChecks: [], finalStat: 4 });
const rows = [row('Hit One', 'hit'), row('Miss One', 'miss'), row('Miss Two', 'miss', 'assists')];
const data = { slateDate: '2026-12-25', availableDates: ['2026-12-25'], allResults: rows, hits: rows.filter((r) => r.grade === 'hit'), signalsBreakdown: { King: { available: true, allResults: rows, hits: [rows[0]], summary: { total: 3, hits: 1, misses: 2, decided: 3, hitRatePct: 33.3 } } } };
const show = (over = {}) => renderPropScorecardHtml({ scorecardData: data, tab: 'all', gradeFilter: 'all', selectedDate: '2026-12-25', selectedSignal: '', ...over });
const at = (html) => ({ cards: html.indexOf('data-testid="ck-scorecard-rows"'), signals: html.indexOf('data-testid="ck-scorecard-signals"') });
test('chosen results open under the King and Queen controls, and no other signal has a card', () => {
  for (const over of [{ gradeFilter: 'miss' }, { gradeFilter: 'hit' }, { tab: 'hits' }, { selectedSignal: 'King' }]) {
    const html = show(over), p = at(html); assert.ok(p.signals > 0 && p.signals < p.cards);
    const boxes = html.match(/<details class="cks-sc-market"[^>]*>/g); assert.ok(boxes.length && boxes.every((b) => / open>$/.test(b)));
  }
  assert.doesNotMatch(show(), /(Rebound|Steal|Block|3PM|A\+R) Signal/);
  const miss = show({ gradeFilter: 'miss' }); assert.match(miss, /Miss One/); assert.match(miss, /Miss Two/); assert.doesNotMatch(miss, /Hit One/);
});
test('with no filter the signal cards come first and the boxes start closed', () => {
  const html = show(), p = at(html); assert.ok(p.signals > 0 && p.signals < p.cards); assert.doesNotMatch(html, /<details class="cks-sc-market"[^>]* open>/);
});
test('a filter with no cards says so plainly', () => assert.match(show({ gradeFilter: 'void' }), /None of these 3 props is a void\./));
test('every list links a member name to the stat card', () => {
  for (const f of ['challenge-ladder', 'bot', 'ck-leaderboard-preview', 'ladder-balls']) assert.match(readFileSync(new URL(`../site/gemini/${f}.js`, import.meta.url), 'utf8'), /\/profile\?member=\$\{encodeURIComponent\(/);
});
test('the logo matches the page: red on the Challenge Center, the chosen theme in Settings, green everywhere else', () => {
  const js = readFileSync(new URL('../site/gemini/ck-ui-theme.js', import.meta.url), 'utf8');
  const pick = (pathname, theme, settings) => new Function('location', 'document', 'normalize', js.match(/const pageTheme = [\s\S]*?;\n/)[0] + 'return pageTheme;')({ pathname }, { documentElement: { getAttribute: () => (settings ? '' : null) } }, (t) => t)(theme);
  for (const theme of ['green-black', 'red-black', 'black-white']) { for (const page of ['/leaderboard', '/dashboard', '/bot', '/profile']) assert.equal(pick(page, theme), 'green-black'); assert.equal(pick('/challenge-center', theme), 'red-black'); assert.equal(pick('/dashboard', theme, true), theme); }
});
test('every signal filter button has its own painted face, so none is ever blank', () => {
  const board = readFileSync(new URL('../site/court-kings/board.js', import.meta.url), 'utf8'), css = readFileSync(new URL('../site/gemini/graffiti-art.css', import.meta.url), 'utf8');
  const names = new Set([...board.matchAll(/data-act="quick-filter" data-filter="(\w+Signal)"/g)].map((m) => m[1])); assert.deepEqual([...names].sort(), ['kingSignal', 'queenSignal'], 'only King and Queen are left (owner, 28 Dec 2026)');
  for (const n of names) { const art = css.match(new RegExp(`\\[data-filter="${n}"\\] \\{ --gi: url\\("([^"]+)"\\)`)); assert.ok(art, n); assert.ok(readFileSync(new URL('../site' + art[1], import.meta.url)).length > 1000); }
});
