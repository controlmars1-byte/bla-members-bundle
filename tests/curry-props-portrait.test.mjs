import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { curryPropsPortraitFor } from '../site/court-kings/curry-props-portrait.mjs';
import { austinPropsPortraitFor } from '../site/court-kings/austin-props-portrait.mjs';

const curry = { team: 'GSW', nbaPlayerId: '201939', nbaStats: {nbaPlayerId: 201939}, espnPlayerId: '3975' };
const asset = '/court-kings/heads/201939-warriors-hoodie.ef085f89f4680ed9.webp';
const targets = ['beginner-card', 'pro-mobile-card', 'pro-desktop-row'];

test('Curry uses exact normalized NBA identity in the three existing rankings surfaces', () => {
  for (const surface of targets) {
    for (const isKingSignal of [false, true, undefined]) {
      assert.equal(curryPropsPortraitFor({ ...curry, isKingSignal }, surface)?.path, asset);
    }
    assert.equal(curryPropsPortraitFor({team:'GSW',nbaPlayerId:201939},surface)?.path,asset);
    assert.equal(curryPropsPortraitFor({team:'GSW',nbaStats:{nbaPlayerId:'201939'}},surface)?.path,asset);
    for (const conflicting of [
      {nbaPlayerId:1630559},{nbaStats:{nbaPlayerId:'1630559'}},{espnPlayerId:4066457},
      {nbaPlayerId:'0201939'},{nbaPlayerId:['201939']},{team:'LAL'},{team:undefined},
    ]) {
      assert.equal(curryPropsPortraitFor({...curry,...conflicting},surface),null);
    }
    assert.equal(curryPropsPortraitFor({team:'GSW',espnPlayerId:3975,player:'Stephen Curry'},surface),null);
    assert.equal(curryPropsPortraitFor({team:'GSW',player:'Stephen Curry'},surface),null);
  }
});

test('leaves Austin, legacy portraits and all out-of-scope surfaces alone', () => {
  for (const surface of ['',undefined,'expanded','leaderboard','watchlist','mylist','slip','global', 'props-drawer', 'props-top50']) {
    assert.equal(curryPropsPortraitFor(curry,surface),null);
  }
  for (const surface of targets) {
    const austin={team:'LAL',nbaPlayerId:'1630559',espnPlayerId:'4066457'};
    assert.equal(curryPropsPortraitFor(austin,surface),null);
    assert.match(austinPropsPortraitFor(austin,surface).path,/1630559-lakers-hoodie/);
  }
  const board=readFileSync(new URL('../site/court-kings/board.js',import.meta.url),'utf8');
  assert.match(board,/austinPropsPortraitFor\(row, propsSurface\) \?\? curryPropsPortraitFor\(row, propsSurface\)/);
  assert.match(board,/renderPlayerAvatar\(selected, 'cks-avatar-lg', 'props-drawer'\)/);
  assert.equal((board.match(/locallyQualifiedKing && r.isKingSignal === true \? CK_QUALIFIED_KING_MURAL/g)||[]).length,3);
});

test('the exact approved source WebP and alpha encoding are unmodified', () => {
  const image=readFileSync(new URL(`../site${asset}`,import.meta.url));
  assert.equal(image.length,905756);
  assert.equal(image.subarray(8,12).toString(),'WEBP');
  assert.equal(createHash('sha256').update(image).digest('hex'),'ef085f89f4680ed940e0df783b9411f4d2d93785efe8053cb778b6711ed5eef0');
});
