import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getWeekResults } from '../site/court-kings/scorecard-server.mjs';
import { renderPropScorecardHtml, renderWeekBoxes } from '../site/court-kings/scorecard.js';

const nowMs = Date.parse('2026-12-27T20:00:00Z');
const e = (id, player, score, over = {}) => ({ snapshotKey: 'k' + id, player, playerKey: player.toLowerCase(), espnPlayerId: String(id), espnGameId: '401', gameKey: 'DEN-LAL', game: 'DEN @ LAL', market: 'pts', marketLabel: 'Points', side: 'over', line: 15, originalScore: score, signals: ['King'], signalsEvaluated: true, ...over });
const box = [['1', 'A', '20'], ['2', 'B', '9'], ['3', 'C', '14'], ['4', 'D', '16']];
const queen = line => ({ signals: ['Queen'], queenAltLine: { line, source: 'BALLDONTLIE' } });
const entries = [e(1, 'A', 70), e(2, 'B', 69.9), e(3, 'C', 80, queen(10)), e(4, 'D', 61, queen(12)), e(5, 'Dnp', 90)];
const docs = {
  'court-kings/scorecard/v1/index': { dates: ['2026-12-16', '2026-12-26', '2026-12-27'] },
  'court-kings/scorecard/v1/2026-12-16': { slateDate: '2026-12-16', entries },
  'court-kings/scorecard/v1/2026-12-26': { slateDate: '2026-12-26', updatedAt: 'x', entries },
  'court-kings/scorecard/v1/2026-12-27': { slateDate: '2026-12-27', entries: [e(1, 'A', 75, { espnGameId: '402', gameKey: 'BOS-MIA' }), e(2, 'B', 65, { espnGameId: '402', gameKey: 'BOS-MIA' })] },
};
let calls = 0;
const fetchImpl = async url => {
  calls++;
  const status = { type: { completed: true, state: 'post', name: 'STATUS_FINAL' } };
  if (/dates=20261226/.test(url)) return Response.json({ events: [{ id: '401', competitions: [{ status, competitors: [{ homeAway: 'away', team: { abbreviation: 'DEN' }, score: '100' }, { homeAway: 'home', team: { abbreviation: 'LAL' }, score: '110' }] }] }] });
  if (/event=401/.test(url)) return Response.json({ boxscore: { players: [{ statistics: [{ keys: ['minutes', 'points'], athletes: [...box.map(([id, displayName, pts]) => ({ athlete: { id, displayName }, stats: ['30', pts] })), { athlete: { id: '5', displayName: 'Dnp' }, didNotPlay: true, stats: [] }] }] }] } });
  return Response.json({ events: [] });
};
const kv = { get: async k => docs[k] ?? null, set: async () => assert.fail('reading the boxes never writes') };

test('the boxes count official results only, split at 70, since the fresh start', async () => {
  const w = await getWeekResults({ kv, fetchImpl, nowMs });
  assert.deepEqual(w.all, { hits: 2, misses: 2 }, 'voids, pending and the archived day are left out');
  assert.deepEqual([w.over70, w.under70], [{ hits: 1, misses: 1 }, { hits: 1, misses: 1 }], 'exactly 70 counts as 70 and over');
  assert.deepEqual([w.alt, w.regular], [{ hits: 2, misses: 0 }, { hits: 1, misses: 1 }], 'the same props on both lines');
  assert.deepEqual([w.signals.King, w.signals.Queen], [{ hits: 1, misses: 1 }, { hits: 2, misses: 0 }]);
  assert.equal(w.pendingToday, 2);
  const before = calls; await getWeekResults({ kv, fetchImpl, nowMs: nowMs + 10 * 60000 });
  assert.equal(calls - before, 1, 'a finished day is not looked up again; only today is');
});

test('boxes: plain values, a dash when there is nothing, and no best signal on a handful of results', () => {
  const t = (hits, misses) => ({ hits, misses }), week = { all: t(41, 29), over70: t(29, 7), under70: t(12, 22), alt: t(14, 11), regular: t(10, 15), signals: { Queen: t(14, 11), King: t(2, 0) }, pendingToday: 15 };
  const box = (html, id) => html.split(`data-week="${id}"`)[1].split('</div>')[0].replace(/<[^>]+>/g, '|');
  const html = renderWeekBoxes(week);
  for (const gone of ['over70', 'under70', 'total', 'lines']) assert.doesNotMatch(html, new RegExp(`data-week="${gone}"`));
  assert.match(box(html, 'best'), /Queen Alt(?! Lines).*56%/, 'two lucky King results do not win'); assert.match(box(html, 'pending'), /15/);
  assert.equal(renderWeekBoxes(null).split('<b>—').length - 1, 4); assert.doesNotMatch(renderWeekBoxes(null), /NaN|undefined/);
  assert.equal(renderPropScorecardHtml({}).split('data-week=').length - 1, 4);
});

