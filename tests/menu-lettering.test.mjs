// Owner, 27 Dec 2026: the menu words use the block lettering of the logo, in white.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => readFileSync(new URL('../site/' + f, import.meta.url));
test('every menu word has its white block-letter picture in all three page colours, and no colour filter changes it', () => {
  const css = read('gemini/graffiti-art.css').toString(), theme = read('gemini/ck-ui-theme.css').toString();
  for (const k of ['props', 'top-prop-results', 'challenge-center', 'leaderboard', 'bot', 'settings']) for (const c of ['green', 'red', 'silver']) {
    assert.ok(css.includes(`/art/graffiti/nav-${k}-${c}.webp`), k + c); assert.ok(read(`art/graffiti/nav-${k}-${c}.webp`).length > 1500);
  }
  assert.match(theme, /\[data-gfx\^="nav-"\] \{filter:none!important;opacity:1!important\}/);
});
