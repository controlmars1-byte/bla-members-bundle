// An open page looks at its data again several times a minute (owner, 29 Dec 2026: "make the website load faster").
// What must hold: nothing is loaded or drawn again as long as nothing has changed, and a change still shows at once.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import http from 'node:http';
import { dirname, join, posix } from 'node:path';
import test from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import vm from 'node:vm';
import { alike, readList } from '../site/court-kings/fresh-list.mjs';
import { createLists, hasList, listText, namedList, onlyNewTime, SHOWN_PLAIN } from '../site/site-speed.mjs';
import { standardSlate, standardSlateInParts } from '../weekly-access.mjs';
import { evaluatePreTipSignalSets } from '../king-signal.mjs';
import { queenLeaders } from '../site/court-kings/queen-signal.mjs';
import { createLolnbaRoute } from '../lolnba-route.mjs';
import { createRace, COUNTDOWN_MS } from '../lolnba-race.mjs';
import { site } from './helpers-lolnba-site.mjs';

const SITE = new URL('../site', import.meta.url).pathname, { chromium } = await import('playwright').catch(() => ({}));
const hours = (n) => new Date(Date.now() + n * 3600_000).toISOString();
const card = (player, line, tipISO) => ({ id: `${player}|pts|${line}`, player, playerKey: player.toLowerCase(), team: 'CHI', opp: 'ATL', market: 'pts', marketLabel: 'Points', side: 'over', line, decimalOdds: 1.9, bookmaker: 'Example', gameKey: 'ATL-CHI', game: 'ATL @ CHI', tipISO, l5: 80, l10: 80, avgL10: line + 3, last10: Array(10).fill(line + 3) });
const listOf = (props, more = {}) => ({ generatedAt: new Date().toISOString(), fetchedAt: hours(-1), autoRefreshMinutes: 15, liveSource: 'test', games: [{ gameKey: 'ATL-CHI', away: 'ATL', home: 'CHI', label: 'ATL @ CHI', tipISO: props[0]?.tipISO, state: 'pre', propCount: props.length }], props, rosterPositions: {}, espnPlayerIds: {}, counts: { totalProps: props.length }, ...more });

test('a list is named after what is in it, not after when it was made', () => {
  const props = [card('One', 20.5, hours(3))], name = (more, p = props) => namedList(listOf(p, more)).name;
  assert.match(name(), /^W\/"list-[0-9a-f]{16}"$/); assert.equal(name(), name({ generatedAt: 'later', fetchedAt: 'later' }));
  assert.notEqual(name(), name({}, [{ ...props[0], decimalOdds: 1.95 }]), 'a new price'); assert.notEqual(name(), name({ stale: true })); assert.notEqual(name(), name({ premiumSignals: false }), 'another kind of member');
  const kings = (ids, until) => namedList(listOf(props, { kingProps: { ids, until } }));
  assert.equal(kings(['a'], 1).name, kings(['a'], 2).name); assert.notEqual(kings(['a'], 1).name, kings(['b'], 1).name); assert.notEqual(kings([], 1).name, name()); assert.equal(kings(['a'], 2).until, 2); assert.equal(namedList(listOf(props)).until, 0);
  assert.equal(JSON.parse(kings(['a'], 5).bytes).kingProps.until, 5, 'the whole list still says it itself'); assert.equal(namedList(null).bytes.toString(), 'null');
  assert.ok(hasList('W/"a"', '"a"')); assert.ok(hasList('"x", W/"a"', 'W/"a"')); assert.ok(!hasList(null, 'W/"a"')); assert.ok(!hasList('"b"', 'W/"a"'));
});

