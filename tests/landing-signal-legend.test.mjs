import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('public landing page does not explain what the signals are (owner, 25 Dec 2026)', async () => {
  const html = await readFile(new URL('../site/landing.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /prop-signal-legend|What the signals mean|King Signal|Queen Alt Lines|Rebound Signal|Block Signal|Steal Signal/);
});
