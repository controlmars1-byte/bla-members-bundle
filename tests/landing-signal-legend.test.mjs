import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('public landing legend names the five existing Signals and links to the existing Props board', async () => {
  const html = await readFile(new URL('../site/landing.html', import.meta.url), 'utf8');
  const fragment = html.match(/<section id="prop-signal-legend"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(fragment);
  assert.deepEqual([...fragment.matchAll(/<h3>([^<]+)<\/h3>/g)].map(match => match[1]), [
    'King Signal', 'Queen Alt Lines', 'Rebound Signal', 'Block Signal', 'Steal Signal'
  ]);
  assert.equal((fragment.match(/<svg[^>]+aria-hidden="true"/g) || []).length, 5);
  assert.match(fragment, /href="\/dashboard#\/\?member=court-kings"/);
  assert.doesNotMatch(fragment, /Elite Props|Assist Signal|hit rate|guarantee|criteria|top \d|\d+%/i);
});
