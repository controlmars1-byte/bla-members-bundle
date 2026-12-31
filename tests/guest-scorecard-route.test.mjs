// The guest scorecard, through the real server: what guests can read, what they can never cause, and a cold restart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createCourtKingsSlateService, extractSitePropCandidates, MIXED_PROVENANCE } from '../site/court-kings/pipeline.mjs';
import { freezePregameQualifyingProps } from '../site/court-kings/top-group.mjs';
import { guestSettledScorecard } from '../site/court-kings/guest-settled-view.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DATE = '2026-12-25', PARTIAL = '2026-12-26', OLD = '2026-12-24';
const entry = (id, player, over = {}) => ({ publicSettledEligible: true, snapshotKey: 'k' + id, player, playerKey: player.toLowerCase(), espnPlayerId: String(id), espnGameId: '401000001', gameKey: 'DEN-LAL', game: 'DEN @ LAL',
  tipISO: `${DATE}T20:00:00Z`, market: 'pts', marketLabel: 'Points', side: 'over', line: 15, originalScore: 70, signals: ['King'], signalsEvaluated: true, ...over });
const doc = (slateDate, entries) => ({ slateDate, signalsEvaluated: true, entries, missingSnapshotGames: [] });
const privateRow = entry(13, 'Private Card', { publicSettledEligible: false });
const { publicSettledEligible: _drop, ...unmarked } = entry(14, 'Unknown History');
const seedKv = {
  'court-kings/scorecard/v1/index': { dates: [DATE, PARTIAL], archived: [OLD] },
  ['court-kings/scorecard/v1/' + DATE]: doc(DATE, [entry(11, 'Hit Man'), entry(12, 'Miss Man'), privateRow, unmarked]),
  ['court-kings/scorecard/v1/' + PARTIAL]: doc(PARTIAL, [entry(11, 'Hit Man', { gameKey: 'BOS-MIA', game: 'BOS @ MIA', espnGameId: '401000002' })]),
  ['court-kings/scorecard/v1/' + OLD]: doc(OLD, [unmarked]),
};
// Stands in for every outside website: one finished 46-point game on DATE, nothing anywhere else. Every call is logged.
const fakeFeed = log => `
import { appendFileSync } from 'node:fs';
const athletes = [['11','Hit Man','20'],['12','Miss Man','9'],['13','Private Card','30'],['14','Unknown History','30']]
  .map(([id,displayName,pts]) => ({ athlete:{id,displayName}, didNotPlay:false, stats:['30',pts] }));
const sides = (a,h) => [{homeAway:'away',team:{abbreviation:'DEN'},score:a},{homeAway:'home',team:{abbreviation:'LAL'},score:h}];
const status = { type:{ completed:true, state:'post', name:'STATUS_FINAL' } };
globalThis.fetch = async input => {
  const url = String(input?.url || input); appendFileSync(${JSON.stringify(log)}, url + '\\n');
  if (process.env.FEED_DOWN) throw new Error('offline');
  if (/scoreboard\\?dates=20261225/.test(url)) return Response.json({ events:[{ id:'401000001', date:'2026-12-25T20:00:00Z', status, competitions:[{ status, competitors:sides('85','131') }] }] });
  if (/summary\\?event=401000001/.test(url)) return Response.json({ header:{ id:'401000001', competitions:[{ id:'401000001', status, competitors:sides('85','131') }] }, boxscore:{ players:[{ statistics:[{ keys:['minutes','points'], athletes }] }] } });
  return Response.json({}, { status: 404 });
};`;