test('one list for everybody: made again on news or after a while, and never in anybody\'s way', async () => {
  let at = 1e6, made = 0, packs = 0, gates = [], fail = false, content = 'a'; const waits = [], lists = createLists({ keep: { public: 300 }, usual: 60, late: 100, now: () => at, wait: () => new Promise((go) => waits.push(go)), pack: async (bytes) => { packs++; return Buffer.concat([Buffer.from('br'), bytes]); } });
  const build = async () => { made++; if (gates.length) await gates.shift(); if (fail) throw Error('no answer'); return { generatedAt: String(made), fetchedAt: 'x', content }; }, get = (kind = 'public', how = build) => lists.get(kind, how), turn = () => wait(5);
  const [one, also] = await Promise.all([get(), get()]); assert.equal(one, also); assert.equal(made, 1, 'two at once: made once'); at += 299; assert.equal(await get(), one); assert.equal(made, 1);
  at += 1; assert.equal(await get(), one, 'the list it has goes out at once'); assert.equal(made, 1); assert.equal(await get(), one); waits.shift()(); await turn(); assert.equal(waits.length, 0); assert.equal(made, 2); assert.equal(await get(), one, 'still the same list, so what was squeezed before goes out again'); assert.equal(packs, 1);
  content = 'b'; lists.changed(); const two = await get(); assert.notEqual(two.name, one.name); assert.equal(made, 3, 'news: nobody gets the old list any more'); assert.equal((await two.br).toString().slice(0, 2), 'br');
  at += 400; content = 'c'; assert.notEqual(await get(), two, 'too old to go out'); assert.equal(made, 4);
  let open; gates = [new Promise((go) => { open = go; })]; lists.changed(); const slow = get(); await turn(); lists.changed(); open(); await slow; const n = made; await get(); waits.shift()?.(); await turn(); assert.equal(made, n + 1, 'news came while it was made: made again at the next chance');
  lists.changed(); fail = true; await assert.rejects(get()); fail = false; assert.ok((await get()).name); const other = await get('member'); assert.notEqual(other, await get()); at += 60; const before = made; await get('member'); assert.equal(waits.length, 1, 'a list that depends on the time is looked at every minute'); waits.shift()(); await turn(); assert.equal(made, before + 1); await get(); assert.equal(made, before + 1, 'the other kind is left alone');
  lists.changed(); let good = false; const poor = async (again) => { if (!good) again(); return build(); }; await get('public', poor); at += 60; let count = made; await get('public', poor); waits.shift()(); await turn(); assert.equal(made, count + 1, 'a poor list is looked at again soon'); good = true; at += 60; await get('public', poor); waits.shift()(); await turn(); count = made; at += 299; await get('public', poor); assert.equal(waits.length, 0); assert.equal(made, count, 'a good one is kept');
  let until = 100; const kings = () => get('kings', async () => ({ generatedAt: 'x', content: 'k', kingProps: { ids: ['a'], until: until++ } })), first = await kings(); at += 60; await kings(); waits.shift()(); await turn(); const next = await kings(); assert.equal(next.name, first.name); assert.equal(next.until, 101); assert.notEqual(next, first, 'King Props carry their own end, so the newest list goes out');
});

