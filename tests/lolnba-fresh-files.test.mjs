import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { site } from './helpers-lolnba-site.mjs';

const root = new URL('../site/game/', import.meta.url).pathname, html = readFileSync(join(root, 'index.html'), 'utf8');
// What the old public game loaded. Browsers were allowed to keep these for a day, and to show the kept copy first.
const OLD = `arena full-screen ghost-practice heads input main presentation smooth steering graphics/court-kart graphics/head-assets graphics/head-slots graphics/hoop-fire
  graphics/kart-style graphics/lava-tiles graphics/loop-map graphics/loop-track graphics/night-court-art graphics/race-audio graphics/rocket-visuals graphics/shot-clock-half-court
  graphics/track-life graphics/trackside shared/characters shared/constants shared/course shared/purple-bank shared/race-countdown shared/race-ghost shared/rocket-mode shared/sim
  shared/spring-pad-roles shared/spring-shortcut`.split(/\s+/).map((name) => `${name}.js`).concat('style.css');

test('a phone that kept files from the old public game never mixes them with this page', () => {
  const map = JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1]).imports, asked = new Set(), seen = new Set();
  // The real address of every file the page loads: the tags first, then everything those files import, through the page's own map.
  const take = (file) => {
    if (seen.has(file)) return; seen.add(file);
    for (const [, to] of readFileSync(join(root, file), 'utf8').matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g)) { const next = normalize(join(dirname(file), to)); asked.add(map[`./${next}`] ?? `./${next}`); take(next); }
  };
  for (const [, to] of html.matchAll(/(?:src|href)="(\.\/[^"]+\.(?:js|css)[^"]*)"/g)) asked.add(to);
  take('main.js');
  const old = [...asked].filter((address) => OLD.includes(address.slice(2)));
  assert.deepEqual(old, [], 'asked for under an address the old game used');
  for (const [from, to] of Object.entries(map)) if (from.startsWith('./')) { assert.equal(to, `${from}?v=2`); assert.ok(seen.has(from.slice(2)), `${from} is not used any more`); }
});

test('the new files are for members only and are never kept', { timeout: 60000 }, async (t) => {
  const s = await site(t, [], { WHOP_TEST_PAID_EMAILS: 'fresh@race.example.com' }), cookie = await s.account('fresh@race.example.com'), get = (path, headers) => fetch(s.origin + path, { headers, redirect: 'manual' });
  for (const path of ['/game/index.html', '/game/main.js?v=2', '/game/shared/sim.js?v=2', '/game/style.css?v=2']) {
    const mine = await get(path, { cookie }), none = await get(path, {}); assert.equal(mine.status, 200, path); assert.equal(mine.headers.get('cache-control'), 'private, no-store', path); assert.notEqual(none.status, 200, path);
    if (path === '/game/index.html') {
      for (const res of [mine,none]) assert.equal(res.headers.get('x-ck-race-items'),'v2');
    }
  }
});
