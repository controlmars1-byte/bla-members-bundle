import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = file => readFileSync(new URL(`../site/court-kings/${file}`, import.meta.url), 'utf8');

test('visible score displays drop the /100 suffix while the 0-100 meter and 50 marker stay', () => {
  const board = read('board.js');
  assert.equal(board.includes("toFixed(1)}/100"), false);
  assert.equal(board.includes("toFixed(1) + '/100'"), false);
  assert.match(board, /aria-valuemax="100"/);
  assert.match(board, /class="cks-heat-tick" style="--tick:50%" aria-hidden="true">50<\/span>/);
});

test('Shot Zones points badge is enlarged with outlined graffiti and keeps semantic colours', () => {
  const css = read('board.css');
  assert.match(css, /\.cks-graffiti-sz-pts \{\s*font-size: clamp\(1\.4rem, 5\.4vw, 1\.9rem\) !important;/);
  assert.match(css, /\.cks-graffiti-sz-pts\.cks-pos \{/);
  assert.match(css, /\.cks-graffiti-sz-pts\.cks-neg \{/);
  assert.match(css, /-webkit-text-stroke: 0\.35px #07130f;/);
  assert.match(css, /-webkit-text-fill-color: currentColor !important;/);
  assert.match(css, /cks-graffiti-sz-pts\.cks-pos \{\s*color: #a8ffd2 !important/);
  assert.match(css, /cks-graffiti-sz-pts\.cks-neg \{\s*color: #ffaaa0 !important/);
  assert.match(css, /cks-graffiti-sz-pts\.cks-neu \{\s*color: #ffe3a0 !important/);
});

test('six zone selectors stay compact and keep the selected and tap states', () => {
  const css = read('board.css');
  assert.match(css, /\.cks-zone-pill\[aria-pressed="true"\],\s*html body :is\(\.cks-root, \.cks-filters-portal\) \.cks-graffiti-shotzones \.cks-zone-pill\.is-active/);
  assert.match(css, /\.cks-zone-pill:active:not\(:disabled\) \{/);
});

test('matchup carousel cards use the real away and home team colour variables', () => {
  const css = read('board.css');
  assert.match(css, /html:not\(\[data-mb-style="d"\]\) body :is\(\.cks-root, \.cks-filters-portal\) \.cks-game-card \{[\s\S]*?--cks-away-color[\s\S]*?--cks-home-color/);
  const board = read('board.js');
  assert.match(board, /style="--cks-away-color:\$\{awayColor\};--cks-home-color:\$\{homeColor\};"/);
  assert.match(board, /<span class="cks-game-pcount">\$\{esc\(pCount\)\}<\/span>|class="cks-game-pcount">\$\{esc\(pCount\)\}/);
});