test('everything the list is made from counts as news for it', () => {
  const server = readFileSync(join(SITE, '../server.mjs'), 'utf8'), keys = new RegExp(/if \(\/(\S+?)\/\.test\(k\)\) lists\.changed\(\);/.exec(server)[1]);
  for (const key of ['research/latest', 'research/card-batches/v1', 'research/card-edits/v1', 'blt/markets', 'court-kings/nba-traditional/v3/2026-27']) assert.match(key, keys); for (const key of ['court-kings/scorecard/v1/2026-12-30', 'court-kings/list:x', 'blt/account/x', 'ladder/follow/x']) assert.doesNotMatch(key, keys, 'this comes out of the list or has nothing to do with it');
  assert.match(server, /onAltLinesUpdated: \(\) => \{\s*lists\.changed\(\);\s*try \{ ckBumpLive\("props"\)/); assert.match(server, /getExternalSlate\(Date\.now\(\), true\)\)\s*\.then\(\(\) => \{ lists\.changed\(\); ckBumpLive\("props"\)/, 'new prices: first the old list goes, then the pages hear of it'); assert.match(server, /lastKingSignature = signature;\s*lists\.changed\("member"\);\s*ckBumpLive\("props"\)/);
});

test('a list made in parts is the very same list, and everybody else gets a turn in between', async () => {
  const props = Array.from({ length: 1001 }, (_, i) => ({ ...card('P' + i, i % 40 + .5, hours(3)), side: i % 2 ? 'over' : 'under', signals: ['King', 'Queen', 'Block'], altLines: [i], queenAltLine: { line: 1 }, isAltLine: i % 90 === 0, note: i % 5 ? undefined : null })), ids = props.filter((_, i) => i % 7 === 0).map((r) => r.id); let turns = 0; const pause = async () => { turns++; };
  for (const list of [listOf(props, { kingProps: { ids: ['a'], until: 5 }, premiumSignals: true }), listOf(props.slice(0, 200)), listOf([]), { stale: true }]) { const at = JSON.stringify(list); assert.equal(JSON.stringify(await standardSlateInParts(list, ids, pause)), JSON.stringify(standardSlate(list, ids))); assert.equal(await listText(list, pause), at); assert.equal(JSON.stringify(list), at, 'nothing in it was touched'); assert.equal(namedList(list, await listText(list, pause)).name, namedList(list).name); }
  assert.equal(turns, 6 + 6 + 6 + 1, 'the longest list: six parts to clean, six to write down (twice here)');
});

test('the next tip-off is looked up once for all members, and again when it has passed', async () => {
  const code = /let ckNextTip = null;\nasync function ckNextSlateTip[\s\S]*?\n}\n/.exec(readFileSync(join(SITE, '../server.mjs'), 'utf8'))[0]; let looks = 0, tip = '2026-12-30T00:00:00.000Z'; const world = { process: { env: {} }, Date, Math, Number, Infinity, ckFindNextTip: async () => { looks++; await wait(1); return { tipUTC: tip, n: looks }; } }; vm.runInNewContext(code + ';this.next = ckNextSlateTip;', world);
  const base = Date.parse('2026-12-29T23:00:00Z'), next = (after) => world.next({}, new Date(base + after * 1000)), all = await Promise.all(Array.from({ length: 15 }, () => next(0))); assert.equal(looks, 1); assert.ok(all.every((one) => one.n === 1)); await next(49); assert.equal(looks, 1); await next(51); assert.equal(looks, 2);
  await next(3590); tip = '2026-12-30T00:30:00.000Z'; await next(3601); assert.equal(looks, 4, 'that game has started: look for the one after it'); tip = null; await next(4000); await next(4005); assert.equal(looks, 5); await next(4011); assert.equal(looks, 6, 'nothing found is not kept for long'); world.process.env.NODE_ENV = 'test'; await next(4011); assert.equal(looks, 7);
});

test('signals for the very same rows, averages and time are worked out once, and never kept for others', () => {
  const players = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, name: 'P' + i, GP: 30, MIN: 900, PTS: 900 - i, REB: 300 - i, STL: 60 - i % 9, BLK: 40 - i % 7, AST: 200 - i, FG3M: 90 - i })), statsData = { status: 'fresh', players }, slate = listOf([card('One', 20.5, hours(3)), card('Two', 11.5, hours(5))]), nowMs = Date.now(), look = (more = {}) => evaluatePreTipSignalSets({ slate, statsData, nowMs, ...more });
  const first = look(); assert.equal(first.evaluated, true); assert.equal(look(), first); assert.equal(look({ slate: { ...slate, kingProps: { ids: [], until: 1 } }, nowMs: new Date(nowMs) }), first, 'the same rows in another wrapping'); for (const other of [{ nowMs: nowMs + 1 }, { statsData: { ...statsData } }, { slate: { ...slate, props: [...slate.props] } }, { slate: { ...slate, stale: true } }, { includePace: false }]) assert.notEqual(look(other), first);
  assert.equal(look({ slate: null }).idsBySignal.get('King').size, 0); const leaders = queenLeaders(statsData); assert.equal(queenLeaders({ ...statsData }), leaders); assert.deepEqual(queenLeaders({ status: 'fresh', players: [...players] }), leaders); assert.equal(queenLeaders({ status: 'stale', players }).size, 0);
});

