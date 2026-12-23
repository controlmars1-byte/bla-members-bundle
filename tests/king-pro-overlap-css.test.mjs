import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

test('the original King badge anchors only in qualified desktop Pro, with its supported-browser and row boundaries',()=>{
  const root=new URL('../site/court-kings/',import.meta.url);
  const css=readFileSync(new URL('board.css',root),'utf8');
  const anchor=css.slice(css.indexOf('/* Anchor the original King graphic'));
  assert.match(anchor,/^\/\* Anchor the original King graphic[^\n]*\*\/\n@media \(min-width: 761px\) \{\n  @supports \(anchor-scope: --cks-pro-king-portrait\) and \(left: anchor\(center\)\) \{/);
  assert.equal((anchor.match(/html\.ck-auth-on\[data-ck-mode="pro"\] \.cks-root tr\.cks-row /g)||[]).length,4);
  assert.match(anchor,/\.cks-player-cell:has\(\.cks-player-name > \.cks-qualified-king-mural\)\s*\{[^}]+anchor-scope: --cks-pro-king-portrait;[^}]+min-block-size: 128px;/);
  assert.match(anchor,/position-anchor: --cks-pro-king-portrait;[^}]+left: anchor\(center\);[^}]+top: calc\(anchor\(bottom\) - 11\.23px\)/s);
  assert.doesNotMatch(anchor,/\.cks-(?:bcard|mcard)|url\(/);
  assert.equal(createHash('sha256').update(readFileSync(new URL('luka-king-signal.458ff037.webp',root))).digest('hex'),'458ff037ec448dd4ed292d66207b211aadf456b42a25d653012f9c88b1dfa935');
});