function harness(t) {
  const dir = mkdtempSync(join(tmpdir(), 'ck-guest-route-')), log = join(dir, 'calls.log'), preload = join(dir, 'feed.mjs'), saved = join(dir, 'bla-members-kv.json');
  writeFileSync(log, ''); writeFileSync(preload, fakeFeed(log));
  const secret = randomBytes(36).toString('base64url');
  let child; t.after(() => child?.kill('SIGKILL'));
  const stop = async () => { const gone = once(child, 'exit'); child.kill('SIGTERM'); await gone; };
  const start = async (extra = {}) => {
    const probe = createServer(); await new Promise(r => probe.listen(0, r)); const port = probe.address().port; await new Promise(r => probe.close(r));
    const origin = `http://localhost:${port}`; let out = '';
    child = spawn(process.execPath, ['--import', pathToFileURL(preload).href, 'server.mjs'], { cwd: ROOT, env: { PATH: process.env.PATH, HOME: process.env.HOME, NODE_ENV: 'test', BLA_DATA_DIR: dir, PORT: String(port), SITE_ORIGIN: origin,
      SESSION_SECRET: secret, WHOP_TEST_PAID_EMAILS: '*@example.com', BLA_LADDER_NO_TIMER: '1', BLA_NBA_SCOREBOARD_URL: 'http://127.0.0.1:9/none.json',
      DATA_SEED: gzipSync(Buffer.from(JSON.stringify({ career: { startDate: '2026-12-01', startBankroll: 100, bets: [] }, kv: seedKv }))).toString('base64'), ...extra } });
    child.stdout.on('data', d => out += d); child.stderr.on('data', d => out += d);
    for (let i = 0; i < 300 && !out.includes('members server up'); i++) await new Promise(r => setTimeout(r, 50));
    assert.match(out, /members server up/);
    return origin;
  };
  const kv = () => existsSync(saved) ? JSON.parse(readFileSync(saved, 'utf8')).kv : {};
  return { start, stop, kv, raw: () => existsSync(saved) ? readFileSync(saved, 'utf8') : '', calls: () => readFileSync(log, 'utf8').split('\n').filter(Boolean) };
}
const PUBLIC_KEY = 'court-kings/public-settled-v1:';
const settle = ms => new Promise(r => setTimeout(r, ms));