test('a save with nothing new in it but the time is no news', () => {
  const doc = { slateDate: '2026-12-30', updatedAt: 'a', entries: [{ id: 1 }] }; assert.ok(onlyNewTime(doc, { ...doc, updatedAt: 'b' })); assert.ok(!onlyNewTime(doc, { ...doc, updatedAt: 'b', entries: [] })); assert.ok(!onlyNewTime(null, doc)); assert.ok(!onlyNewTime({ entries: [] }, { entries: [] }), 'only for things that carry the time they were saved');
});

test('the race clock rests while nobody plays, and is there at once for a race', async (t) => {
  let looks = 0; const rest = { heat: null, id: null, resting: true, advance: () => { looks++; }, drain: () => [], leave() {}, clock: { forMember: () => ({ state: 'idle' }), onStart() {} }, view: () => ({}) }, httpd = http.createServer(); t.after(() => httpd.close());
  createLolnbaRoute({ origin: () => 'x', now: Date.now, race: rest, verifyMember: async () => null, identify: async () => ({}), load: () => null, save() {}, locked: (_, f) => f(), award: async () => {} }).install(httpd); httpd.listen(0, '127.0.0.1'); await wait(2300); assert.ok(looks >= 1 && looks <= 3, `${looks} looks in 2.3 s with nobody there`);
  rest.resting = false; await wait(1100); looks = 0; await wait(600); assert.ok(looks >= 15, `${looks} looks in 0.6 s when a race is coming up`); rest.resting = true; rest.heat = { racers: [], frame: () => ({}) }; looks = 0; await wait(600); assert.ok(looks >= 15, 'a race is on'); rest.heat = null; await wait(100); looks = 0; await wait(600); assert.ok(looks <= 1);
  let at = 1000; const race = createRace({ now: () => at }); assert.equal(race.resting, true); race.join('one', 'glow-cap'); assert.equal(race.resting, false, 'the countdown runs'); at += COUNTDOWN_MS; race.advance(at); assert.ok(race.heat); assert.equal(race.resting, false); race.leave('one'); race.advance(at += 20); race.advance(at += 20); assert.equal(race.heat, null); assert.equal(race.resting, true);
});

test('a page asks with the name of the list it shows, and keeps that list while it is still the one', async () => {
  const asked = [], first = listOf([card('One', 20.5, hours(3))], { kingProps: { ids: ['a'], until: 100 } }), answers = [];
  const get = async (url, options) => { asked.push(options.headers['If-None-Match']); assert.equal(url, '/api/court-kings/slate'); assert.equal(options.credentials, 'same-origin'); return answers.shift(); };
  const full = (body, etag, status = 200) => new Response(JSON.stringify(body), { status, headers: etag ? { etag } : {} });
  answers.push(full(first, 'W/"1"')); const one = await readList({ props: [] }, get); assert.deepEqual(one, first); assert.equal(asked.at(-1), undefined, 'an empty page asks for all of it');
  answers.push(new Response(null, { status: 304, headers: { 'x-ck-until': '900' } })); assert.equal(await readList(one, get), one); assert.equal(asked.at(-1), 'W/"1"'); assert.equal(one.kingProps.until, 900, 'King Props hold as long as the server just said');
  answers.push(new Response(null, { status: 304 })); assert.equal(await readList(one, get), one); assert.equal(one.kingProps.until, 900);
  answers.push(full({ error: 'busy' }, null, 503)); await assert.rejects(readList(one, get), (e) => e.status === 503 && e.message === 'busy');
  answers.push(full({ ...first, stale: true }, 'W/"2"')); const two = await readList(one, get); assert.notEqual(two, one); assert.equal(asked.at(-1), 'W/"1"');
  answers.push(full(first)); const three = await readList(two, get); assert.equal(asked.at(-1), 'W/"2"'); answers.push(full(first)); await readList(three, get); assert.equal(asked.at(-1), undefined, 'a list without a name is asked for in full');
  assert.ok(alike([{ a: 1 }], [{ a: 1 }])); assert.ok(!alike([{ a: 1 }], []));
});

