import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const bundle = readFileSync(new URL('../site/assets/index-e710ec1d32.js', import.meta.url), 'utf8');
test('My Progress heading has no crown glyph, days or growth chips; heading, toggle and tiles stay', () => {
  const at = bundle.indexOf('className:"ck-prog3d-title"'), block = bundle.slice(at, at + 420);
  assert.ok(at > 0);
  assert.doesNotMatch(bundle, /ck-prog3d-pill/);
  assert.match(block, /^className:"ck-prog3d-title",children:\[a\.jsx\("strong",\{children:"MY PROGRESS"\}\)\]/, 'the heading is the first and only thing in its row');
  assert.match(block, /ck-prog3d-toggle/); assert.match(bundle, /ck-prog3d-grid/);
});
