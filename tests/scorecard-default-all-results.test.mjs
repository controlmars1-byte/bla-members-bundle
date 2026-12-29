import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';

const row = (n, grade) => ({ snapshotKey: `k${n}`, player: `Player ${n}`, market: 'pts', marketLabel: 'Points', side: 'over', line: 14.5, finalStat: grade === 'hit' ? 20 : grade === 'miss' ? 9 : null, grade, originalScore: 70 });
const all = [row(1, 'hit'), row(2, 'hit'), row(3, 'miss'), row(4, 'miss'), row(5, 'miss'), row(6, 'pending')];
const bucket = { available: true, allResults: all, hits: all.filter(r => r.grade === 'hit') };
const data = { slateDate: '2026-12-25', availableDates: ['2026-12-25'], ...bucket, signalsAvailable: true, signalsBreakdown: { Queen: { ...bucket, summary: { total: 6, hits: 2, misses: 3, pending: 1, decided: 5, hitRatePct: 40 } } } };
const count = (html, grade) => html.split(`data-grade="${grade}"\n                  data-snapshot-key`).length - 1;

for (const selectedSignal of ['', 'Queen']) test(`Top Prop Results ${selectedSignal || 'full slate'}: the miss count always matches the cards on show`, () => {
  const opened = renderPropScorecardHtml({ scorecardData: data, selectedSignal });
  assert.match(opened, /data-grade="all"\s+aria-pressed="true"/);
  assert.equal(count(opened, 'hit'), 2);
  assert.equal(count(opened, 'miss'), 3);
  assert.match(opened, /3 missed · 1 pending/);

  const hits = renderPropScorecardHtml({ scorecardData: data, selectedSignal, tab: 'hits' });
  assert.equal(count(hits, 'hit'), 2);
  assert.equal(count(hits, 'miss'), 0);
  assert.doesNotMatch(hits, /3 missed/, 'no miss count above a list that hides misses');
  assert.match(hits, /Showing hits only/);
  assert.match(hits, /2 \/ 5 decided/, 'the record itself is unchanged');
});

test('the board opens Top Prop Results on All Results', () => {
  assert.match(readFileSync(new URL('../site/court-kings/board.js', import.meta.url), 'utf8'), /scorecardTab: 'all',/);
});

test('every hit gets one HIT stamp, even in a blowout; loss stamps go on misses only; cards stay compact', () => {
  const blow = (n, grade) => ({ ...row(n, grade), gameKey: 'g', espnGameId: '401', verifiedScore: { eventId: '401', gameKey: 'g', finalMargin: 46, awayScore: 85, homeScore: 131, source: 'espn_scoreboard_and_boxscore' } });
  const rows = [blow(1, 'hit'), blow(2, 'miss'), row(3, 'pending')];
  const html = renderPropScorecardHtml({ scorecardData: { ...data, allResults: rows, hits: rows.slice(0, 1) } });
  const cards = html.split('<article').slice(1).map(c => c.split('</article>')[0]);
  const has = (c, stamp) => c.includes(`data-stamp="${stamp}"`);
  assert.deepEqual(cards.map(c => [has(c, 'hit'), has(c, 'blowout')]), [[true, false], [false, true], [false, false]]);
  assert.match(cards[0], />HIT</, 'the word is kept for screen readers');
  assert.doesNotMatch(cards.join(''), /Pregame Score|Frozen pre-tip/);
  const css = readFileSync(new URL('../site/court-kings/scorecard-stamps.css', import.meta.url), 'utf8');
  assert.match(css, /\.cks-stamps \{[^}]*z-index: -1;[^}]*pointer-events: none;/);
  assert.match(css, /\.cks-neon-scorecard \.cks-stamps\.is-hit \{[^}]*z-index: 2;[^}]*pointer-events: none;/);
  assert.match(css, /\.cks-neon-scorecard \.cks-stamps\.is-hit \.cks-neon-hit \{[^}]*width: 108px;[^}]*z-index: 2;[^}]*pointer-events: none;/);
});

test('the fallback heading names King and Queen, and a signal view keeps its own name', () => {
  const full = renderPropScorecardHtml({ scorecardData: data }), queen = renderPropScorecardHtml({ scorecardData: data, selectedSignal: 'Queen' });
  assert.match(full, /cks-sc-slate-head">King and Queen results</); assert.doesNotMatch(full, /Overs by market|· full slate/);
  assert.match(queen, /Overs by market<\/span><\/strong>/); // owner, 29 Dec 2026: no signal name after it
});