test('guest scorecard: settled public hits and misses only, no writes or lookups by guests, and it survives a cold restart', { timeout: 90000 }, async t => {
  const h = harness(t);
  let origin = await h.start();
  const version = async () => (await fetch(origin + '/api/court-kings/scorecard?date=' + DATE)).headers.get('x-ck-pregame-policy');
  assert.equal(await version(), 'v2');
  const card = async (date, cookie) => (await fetch(`${origin}/api/court-kings/scorecard?date=${date}`, cookie ? { headers: { cookie } } : {})).json();
  await settle(400);

  // Before any member has loaded the page, a guest gets an honest empty answer and causes nothing at all.
  const callsBefore = h.calls().length, savedBefore = h.raw();
  const empty = await card(DATE);
  assert.deepEqual([empty.guest, empty.allResults, empty.summary.hitRatePct], [true, [], null]);
  for (const path of ['bot-hub', 'ladder/official', 'public/leaderboards', 'public/challenge']) assert.equal((await fetch(`${origin}/api/${path}`)).status, 200, path);
  for(const route of ['forum','forum/thread?id=synthetic','live-chat','public/follow-card','props/picks','tiffany-ai/alerts']){
    const response=await fetch(origin+'/api/'+route,{redirect:'manual'});assert.ok([401,403].includes(response.status),'/api/'+route+' status '+response.status);
  }
  const response=await fetch(origin+'/api/court-kings/slate?forceRefresh=true');
  assert.equal(response.status,200);const slate=await response.json();
  assert.equal(slate.public,true);assert.equal(slate.counts.coinEligibleProps,0);
  assert.doesNotMatch(JSON.stringify(slate.props),/AI Watching|Tiffany/i);
  // Unmounted legacy Netlify path must fail closed, not redirect to a 200 HTML shell.
  for(const prefix of ['/.netlify/functions/api/','/.netlify%2ffunctions/api/'])for(const route of ['forum','live-chat','court-kings/slate?forceRefresh=true','tiffany-ai/alerts']){
    const denied=await fetch(origin+prefix+route,{redirect:'manual'});assert.equal(denied.status,404,prefix+route);
    assert.match(denied.headers.get('cache-control')||'',/no-store/);assert.deepEqual(await denied.json(),{error:'not_found'});
  }
  for(const p of ['/ladder-official.mjs','/ladder-auto-settle.mjs'])assert.equal((await fetch(origin+p)).status,404,p);
  for(const p of ['/challenge-center','/leaderboard','/challenge-center.html','/leaderboard.html']){const page=await fetch(origin+p);assert.equal(page.status,200);assert.match(page.headers.get('x-robots-tag')||'',/noindex/);}

  await settle(500);
  assert.equal(h.calls().length, callsBefore, 'a guest read never contacts a provider');
  assert.equal(h.raw(), savedBefore, 'a guest read never writes');

  const made = await fetch(origin + '/api/auth/signup', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'member@example.com', displayName: 'Member', password: 'correct-horse' }) });
  assert.equal(made.status, 201);
  const cookie = made.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const member = await card(DATE, cookie);
  assert.equal(member.guest, undefined);
  assert.deepEqual(member.allResults.map(r => [r.player, r.grade]).sort(), [['Hit Man', 'hit'], ['Miss Man', 'miss'], ['Private Card', 'hit'], ['Unknown History', 'hit']], 'members keep every result');
  assert.equal(member.summary.hits, 3);
  assert.equal((await card(PARTIAL, cookie)).summary.pending, 1);
  await settle(700);
  assert.equal(h.kv()[PUBLIC_KEY + DATE]?.schema,3,'official complete slate saves trusted guest-safe copy');
  assert.equal(h.kv()[PUBLIC_KEY + PARTIAL], undefined, 'an unfinished day is never saved');

  const check = guest => {
    assert.deepEqual(guest.allResults.map(r => [r.player, r.grade, r.finalStat]).sort(), [['Hit Man', 'hit', 20], ['Miss Man', 'miss', 9]]);
    assert.deepEqual([guest.summary.hits, guest.summary.misses, guest.summary.pending, guest.summary.hitRatePct], [1, 1, 0, 50]);
    assert.deepEqual(Object.keys(guest.signalsBreakdown).sort(), ['King', 'Queen']);
    assert.equal(guest.signalsBreakdown.King.allResults.length, 2);
    assert.equal(guest.allResults[0].verifiedScore.finalMargin, 46, 'blowout is context');
    assert.doesNotMatch(JSON.stringify(guest), /Private Card|Unknown History|publicSettledEligible|bookmaker|frozenAt/);
  };
  check(await card(DATE));
  check(await card(PARTIAL)); // direct current-date request still shows newest fully complete prior slate
  check(await card(OLD)); // direct old date input cannot select arbitrary history
  assert.deepEqual((await card(DATE, cookie)).allResults, member.allResults, 'the member answer did not move');

  // Cold restart with every outside site down: the saved copy still serves, still without a write or a lookup.
  await h.stop(); origin = await h.start({ FEED_DOWN: '1', CK_KP_FOLLOWUP_VERSION: 'v1' }); await settle(400);
  assert.equal(await version(), 'v1');
  const coldCalls = h.calls().length, coldSaved = h.raw();
  check(await card(DATE));
  await settle(500);
  assert.equal(h.calls().length, coldCalls); assert.equal(h.raw(), coldSaved);
});

