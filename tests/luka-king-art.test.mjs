import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {hasLukaKingArt} from '../site/court-kings/luka-king-art.mjs';

test('art is limited to the exact Luka identity with existing King Signal', () => {
  for (const ids of [{nbaPlayerId:'1629029'},{espnPlayerId:3945274},{nbaStats:{nbaPlayerId:1629029},espnPlayerId:'3945274'}]) {
    assert.equal(hasLukaKingArt({...ids,isKingSignal:true},true),true);
    assert.equal(hasLukaKingArt({...ids,isKingSignal:false},true),false);
    assert.equal(hasLukaKingArt({...ids,isKingSignal:true},false),false);
  }
  for (const ids of [{player:'Luka Dončić'},{nbaPlayerId:'1630559'},{nbaPlayerId:'1629029',espnPlayerId:4432166},{nbaPlayerId:'1630559',espnPlayerId:3945274}, {nbaPlayerId:'01629029'},{nbaPlayerId:'1629029',nbaStats:{nbaPlayerId:'1630559'}}]) {
    assert.equal(hasLukaKingArt({...ids,isKingSignal:true},true),false);
  }
});

test('only compact mobile renders the mural and uses the approved original bytes', () => {
  const source = readFileSync(new URL('../site/court-kings/board.js', import.meta.url),'utf8');
  const [before, mobile] = source.split('  function renderProMobileCard(');
  assert.doesNotMatch(before,/cks-luka-king-mural/);
  assert.match(mobile.split('  function render() {')[0],/lukaKingArt \? `<img class="cks-luka-king-mural"/);
  const bytes=readFileSync(new URL('../site/court-kings/luka-king-signal.458ff037.webp', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),'458ff037ec448dd4ed292d66207b211aadf456b42a25d653012f9c88b1dfa935');
});
