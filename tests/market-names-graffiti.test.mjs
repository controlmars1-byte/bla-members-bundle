import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';

test('Overs by market: only the prop name on each box is green graffiti; the counts keep their own style', () => {
  const css = readFileSync(new URL('../site/court-kings/scorecard-stamps.css', import.meta.url), 'utf8');
  assert.match(css, /\.cks-sc-market > summary > span > small:first-child \{[^}]*--ck-mu-plain[^}]*color: #4dffa6/);
  const row = { snapshotKey: 'a', player: 'A', market: 'pa', marketLabel: 'Pts + Ast', side: 'over', line: 9.5, finalStat: 12, grade: 'hit', originalScore: 70 };
  const html = renderPropScorecardHtml({ scorecardData: { slateDate: '2026-12-26', allResults: [row] } });
  assert.match(html, /<summary>\s*<span><small>Pts \+ Ast<\/small>\s*<strong>1 \/ 1 decided/, 'the name is still the first line, as real text');
});
