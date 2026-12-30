import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { austinPropsPortraitFor } from '../site/court-kings/austin-props-portrait.mjs';

const austin = { team: 'LAL', player: 'Austin Reaves', nbaPlayerId: '1630559', nbaStats: {nbaPlayerId: 1630559}, espnPlayerId: '4066457' };
const asset = '/court-kings/heads/1630559-lakers-hoodie.5f24bf217e9c86e3.webp';
const targets = ['beginner-card', 'pro-mobile-card', 'pro-desktop-row'];

test('only explicitly scoped Props surfaces accept exact Austin IDs, independently of eligibility', () => {
  for (const surface of targets) {
    for (const isKingSignal of [false, true, undefined]) {
      assert.equal(austinPropsPortraitFor({ ...austin, isKingSignal }, surface)?.path, asset);
    }
    for (const evidence of [{nbaPlayerId: 1630559}, {nbaStats:{nbaPlayerId:'1630559'}}, {espnPlayerId:4066457}]) {
      assert.equal(austinPropsPortraitFor({team:'LAL', ...evidence}, surface)?.path, asset);
    }
    for (const identity of [
      { nbaPlayerId: '1629029' }, { nbaStats: { nbaPlayerId: '1629029' } },
      { espnPlayerId: '3945274' }, { nbaPlayerId: '01630559' },
      { nbaPlayerId: ['1630559'] }, { team: 'BOS' }, { team: undefined },
    ]) {
      assert.equal(austinPropsPortraitFor({ ...austin, ...identity }, surface), null);
    }
    assert.equal(austinPropsPortraitFor({team:'LAL', player:'Austin Reaves'}, surface), null);
  }
});

test('does not replace the portrait in global, expanded, list or other surfaces', () => {
  for (const surface of ['', undefined, 'desktop', 'expanded', 'leaderboard', 'watchlist', 'mylist', 'global', 'slip', 'props-drawer', 'props-top50']) {
    assert.equal(austinPropsPortraitFor(austin, surface), null);
  }
});

test('native renderer opts in once per ranking presentation and retains original drawer and scoring routes', () => {
  const board = readFileSync(new URL('../site/court-kings/board.js', import.meta.url), 'utf8');
  for (const surface of targets) assert.equal((board.match(new RegExp(`renderPlayerAvatar\\(r, '(?:cks-avatar-lg)?', '${surface}'\\)`, 'g')) || []).length, 1);
  assert.match(board, /renderPlayerAvatar\(selected, 'cks-avatar-lg', 'props-drawer'\)/);
  assert.match(board, /renderPlayerAvatar\(item, 'cks-avatar-sm', 'props-drawer'\)/);
  assert.equal((board.match(/locallyQualifiedKing && r.isKingSignal === true \? CK_QUALIFIED_KING_MURAL/g) || []).length, 3);
});

test('approved original exact WebP bytes, no re-encoding', () => {
  const image = readFileSync(new URL(`../site${asset}`, import.meta.url));
  assert.equal(image.length, 905280);
  assert.equal(image.subarray(8, 12).toString(), 'WEBP');
  assert.equal(createHash('sha256').update(image).digest('hex'), '5f24bf217e9c86e3b6d66b0d48c69fdace4d1f7d968f26652be1a8d99bf78081');
});