test('member actions stay closed to guests', { timeout: 60000 }, async t => {
  const h = harness(t), origin = await h.start();
  for (const path of ['picks', 'rocket', 'settings', 'notifications', 'watchlist', 'blt', 'me', 'tiffany-ai/alerts', 'bot/alerts', 'court-kings/week-results', 'public/follow-card?id=tiffany_ai', 'ladder/personal?mode=member-game']) assert.equal((await fetch(`${origin}/api/${path}`)).status, 401, path);
  for (const [path, method] of [['ladder/follow', 'POST'], ['ladder/personal', 'POST'], ['court-kings/list', 'POST'], ['court-kings/slate', 'POST'], ['court-kings/scorecard', 'POST'], ['settings', 'PUT'], ['prefs', 'PUT']]) {
    const r = await fetch(`${origin}/api/${path}`, { method, headers: { origin, 'content-type': 'application/json' }, body: '{}' });
    assert.equal(r.status, 401, `${method} ${path}`);
  }
});

test('where a prop came from is recorded before tip-off, and anything private or blended stays private', async () => {
  const nowMs = Date.parse('2026-12-27T00:00:00Z'), tipISO = '2026-12-27T03:00:00Z';
  const card = { player: 'Public Man', team: 'DEN', game: 'DEN@LAL', tipAEDT: tipISO, market: 'Points', side: 'over', line: 15.5, odds: 1.9 };
  const props = (researchDoc, testerCards = []) => extractSitePropCandidates({ researchDoc, testerCards, nowMs });
  const [clean] = props({ props: [card] }), [blended] = props({ props: [card] }, [card]), [watched] = props({ props: [card], alerts: [card] });
  assert.deepEqual([clean, blended, watched].map(p => [p.source, p[MIXED_PROVENANCE] === true]), [["Today's Props", false], ["Today's Props", true], ["Today's Props", true]]);
  assert.doesNotMatch(JSON.stringify(blended), /mixed/i, 'the marker never reaches a response');
  // The marker must survive the real slate builder, not only the first merge.
  const svc = createCourtKingsSlateService({ getBdlKey: () => '', fetchImpl: async () => { throw new Error('offline'); }, now: () => new Date(nowMs) });
  const kv = { get: async k => k === 'research/latest' ? { props: [card] } : null, set: async () => {} };
  for (const [testerCards, mixed] of [[[], false], [[card], true]]) assert.equal((await svc.buildSlate({ kv, testerCards })).props.find(p => p.player === 'Public Man')[MIXED_PROVENANCE] === true, mixed);

  const row = { ...clean, id: 'p1', gameKey: 'DEN-LAL', dvpRank: 30, rankDelta: 5, score: 90, verifiedPosition: 'PG', paceL10: { team: 104, opp: 104 },
    zones: Object.fromEntries(['rim', 'paint', 'mid', 'corner3', 'atb3'].map(z => [z, { fga: 20, fgm: 10, oppFgPct: 50, oppRank: 30 }])),
    dvpVerified: { opp: 'LAL', position: 'PG', market: 'pts', season: '2026-27', oppGames: 30, teamsRanked: 30, unscaledRank: 30, scaled: false },
    logs: Array.from({ length: 10 }, (_, i) => ({ date: `2026-12-${10 + i}`, stat: 25, minutes: 34 })) };
  const freeze = (over, existingStore = null, at = nowMs) => freezePregameQualifyingProps({ existingStore, slate: { props: [{ ...row, ...over }] }, nowMs: at }).entries;
  const eligible = over => { const [e] = freeze(over); assert.ok(e, 'the fixture qualifies'); return e.publicSettledEligible; };
  assert.equal(eligible({}), true);
  assert.equal(eligible({ source: 'DraftKings Live Slate' }), true);
  for (const source of ['AI Watching', 'AI Watching Card', 'Tiffany_AI Board', 'Court Kingz Research', undefined]) assert.equal(eligible({ source }), false, String(source));
  assert.equal(eligible({ [MIXED_PROVENANCE]: true }), false);
  assert.equal(eligible({ queenAltLine: { line: 10.5, source: 'BALLDONTLIE' } }), true);
  assert.equal(eligible({ queenAltLine: { line: 10.5, source: 'AI Watching Card' } }), false);
  const once = { entries: freeze({ source: 'AI Watching Card' }) };
  assert.equal(freeze({}, once)[0].publicSettledEligible, false, 'a prop first seen privately stays private');
  const { publicSettledEligible: _, ...old } = once.entries[0];
  assert.equal(freeze({}, { entries: [old] }, Date.parse(tipISO) + 1)[0].publicSettledEligible, undefined, 'nothing is marked after tip-off');
});

