import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const css = read('site/gemini/graffiti-art.css');
const js = read('site/gemini/graffiti-art.js');

test('every painted file used by the site exists, and every shipped file is used', () => {
  const used = new Set([...(css + read('site/gemini/matchup-font.css')).matchAll(/\/art\/graffiti\/([\w-]+\.webp)/g)].map(m => m[1]));
  for (const f of used) assert.ok(existsSync(new URL(`../site/art/graffiti/${f}`, import.meta.url)), f);
  assert.deepEqual(readdirSync(new URL('../site/art/graffiti', import.meta.url)).filter(f => !used.has(f)), []);
  for (const m of js.matchAll(/: "([a-z][a-z0-9-]+)"/g)) assert.match(css, new RegExp(`\\[data-gfx="${m[1]}"\\]`), m[1]);
});

test('art is placed only on an exact real label, and live counts are kept', () => {
  const vm = createRequire(import.meta.url)('node:vm');
  const root = {}; vm.runInNewContext(js, { globalThis: root, window: undefined, String });
  const match = root.CKGraffitiMatch || null;
  assert.ok(match);
  const plain = v => v && JSON.parse(JSON.stringify(v));
  const names = { 'filters & sorting': 'filters-sorting', matchup: 'matchup' };
  assert.deepEqual(plain(match('Filters & sorting (2)', names)), { art: 'filters-sorting', count: '(2)' });
  assert.deepEqual(plain(match(' Filters & sorting (3 active) ', names)), { art: 'filters-sorting', count: '(3 active)' });
  assert.deepEqual(plain(match('Matchup', names)), { art: 'matchup', count: '' });
  assert.equal(match('Matchup Score', names), null);
});

test('art never edits text, links or data, and every page loads it', () => {
  assert.doesNotMatch(js, /innerHTML|textContent\s*=|\.href\s*=|setAttribute\("href|fetch\(|addEventListener/);
  for (const page of ['bot', 'challenge-center', 'index', 'landing', 'leaderboard', 'profile', 'settings']) {
    const html = read(`site/${page}.html`);
    assert.equal(html.split('/gemini/graffiti-art.css').length, 2, page);
    assert.equal(html.split('/gemini/graffiti-art.js').length, 2, page);
  }
});

test('Elite badge is only for real Elite Props that are not King Signals', () => {
  for (const line of css.split('\n').filter(l => l.includes('is-pinned-top'))) assert.match(line, /\.is-pinned-top:not\(\.is-king-signal\)/);
});

test('painted FILTERS and + ADD keep the native label, and other slip labels stay as text', () => {
  const vm = createRequire(import.meta.url)('node:vm');
  const root = {}; vm.runInNewContext(js, { globalThis: root, window: undefined, String });
  const art = (s, n) => { const m = root.CKGraffitiMatch(s, n); return m && [m.art, m.count]; };
  assert.deepEqual(Array.from(art('Filters (2)', { filters: 'filters' })), ['filters', '(2)']);
  assert.deepEqual(Array.from(art('+ Add', { '+ add': 'add' })), ['add', '']);
  for (const plain of ['✓ In Slip', '+ Add to Slip', '+ Add Alt Over 4.5 (-140) to Slip']) assert.equal(art(plain, { '+ add': 'add' }), null, plain);
  assert.match(js, /filters: "filters"/); assert.match(js, /\.cks-table \[data-act='toggle-list'\]/);
});
