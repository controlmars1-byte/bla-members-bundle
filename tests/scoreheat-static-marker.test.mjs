import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = file => readFileSync(new URL(`../site/court-kings/${file}`,import.meta.url),'utf8');
test('the Score Heat CSS hides both the 50 and 60 ruler markers',()=>{
  const css=read('board.css'), board=read('board.js');
  const ticks=Array.from(board.matchAll(/class="cks-heat-tick" style="--tick:(\d+)%" aria-hidden="true">(\d+)<\/span>/g),m=>[m[1],m[2]]);
  // v01 replaced the phone Score Heat block with the shared card meter; CSS rule stays intact.
  assert.deepEqual(ticks,[]);
  assert.match(css,/^\.cks-root article\.cks-mcard \.cks-mobile-heat-bar > \.cks-heat-tick\[aria-hidden="true"\] \{\s*display: none;\s*\}/m);
});
