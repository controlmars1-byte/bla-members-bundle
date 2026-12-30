import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { existsSync, readFileSync } from 'node:fs';
import { ckOfficialLadderView } from '../site/ladder-official.mjs';
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const code = read('site/gemini/challenge-ladder.js'), html = read('site/challenge-center.html'), css = read('site/gemini/ladder-props.css');

// TEST DATA ONLY: made-up names in the shapes the signed-in read endpoints return.
async function show(source, answers = {}) {
  const box = { innerHTML: '' }, calls = [], window = {};
  const base = { '/api/ladder/official': ckOfficialLadderView(), '/api/public/leaderboards': { ladderLeaders: [{ id: 'other', rank: 1, displayName: 'Other Member' }] } };
  const document = { getElementById: id => (id === 'tiffany-last-three' ? box : null), querySelector: () => null, querySelectorAll: () => [], createElement: () => ({}), dispatchEvent() {}, body: { addEventListener() {} } };
  const get = (url, o) => { calls.push(`${o?.method || 'GET'} ${url}`); const a = { ...base, ...answers }[url]; return Promise.resolve({ ok: a !== undefined, status: a === undefined ? 401 : 200, json: async () => a ?? {} }); };
  vm.runInNewContext(code, { document, window, fetch: get, Event, localStorage: { getItem: k => (k === 'ck.ladder.daysSource' ? source : ''), setItem() {} } });
  await window.CKChallengeLadder.refresh(); await new Promise(r => setTimeout(r, 20));
  return { out: box.innerHTML, calls };
}

test('published ladder: real days, compact names, live results, and unpublished days are never badged', async () => {
  const { out } = await show('tiffany');
  assert.equal((out.match(/class="lp-card/g) || []).length, 6, 'recorded days only, no future placeholders');
  assert.equal((out.match(/class="lp-stack"/g) || []).length, 1);
  assert.match(out, /^<div class="lp-stack" data-run="current" data-state="active"/);
  assert.equal(out.match(/data-ladder-day="(\d+)"/)[1], '6', 'latest day is on top');
  assert.match(out, /<b>S\. Gilgeous-Alexander<\/b>/);
  assert.match(out, /Shai Gilgeous-Alexander · Over 29\.5 · Points/, 'full original details stay inside the card');
  assert.equal((out.match(/ladder-props\/hit\.webp/g) || []).length, 6);
  assert.doesNotMatch(out, /Upcoming|data-ladder-day="(7|8|9|10)"|SLAM DUNK/);
});

test('a device that last used the removed Member choice sees the published ladder, and nothing extra is read or written', async () => {
  const { out, calls } = await show('member');
  assert.equal(out, (await show('tiffany')).out);
  assert.ok(!calls.some(c => /bot\/alerts|follow-card/.test(c) || !c.startsWith('GET ')));
});

test('hostile text in a pick is shown as text, never as page code', async () => {
  const official = ckOfficialLadderView(); official.days = official.days.map(d => (d.day === 1 ? { ...d, legs: [{ player: '<img src=x onerror=1>', market: '<b>', line: '1+' }] } : d));
  const { out } = await show('tiffany', { '/api/ladder/official': official });
  assert.match(out, /&lt;img/); assert.doesNotMatch(out, /<img src=x/);
});

test('approved heading and art are in place', () => {
  const head = html.match(/<h2 data-days-title[^>]*>[\s\S]*?<\/h2>/)[0];
  assert.match(head, /aria-label="AI LADDER CHALLENGE PROPS"/); assert.doesNotMatch(head, /Rocket|Tiffany/);
  assert.match(head, /class="lp-title-plaque"/);
  assert.match(head, /data-ck-ball3d="lp-title-ball"/);
  for (const f of ['title', 'frame-hit', 'frame-neutral', 'prop-row', 'hit', 'pending', 'miss', 'void']) assert.ok(existsSync(new URL(`../site/art/ladder-props/${f}.webp`, import.meta.url)), f);
  assert.match(css, /repeat\(3, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.lp-title-plaque\s*\{/);
});
