import { test } from 'node:test';
import assert from 'node:assert/strict';
import { APPEARANCE_KEY, chooseAppearance, currentAppearance, restoreAppearance } from '../site/foundations/appearance.js';

test('Neon is the default; malformed preferences select Neon', () => {
  const root = { dataset: {} };
  assert.equal(currentAppearance(root), 'neon');
  assert.equal(restoreAppearance(root, () => undefined), 'neon');
  for (const invalid of ['sepia', '__proto__', '', null, undefined, 123]) {
    assert.equal(restoreAppearance(root, () => ({ getItem: () => invalid })), 'neon');
  }
  assert.equal(root.dataset.ckAppearance, 'neon');
});

test('all three themes apply immediately and persist across a fresh page root', () => {
  const root = { dataset: {} }, other = { dataset: {} };
  const data = new Map();
  const storage = () => ({ getItem: key => data.get(key), setItem: (key, value) => data.set(key, value) });
  for (const theme of ['neon', 'glass', 'pro', 'neon']) {
    assert.deepEqual(chooseAppearance(root, theme, storage), { theme, saved: true });
    assert.equal(currentAppearance(root), theme);
    assert.equal(data.get(APPEARANCE_KEY), theme);
    assert.equal(restoreAppearance(other, storage), theme);
  }
});

test('legacy Classic storage can resolve only to Pro, never a fourth theme', () => {
  const root = { dataset: {} };
  assert.equal(restoreAppearance(root, () => ({ getItem: () => 'classic' })), 'pro');
  assert.equal(root.dataset.ckAppearance, 'pro');
});

test('a blocked storage getter or write does not break appearance', () => {
  const root = { dataset: {} };
  const blocked = () => { throw new Error('Storage blocked'); };
  assert.equal(restoreAppearance(root, blocked), 'neon');
  assert.deepEqual(chooseAppearance(root, 'glass', blocked), { theme: 'glass', saved: false });
  assert.equal(currentAppearance(root), 'glass');
  const writeBlocked = () => ({ setItem: () => { throw new Error('Quota'); } });
  assert.deepEqual(chooseAppearance(root, 'pro', writeBlocked), { theme: 'pro', saved: false });
});