test('a grade that its own final stat contradicts is not published', () => {
  const r = { publicSettledEligible: true, player: 'A', side: 'over', line: 10.5 };
  const out = guestSettledScorecard({ allResults: [{ ...r, grade: 'hit', finalStat: 9 }, { ...r, grade: 'miss', finalStat: 12 }, { ...r, grade: 'hit', finalStat: null }, { ...r, grade: 'hit', finalStat: 11 }] });
  assert.deepEqual(out.allResults.map(x => x.finalStat), [11]);
});

test('guest scorecard CORS is limited to the public GET for Playbook Today origins', { timeout: 60000 }, async t => {
  const h = harness(t), origin = await h.start();
  const allowed = ['https://playbook-today.webflow.io', 'https://playbooktoday.app', 'https://www.playbooktoday.app'];
  const noCors = (res, label) => {
    assert.equal(res.headers.get('access-control-allow-origin'), null, label);
    assert.equal(res.headers.get('access-control-allow-credentials'), null, label);
  };
  for (const site of allowed) {
    const res = await fetch(origin + '/api/court-kings/scorecard', { headers: { origin: site } });
    assert.equal(res.status, 200, site);
    const body = await res.json();
    assert.equal(body.guest, true, site);
    assert.doesNotMatch(JSON.stringify(body), /Private Card|Unknown History|publicSettledEligible/);
    assert.equal(res.headers.get('access-control-allow-origin'), site);
    assert.equal(res.headers.get('access-control-allow-credentials'), null, site);
    assert.match(res.headers.get('vary') || '', /(?:^|,\s*)Origin(?:,|$)/i);
    const pre = await fetch(origin + '/api/court-kings/scorecard', { method: 'OPTIONS', headers: { origin: site, 'access-control-request-method': 'GET' } });
    assert.equal(pre.status, 204, 'OPTIONS ' + site);
    assert.equal(pre.headers.get('access-control-allow-origin'), site);
    assert.equal(pre.headers.get('access-control-allow-credentials'), null, 'OPTIONS ' + site);
    assert.match(pre.headers.get('access-control-allow-methods') || '', /GET/);
    assert.match(pre.headers.get('vary') || '', /(?:^|,\s*)Origin(?:,|$)/i);
  }
  const denied = await fetch(origin + '/api/court-kings/scorecard', { headers: { origin: 'https://evil.example' } });
  assert.equal(denied.status, 200);
  assert.equal((await denied.json()).guest, true);
  noCors(denied, 'disallowed guest GET');
  const deniedPre = await fetch(origin + '/api/court-kings/scorecard', { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' } });
  noCors(deniedPre, 'disallowed OPTIONS');
  for (const path of ['/api/me', '/api/picks']) {
    noCors(await fetch(origin + path, { headers: { origin: allowed[0] } }), path);
    noCors(await fetch(origin + path, { method: 'OPTIONS', headers: { origin: allowed[0], 'access-control-request-method': 'GET' } }), 'OPTIONS ' + path);
  }
  const made = await fetch(origin + '/api/auth/signup', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: 'member@example.com', displayName: 'Member', password: 'correct-horse' }) });
  assert.equal(made.status, 201);
  const cookie = made.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  const member = await fetch(origin + '/api/court-kings/scorecard', { headers: { origin: allowed[0], cookie } });
  assert.equal(member.status, 200);
  assert.equal((await member.json()).guest, undefined);
  noCors(member, 'member scorecard GET');
});

