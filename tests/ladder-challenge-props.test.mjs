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

test('Tiffany tab: real days, compact names, live results, and unpublished days are never badged', async () => {
  const { out } = await show('tiffany');
  assert.equal((out.match(/class="lp-card/g) || []).length, 10);
  assert.match(out, /<b>S\. Gilgeous-Alexander<\/b>/);
  assert.match(out, /Shai Gilgeous-Alexander · Over 29\.5 · Points/, 'full original details stay inside the card');
  assert.equal((out.match(/ladder-props\/hit\.webp/g) || []).length, 6);
  const day9 = out.split('data-ladder-day="9"')[1].split('data-ladder-day="10"')[0];
  assert.match(day9, /Upcoming/); assert.doesNotMatch(day9, /\.webp|Odds/);
});

test('Member tab: only your own Ladder pick and picks you accepted; nobody else is read or named', async () => {
  const run = { run: { pick: { day: '2026-12-23', level: 2, status: 'MISS', stake: 100, odds: 1.62, legs: [{ player: 'Test One', market: 'PTS', side: 'over', lineNum: 9.5, odds: 1.62 }] } } };
  const alerts = { alerts: [
    { id: 'a', source: 'ck:secret-id', postedAt: '2026-12-24T01:00:00Z', player: 'Test Two + Test Three', prop: 'REB + AST', line: 'over 4.5 + under 3.5', odds: 1.8, accepted: true },
    { id: 'b', source: 'ck:secret-id', postedAt: '2026-12-24T01:00:00Z', player: 'Not Accepted', prop: 'REB', line: 'over 4.5', odds: 1.8, accepted: false },
    { id: 'c', source: 'tiffany_ai', postedAt: '2026-12-24T01:00:00Z', player: 'Tiffany Pick', prop: 'REB', line: 'over 4.5', odds: 1.8, accepted: true },
  ] };
  const { out, calls } = await show('member', { '/api/ladder/personal?mode=member-game': run, '/api/bot/alerts': alerts });
  assert.match(out, /<b>T\. One<\/b>/); assert.match(out, /ladder-props\/miss\.webp/);
  assert.match(out, /<b>T\. Two<\/b>/); assert.match(out, /<b>T\. Three<\/b>/); assert.match(out, /Under 3\.5/);
  assert.doesNotMatch(out, /Not Accepted|Tiffany Pick|secret-id|Other Member|Shai/);
  assert.match(out, /Earlier history is unavailable/);
  assert.ok(!calls.some(c => /follow-card/.test(c)));
});

test('Member tab: signed out and empty states say so, with no zeros', async () => {
  assert.match((await show('member')).out, /Sign in to see the Ladder picks you accepted/);
  const { out } = await show('member', { '/api/ladder/personal?mode=member-game': { run: null }, '/api/bot/alerts': { alerts: [] } });
  assert.match(out, /You have no accepted Ladder picks yet/); assert.doesNotMatch(out, /\b0\b/);
});

test('hostile text in a pick is shown as text, never as page code', async () => {
  const run = { run: { pick: { day: '2026-12-23', level: 1, status: 'HIT', odds: 1.6, legs: [{ player: '<img src=x onerror=1>', market: '<b>', side: 'over', lineNum: 1 }] } } };
  assert.doesNotMatch((await show('member', { '/api/ladder/personal?mode=member-game': run })).out, /<img src=x/);
});

test('approved heading, tabs and art are in place', () => {
  const head = html.match(/<h2 data-days-title>[\s\S]*?<\/h2>/)[0];
  assert.match(head, /alt="AI LADDER CHALLENGE PROPS"/); assert.doesNotMatch(head, /Rocket|Tiffany/);
  for (const f of ['title', 'tab-tiffany', 'tab-member', 'frame-hit', 'frame-neutral', 'prop-row', 'hit', 'pending', 'miss', 'void']) assert.ok(existsSync(new URL(`../site/art/ladder-props/${f}.webp`, import.meta.url)), f);
  assert.match(css, /repeat\(3, minmax\(0, 1fr\)\)/);
});