test('the live server answers "still the same" in a few bytes', { timeout: 60000 }, async (t) => {
  for (const env of [{}, { CK_WEEKLY_DRAFT: '1' }]) {
    const s = await site(t, [], env), ask = (headers = {}) => fetch(s.origin + '/api/court-kings/slate', { headers });
    const whole = await ask(), name = whole.headers.get('etag'); assert.equal(whole.status, 200); assert.match(name, /^W\/"list-/); assert.equal(whole.headers.get('cache-control'), 'no-store'); assert.equal(whole.headers.get('x-ck-until'), null, 'a visitor hears nothing about King Props'); assert.ok(Array.isArray((await whole.json()).props));
    const same = await ask({ 'if-none-match': name }); assert.equal(same.status, 304); assert.equal((await same.arrayBuffer()).byteLength, 0); assert.equal(same.headers.get('etag'), name); assert.equal(same.headers.get('cache-control'), 'no-store');
    assert.equal((await ask({ 'if-none-match': 'W/"list-0000000000000000"' })).status, 200);
  }
});

test('news that comes in twos is one look, and a page script signs up once', async () => {
  const code = readFileSync(join(SITE, 'gemini/ck-live-refresh.js'), 'utf8'), heard = {}, on = () => {}; let looks = 0;
  class EventSource { addEventListener(type, fn) { heard[type] = fn; } close() {} }
  const document = { visibilityState: 'visible', readyState: 'complete', activeElement: null, addEventListener: on, querySelectorAll: () => [] }, window = { addEventListener: on, scrollX: 0, scrollY: 0, scrollTo: on };
  vm.runInNewContext(code, { window, document, location: { hash: '' }, history: {}, EventSource, setTimeout, clearTimeout, setInterval: () => 0, clearInterval: on, fetch: async () => ({ ok: true, status: 200, headers: { get: () => 'x' }, json: async () => ({ version: 1 }) }) });
  window.CKLiveRefresh.register(async () => { looks++; }); const news = (version) => heard.change({ data: JSON.stringify({ version, etag: 'x' }) });
  await wait(30); news(2); news(3); assert.equal(looks, 0); await wait(400); assert.equal(looks, 1); news(4); await wait(400); assert.equal(looks, 2);
  for (const file of ['bot', 'leaderboard', 'profile', 'profile-hub']) { const text = readFileSync(join(SITE, `gemini/${file}.js`), 'utf8'), from = text.lastIndexOf('let hooked = false'); assert.ok(from > 0, file);
    let signed = 0; const seen = {}, hook = text.slice(from, text.lastIndexOf('})();')); vm.runInNewContext(hook, { window: { CKLiveRefresh: { register: () => { signed++; } } }, document: { addEventListener: (type, fn) => { seen[type] = fn; } } }); seen.DOMContentLoaded(); assert.equal(signed, 1, file); }
});

test('a picture that a page and a stylesheet both show has one address', () => {
  const files = readdirSync(SITE, { recursive: true }).filter((f) => !/^(?:assets\/index-(?!e710ec1d32)|game\/|_fast\/)|node_modules/.test(f)), text = (f) => readFileSync(join(SITE, f), 'utf8');
  const styles = files.filter((f) => f.endsWith('.css') && !f.startsWith('assets/')).map((f) => [f, text(f)]), rest = files.filter((f) => /\.(?:html|m?js)$/.test(f)).map(text).map((body) => body.replace(/<style\b[^>]*>[\s\S]*?<\/style>/g, '')).join('\n');
  const both = new Set(['/art/graffiti/minutes-increasing.webp', '/art/graffiti/role-falling.webp']); assert.match(text('gemini/graffiti-art.js'), /for \(const name of \["role-falling", "minutes-increasing"\]\)[\s\S]{0,200}img\.src = `\/art\/graffiti\/\$\{name\}\.webp`/);
  for (const [file, body] of styles) for (const [, address] of body.matchAll(/url\(\s*["']?([^"')]+\.(?:webp|png|jpe?g|svg|gif))\s*["']?\)/g)) { const own = posix.resolve(posix.dirname('/' + file), address); if (existsSync(join(SITE, own)) && !own.startsWith('/art/sign-in/') && new RegExp('["\'`]' + own.replace(/[.\\]/g, '\\$&') + '["\'`]').test(rest)) both.add(own); }
  assert.deepEqual([...both].sort(), [...SHOWN_PLAIN].sort(), 'keep the list SHOWN_PLAIN in site-speed.mjs in step'); // the sign-in pages load their picture early, under the address the stylesheet has
});

test('an open Props page: unchanged data is not drawn again, a change is, and a card goes when its game starts', { skip: !chromium, timeout: 120000 }, async (t) => {
  const { origin } = await site(t, [], { CK_WEEKLY_DRAFT: '1', BLA_LADDER_NO_TIMER: '1' }), browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined }); t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); page.setDefaultTimeout(15000);
  const soon = hours(1), later = hours(5); let list = listOf([card('Example Early', 20.5, soon), card('Example Late', 11.5, later)]); const asked = [], sessions = [];
  await page.route('**/*', async (route) => { const req = route.request(), url = new URL(req.url()); if (url.origin !== origin) return route.abort(); if (url.pathname === '/api/session') sessions.push(url.search); if (url.pathname !== '/api/court-kings/slate') return route.continue();
    const { name, bytes } = namedList(list), have = hasList((await req.allHeaders())['if-none-match'], name); asked.push(have ? 'same' : 'whole'); return route.fulfill(have ? { status: 304, headers: { etag: name } } : { status: 200, contentType: 'application/json', headers: { etag: name }, body: bytes }); });
  await page.goto(origin + '/', { waitUntil: 'domcontentloaded' }); const names = () => page.evaluate(() => [...document.querySelectorAll('.cks-root article[data-id]')].map((c) => c.dataset.id));
  await page.locator('.cks-root article[data-id]').first().waitFor({ state: 'attached' }); assert.equal(asked[0], 'whole'); assert.equal((await names()).length, 2); assert.deepEqual(sessions.filter((s) => !s), [''], 'the session is asked for once, though many scripts want it');
  await page.waitForTimeout(1500); const look = async () => { const n = asked.length; await page.evaluate(() => window.CKLiveRefresh.refresh()); await page.waitForTimeout(600); return asked.slice(n); };
  await look(); await page.evaluate(() => { window.changed = 0; new MutationObserver((list) => { window.changed += list.filter((m) => !(m.attributeName === 'style' && m.target.matches('article[data-id]'))).length; }).observe(document.querySelector('.cks-root'), { childList: true, subtree: true, characterData: true, attributes: true }); window.unpacked = 0; const parse = Response.prototype.json; Response.prototype.json = function () { if (/slate/.test(this.url)) window.unpacked++; return parse.call(this); }; });
  for (let i = 0; i < 3; i++) assert.deepEqual(await look(), ['same']); assert.deepEqual(await page.evaluate(() => [window.changed, window.unpacked]), [0, 0], 'a card gets its measure once, in its style; apart from that nothing moves');
  list = { ...list, props: [list.props[0], { ...list.props[1], player: 'Example Newcomer', id: 'Example Newcomer|pts|11.5' }] }; assert.deepEqual(await look(), ['whole']); assert.ok((await names()).includes('Example Newcomer|pts|11.5'), 'a new list shows at once');
  await page.evaluate(() => { const real = Date.now.bind(Date), Old = Date, on = 2 * 3600_000; window.Date = class extends Old { constructor(...a) { a.length ? super(...a) : super(real() + on); } static now() { return real() + on; } }; }); assert.deepEqual(await look(), ['same']); assert.deepEqual(await names(), ['Example Newcomer|pts|11.5'], 'the first game has started');
});
