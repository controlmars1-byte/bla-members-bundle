import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const board=readFileSync(new URL('../site/court-kings/board.js',import.meta.url),'utf8');
test('art in exactly the three card/row renderers and only for computed King Signal',()=>{
 for(const f of ['renderBeginnerCard','renderProMobileCard','renderProTableRow']){
  const block=board.slice(board.indexOf('function '+f+'(')).split('\n  function ')[0];
  assert.match(block,/locallyQualifiedKing && r\.isKingSignal === true \? CK_QUALIFIED_KING_MURAL/);
  assert.ok(board.includes(f+'(r, selected, ds.kingIds.has(r.id))'));
 }
 assert.doesNotMatch(board.slice(board.indexOf('function renderBreakdownPanel(')).split('\n  function ')[0],/CK_QUALIFIED_KING_MURAL/);
 assert.match(board,/class="cks-qualified-king-mural"[^>]+alt="King Signal"/);
});
test('badge is the exact approved standalone WebP',()=>{
 const asset=readFileSync(new URL('../site/court-kings/luka-king-signal.458ff037.webp',import.meta.url));
 assert.equal(createHash('sha256').update(asset).digest('hex'),'458ff037ec448dd4ed292d66207b211aadf456b42a25d653012f9c88b1dfa935');
});
