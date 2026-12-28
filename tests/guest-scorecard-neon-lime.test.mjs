import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guestSettledScorecard } from '../site/court-kings/guest-settled-view.mjs';
import { renderPropScorecardHtml } from '../site/court-kings/scorecard.js';

const css = readFileSync(new URL('../site/court-kings/scorecard-stamps.css', import.meta.url), 'utf8');

test('guest Neon Lime obsidian glass styles are strictly scoped to html.ck-guest', () => {
  const marker = '/* Non-member guest Top Prop Results: obsidian glass + electric Neon Lime (#c6ff00). Member view stays unchanged. */';
  const idx = css.indexOf(marker);
  assert.ok(idx > 0, 'Neon Lime guest section marker exists');

  const memberSection = css.slice(0, idx);
  const guestSection = css.slice(idx);

  assert.match(memberSection, /\.cks-week-box\[data-week="signal-king"\] \{[^}]*#39ff8c/, 'member King box stays emerald green');
  assert.match(memberSection, /html\.ck-guest \.cks-neon-signal:not\(\[data-signal="King"\]\):not\(\[data-signal="Queen"\]\) \{ display: none !important; \}/);

  assert.match(guestSection, /#c6ff00/);
  assert.match(guestSection, /backdrop-filter:\s*blur\(18px\)/);
  assert.match(guestSection, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(guestSection, /@supports \(background:\s*color-mix\(in oklab/);

  // Strip comments, keyframes, and unwrap @media / @supports headers so only inner selectors remain
  const stripped = guestSection
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@keyframes[\s\S]*?\}\s*\}/g, '')
    .replace(/@(?:media|supports)[^{]*\{/g, '');
  const selectorBlocks = [...stripped.matchAll(/([^{};]+)\{/g)].map((m) => m[1].trim()).filter(Boolean);
  assert.ok(selectorBlocks.length >= 12);
  for (const raw of selectorBlocks) {
    for (const part of raw.split(',')) {
      const sel = part.trim();
      if (!sel) continue;
      assert.ok(sel.startsWith('html.ck-guest '), `selector must be guest-scoped: "${sel}"`);
    }
  }
});

test('guest settled scorecard exposes zero pending bets and only King & Queen signals', () => {
  const kingRow = { id: 'k1', snapshotKey: 'k1', player: 'King Settled', side: 'over', market: 'pts', marketLabel: 'Points', line: 24.5, grade: 'hit', finalStat: 29, signals: ['King'], publicSettledEligible: true };
  const queenRow = { id: 'q1', snapshotKey: 'q1', player: 'Queen Settled', side: 'over', market: 'reb', marketLabel: 'Rebounds', line: 6.5, grade: 'hit', finalStat: 9, signals: ['Queen'], publicSettledEligible: true };
  const pendingRow = { id: 'p1', snapshotKey: 'p1', player: 'Pending Hidden', side: 'over', market: 'ast', marketLabel: 'Assists', line: 5.5, grade: 'pending', signals: ['King'], publicSettledEligible: true };
  const otherRow = { id: 'o1', snapshotKey: 'o1', player: 'Other Signal', side: 'over', market: 'pts', marketLabel: 'Points', line: 18.5, grade: 'hit', finalStat: 21, signals: ['Jack'], publicSettledEligible: true };
  const sample = {
    slateDate: '2026-12-27',
    allResults: [kingRow, queenRow, pendingRow, otherRow],
    signalsBreakdown: {
      King: { available: true, allResults: [kingRow, pendingRow] },
      Queen: { available: true, allResults: [queenRow] },
      Jack: { available: true, allResults: [otherRow] },
    },
  };

  const guestView = guestSettledScorecard(sample);
  assert.equal(guestView.guest, true);
  assert.equal(guestView.summary.pending, 0);
  assert.deepEqual(Object.keys(guestView.signalsBreakdown).sort(), ['King', 'Queen']);
  const serialized = JSON.stringify(guestView);
  assert.doesNotMatch(serialized, /Pending Hidden/);
  assert.doesNotMatch(serialized, /Other Signal/);

  const html = renderPropScorecardHtml({ scorecardData: guestView, tab: 'all' });
  assert.match(html, /King Settled/);
  assert.match(html, /Queen Settled/);
  assert.doesNotMatch(html, /Pending Hidden/);
  assert.doesNotMatch(html, /Other Signal/);
});
