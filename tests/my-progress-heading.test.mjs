import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const bundle = readFileSync(new URL('../site/assets/index-e710ec1d32.js', import.meta.url), 'utf8');
test('My Progress heading has no days or growth chips; heading, toggle and tiles stay', () => {
  const at = bundle.indexOf('className:"ck-prog3d-title"'), block = bundle.slice(at, at + 420);
  assert.ok(at > 0);
  assert.doesNotMatch(bundle, /ck-prog3d-pill/);
  assert.match(block, /children:"MY PROGRESS"\}\)\]/);
  assert.match(block, /ck-prog3d-toggle/); assert.match(bundle, /ck-prog3d-grid/);
});
