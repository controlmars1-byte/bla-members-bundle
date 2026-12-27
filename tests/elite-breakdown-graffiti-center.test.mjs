import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('Elite graffiti is centered in a dedicated row only on the mobile breakdown',()=>{
 const css=readFileSync(new URL('../site/court-kings/board.css',import.meta.url),'utf8');
 assert.match(css,/\.cks-breakdown-royal \.cks-breakdown-elite\s*\{[^}]*position:absolute; top:3px; left:6px;[^}]*transform:rotate\(-7deg\)/s);
 assert.match(css,/@media \(max-width: 760px\) \{\s*\.cks-drawer\.cks-breakdown-royal\.is-mobile-open \.cks-breakdown-elite\s*\{\s*position:relative; top:auto; left:auto; width:max-content; margin:0 auto 4px;\s*\}\s*\}/);
});
