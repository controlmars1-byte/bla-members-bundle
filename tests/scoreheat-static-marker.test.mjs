import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = file => readFileSync(new URL(`../site/court-kings/${file}`,import.meta.url),'utf8');
test('the Score Heat CSS hides only the existing static 65 ruler decoration',()=>{
  const css=read('board.css'), board=read('board.js');
  const ticks=Array.from(board.matchAll(/class="cks-heat-tick" style="--tick:(\d+)%" aria-hidden="true">(\d+)<\/span>/g),m=>[m[1],m[2]]);
  assert.deepEqual(ticks,[['50','50'],['65','65']]);
  const matches=Array.from(css.matchAll(/^([^\n{}]*\.cks-heat-tick\[style="--tick:(\d+)%"\]\[aria-hidden="true"\])\s*\{([^{}]+)\}/gm));
  assert.equal(matches.length,1);
  const [,selector,staticLabel,declarations]=matches[0];
  assert.equal(selector.trim(),'.cks-root article.cks-mcard .cks-mobile-heat-bar > .cks-heat-tick[style="--tick:65%"][aria-hidden="true"]');
  assert.equal(staticLabel,'65');
  assert.equal(declarations.trim(),'display: none;');
});