test('the all-time card has a box for King and Queen plus best signal and pending and drops the 27+ minutes footnote', () => {
  const t = (hits, misses) => ({ hits, misses });
  const week = { all: t(41, 29), over70: t(29, 7), under70: t(12, 22), alt: t(14, 11), regular: t(10, 15), signals: { Queen: t(14, 11) }, pendingToday: 15, leftOut: t(14, 21) };
  const html = renderWeekBoxes(week);
  assert.equal(html.split('data-week=').length - 1, 4);
  for (const label of ['Best signal', 'Pending today']) assert.match(html, new RegExp(label));
  assert.match(html, /56%/); assert.match(html, /15/); assert.doesNotMatch(html, /Score 70|Score under|Hits and misses|Alt line vs/);
  assert.doesNotMatch(html, /Players averaging 27\+ minutes only/);
  assert.doesNotMatch(html, /earlier results/);
  assert.doesNotMatch(html, /taken out after the games/);
  assert.doesNotMatch(html, /cks-week-note/);
  const css = readFileSync(new URL('../site/court-kings/scorecard-stamps.css', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.cks-week-note/);
});

test('My Progress is hidden on Top Prop Results only', () => {
  const css = readFileSync(new URL('../site/court-kings/scorecard-stamps.css', import.meta.url), 'utf8');
  assert.match(css, /html\[data-ck-results\] \[data-testid="ck-compact-progress"\] \{ display: none !important; \}/);
  assert.match(readFileSync(new URL('../site/gemini/header-mode.js', import.meta.url), 'utf8'), /toggleAttribute\("data-ck-results", Boolean\(document\.querySelector\("\.cks-neon-scorecard"\)\)\)/);
  assert.match(readFileSync(new URL('../site/court-kings/scorecard.js', import.meta.url), 'utf8'), /class="cks-scorecard cks-neon-scorecard" data-testid="prop-scorecard-page"/);
});

test('all time: every slate since the fresh start counts, however old, and King Signal is the first box', async () => {
  const w = await getWeekResults({ kv, fetchImpl, nowMs: nowMs + 60 * 86400000 });
  assert.equal(w.from, '2026-12-26'); assert.equal(w.all.hits, 2, 'two months later the first days are still counted');
  const html = renderWeekBoxes({ ...w, signals: { King: { hits: 1, misses: 3 }, Queen: { hits: 9, misses: 1 } } });
  assert.match(html, /ALL TIME RESULTS<small>Since 26 December 2026/);
  assert.deepEqual([...html.matchAll(/data-week="signal-(\w+)"/g)].map(m => m[1]), ['king', 'queen']);
  assert.ok(html.indexOf('signal-king') < html.indexOf('data-week="best"')); assert.match(html, /Court-Kingz Props<\/span><b>25%<\/b><small>1 hit · 3 misses/, 'the glow never changes the number');
});

test('the original Top Prop Results masthead comes first, directly above the member totals', () => {
  const html = renderPropScorecardHtml();
  const logo = html.indexOf('Top-Prop-Results-Masthead.webp');
  assert.ok(logo > 0 && logo < html.indexOf('data-testid="ck-week-results"'));
  assert.equal(html.match(/Top-Prop-Results-Masthead.webp/g).length, 1);
  assert.doesNotMatch(renderPropScorecardHtml({ scorecardData: {guest: true} }), /ck-week-results/);
});

test('upcoming tips keep only King points and Queen alternates without changing older snapshots', async () => {
 const {syncPregameScorecardToKv}=await import('../site/court-kings/scorecard-server.mjs');
 const tipISO='2026-12-27T22:00:00Z';
 const rows=[e(10,'King',80,{tipISO}),e(11,'Queen',80,{tipISO,...queen(10)}),
 e(12,'Generic',80,{tipISO,signals:[]}),e(13,'Earlier',80,{tipISO:'2026-12-27T18:00:00Z',signals:[]})];
 const key='court-kings/scorecard/v1/2026-12-27';
 const store=new Map([[key,{slateDate:'2026-12-27',entries:rows}]]);
 await syncPregameScorecardToKv({kv:store,nowMs,slate:{props:[{tipISO,side:'under'}]}});
 assert.deepEqual(store.get(key).entries.map(r=>r.player).sort(),['Earlier','King','Queen']);
});
