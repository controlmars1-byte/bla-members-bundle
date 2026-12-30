import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { TEAMS, assignStarter, catalogOf, nextAvatar, topListPlayers } from '../site/member-starter-dp.mjs';
const { chromium } = await import('playwright').catch(() => ({}));
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

// TEST DATA ONLY: made-up players and members.
const roster = Array.from({ length: 80 }, (_, i) => ({ espnPlayerId: String(1000 + i), name: `Player ${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(97 + Math.floor(i / 26))}`, team: TEAMS[i % 30] }));
const stats = roster.map((r, i) => ({ id: i + 1, name: r.name, team: r.team, GP: 10, MIN: 300, PTS: 1000 - i, REB: 10 + i, AST: 1, FG3M: 1, STL: 1, BLK: 1 }));
function store(profiles) {
  const db = new Map(Object.entries(profiles)), locks = new Map(); let writes = 0;
  return { db, get writes() { return writes; }, read: async id => structuredClone(db.get(id)), write: async (id, v) => { writes++; db.set(id, structuredClone(v)); },
    lock: fn => { const run = (locks.get('x') || Promise.resolve()).then(fn, fn); locks.set('x', run.catch(() => {})); return run; } };
}
const base = (s, id, over = {}) => ({ id, lock: s.lock, read: s.read, write: s.write, rows: async () => roster, hasPhoto: async () => true, random: n => Math.floor(Math.random() * n), ...over });

test('the pool is the top 50 of every prop category, each player once, by exact unique name', () => {
  const pool = topListPlayers(roster, stats);
  assert.equal(new Set(pool.map(p => p.espnPlayerId)).size, pool.length);
  assert.equal(pool.length, 80, 'scorers are ranks 1-50 and rebounders 31-80: joined without repeats');
  const only = topListPlayers(roster, stats.map(p => ({ ...p, REB: 1000 - p.id, AST: 1000 - p.id, FG3M: 1000 - p.id, STL: 1000 - p.id, BLK: 1000 - p.id })));
  assert.equal(only.length, 50, 'player 51 and below never appear');
  assert.equal(topListPlayers([...roster, { ...roster[0], espnPlayerId: '9' }], stats).some(p => p.name === roster[0].name), false, 'a shared name is left out');
  assert.deepEqual(topListPlayers(roster, undefined), []); assert.deepEqual(topListPlayers([], stats), []);
  assert.deepEqual(catalogOf([{ espnPlayerId: 'x1', name: 'Bad', team: 'LAL' }, { espnPlayerId: '5', name: 'Bad', team: 'ZZZ' }]), []);
});

test('FGM starter-only top 50 extends the existing deduped ten-category pool on a normal refresh', () => {
  const overlap = stats.map(p => ({ ...p, REB: 1000 - p.id, AST: 1000 - p.id, FG3M: 1000 - p.id, STL: 1000 - p.id, BLK: 1000 - p.id }));
  const fallback = topListPlayers(roster, overlap);
  assert.equal(fallback.length, 50, 'old cache still works');
  // FGM selects 31–80, so ten original categories and FGM together select 80 unique players.
  const refreshed = overlap.map(p => ({ ...p, FGM: 2000 + p.id }));
  const all = topListPlayers(roster, refreshed);
  assert.equal(all.length, 80); assert.equal(new Set(all.map(p => p.espnPlayerId)).size, 80);
  assert.deepEqual(topListPlayers(roster, overlap.map(p => ({ ...p, FGM: null }))), fallback);
  // 49 stronger FGM rows occupy places 1–49; from equal cutoff totals, official NBA ID 70 beats 71.
  const ties = overlap.map(p => ({ ...p, FGM: p.id <= 49 ? 2001 : p.id === 70 || p.id === 71 ? 2000 : null }));
  const tied = topListPlayers(roster, [...ties].reverse());
  assert.equal(tied.length, 51);
  assert.ok(tied.some(p => p.espnPlayerId === roster[69].espnPlayerId));
  assert.ok(!tied.some(p => p.espnPlayerId === roster[70].espnPlayerId));
  assert.deepEqual(topListPlayers(roster, overlap.map(p => ({ ...p, FGM: '100' }))), fallback, 'never rank string values');
});

test('one head per new member: same result for simultaneous sign-ups, reloads and restarts; nobody else is touched', async () => {
  const s = store({ a: { displayName: 'New', starterPending: true }, b: { displayName: 'Old', avatar: { kind: 'preset', id: 'flame' } }, c: { displayName: 'Older' } });
  const all = await Promise.all(Array.from({ length: 12 }, () => assignStarter(base(s, 'a'))));
  assert.equal(new Set(all.map(v => JSON.stringify(v))).size, 1); assert.equal(s.writes, 1);
  assert.equal(all[0].kind, 'player'); assert.deepEqual(s.db.get('a').avatar, all[0]);
  assert.deepEqual(await assignStarter(base(s, 'a', { random: () => 0 })), all[0], 'no re-roll');
  await assignStarter(base(s, 'b')); await assignStarter(base(s, 'c'));
  assert.deepEqual(s.db.get('b'), { displayName: 'Old', avatar: { kind: 'preset', id: 'flame' } }); assert.deepEqual(s.db.get('c'), { displayName: 'Older' });
  assert.equal(s.writes, 1);
});

test('no roster, no photo or an early upload: safe, and tried again later', async () => {
  const s = store({ a: { starterPending: true }, u: { starterPending: true, avatar: { kind: 'upload', dataUrl: 'mine' } } });
  assert.equal(await assignStarter(base(s, 'a', { rows: async () => [] })), null);
  assert.equal(await assignStarter(base(s, 'a', { hasPhoto: async () => false })), null);
  assert.equal(s.writes, 0); assert.equal(s.db.get('a').starterPending, true);
  assert.equal((await assignStarter(base(s, 'a'))).kind, 'player');
  await assignStarter(base(s, 'u')); assert.equal(s.db.get('u').avatar.dataUrl, 'mine', 'an uploaded photo always wins');
});

test('saving: upload is the only change; removing it brings back the same head; older members keep their choice', () => {
  const normalize = v => (v?.kind === 'upload' && v.dataUrl === 'ok' ? v : v?.kind === 'preset' ? v : { kind: 'preset', id: 'crown' });
  const starter = { kind: 'player', id: '1001', team: 'BOS' }, profile = { starter };
  assert.deepEqual(nextAvatar({ requested: { kind: 'player', id: '1002', team: 'LAL' }, current: starter, profile, normalize }).avatar, starter);
  assert.deepEqual(nextAvatar({ requested: { kind: 'preset', id: 'flame' }, current: { kind: 'upload', dataUrl: 'ok' }, profile, normalize }).avatar, starter);
  assert.equal(nextAvatar({ requested: { kind: 'upload', dataUrl: 'ok' }, current: starter, profile, normalize }).avatar.dataUrl, 'ok');
  assert.ok(nextAvatar({ requested: { kind: 'upload', dataUrl: 'huge' }, current: starter, profile, normalize }).error);
  assert.deepEqual(nextAvatar({ requested: { kind: 'preset', id: 'flame' }, current: { kind: 'preset', id: 'flame' }, profile: {}, normalize }).avatar, { kind: 'preset', id: 'flame' });
});

test('same original drawing as the Props board, saved picture survives a restart, and no roster download is possible', () => {
  const board = read('site/court-kings/board.js'), profile = read('site/gemini/profile.js'), server = read('server.mjs');
  const filter = s => s.match(/color-interpolation-filters="sRGB">([\s\S]*?)<\/filter>/)[1];
  assert.equal(filter(profile), filter(board));
  const colors = s => Object.fromEntries([...s.matchAll(/\b([A-Z]{3}): ["'](#[0-9A-F]{6})["']/g)].map(m => [m[1], m[2]]));
  assert.deepEqual(colors(profile), colors(board.slice(board.indexOf('NBA_TEAM_COLORS'), board.indexOf('NBA_TEAM_CITIES'))));
  assert.deepEqual(Object.keys(colors(profile)).sort(), [...TEAMS].sort());
  assert.match(server, /role: r\.role \|\| "member", avatar: null \}\)/, 'accounts loaded at start-up do not hide the saved picture behind a crown');
  assert.doesNotMatch(read('site/court-kings/pipeline.mjs').match(/const cachedRosterRows = [^\n]*/)[0], /fetch|refresh|await/);
  assert.doesNotMatch(profile + read('site/gemini/profile-setup.js'), /data-avatar-preset|re-?roll/i);
});

for (const width of [390, 1440]) test(`profile page at ${width}px: head shows, only Upload is offered, other members' rows are left alone`, { skip: !chromium }, async () => {
  const me = { id: 't', name: 'Test Member', username: 'Test1', roles: ['member'], avatar: { kind: 'player', id: '1001', team: 'BOS' } }, puts = [];
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname, json = b => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(b)); };
    if (path === '/api/session') return json(me);
    if (path === '/api/account/profile') { if (req.method === 'PUT') { let b = ''; for await (const c of req) b += c; puts.push(JSON.parse(b)); me.avatar = JSON.parse(b).avatar; return json({ ok: true, avatar: me.avatar }); } return json({ ...me, displayName: me.name, displayNameLocked: true, starter: { kind: 'player', id: '1001', team: 'BOS' } }); }
    if (path === '/api/court-kings/headshot') { res.setHeader('Content-Type', 'image/png'); return res.end(png); }
    if (path === '/forum') { res.setHeader('Content-Type', 'text/html'); return res.end('<!doctype html><body><ul><li id="mine"><b class="fm-author">Test1</b></li><li id="other"><b class="fm-author">Someone Else</b></li></ul><script src="/gemini/profile.js"></script>'); }
    const file = new URL(`../site${/\.\w+$/.test(path) ? path : `${path}.html`}`, import.meta.url);
    if (path.startsWith('/api/') || !existsSync(file)) { res.statusCode = 404; return res.end('{}'); }
    res.setHeader('Content-Type', { css: 'text/css', js: 'text/javascript', mjs: 'text/javascript' }[path.split('.')[1]] || (path.includes('.') ? 'application/octet-stream' : 'text/html')); res.end(readFileSync(file));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN || undefined, headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ viewport: { width, height: 900 } }), at = `http://127.0.0.1:${server.address().port}`; page.setDefaultTimeout(8000);
    await page.route('https://**/*', r => r.abort());
    const picker = page.locator('[data-avatar-picker]'), head = picker.locator('.ck-dp-player');
    const open = async () => { await page.goto(`${at}/profile`); await picker.locator('[data-dp-preview]').waitFor(); };
    await open(); await head.waitFor();
    assert.match(await head.locator('img').getAttribute('src'), /headshot\?id=1001$/); assert.match(await head.getAttribute('style'), /#007A33/);
    assert.match(await head.locator('img').evaluate(e => getComputedStyle(e).filter), /ck-dp-cartoon/);
    assert.equal(await page.locator('[data-profile-chip] .ck-dp-player').count(), 0);
    assert.equal(await page.locator('[data-profile-chip] [data-ck-ball3d="profile"]').count(), 1);
    assert.deepEqual(await picker.locator('button:visible, label:visible').allInnerTexts(), ['Upload photo']);
    await picker.locator('input[type=file]').setInputFiles({ name: 'me.png', mimeType: 'image/png', buffer: png });
    await picker.locator('[data-dp-preview] > img').waitFor(); assert.equal(puts.length, 0, 'nothing is saved until Save DP');
    await page.getByRole('button', { name: 'Save DP' }).click(); await page.getByText('DP saved.').waitFor(); assert.equal(puts[0].avatar.kind, 'upload');
    await open(); assert.equal(await head.count(), 0, 'the upload stays after a reload');
    await picker.getByRole('button', { name: 'Remove photo' }).click(); await head.waitFor();
    assert.match(await head.locator('img').getAttribute('src'), /id=1001$/, 'the same head comes back');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    if (process.env.ARTIFACT_DIR) await page.screenshot({ path: `${process.env.ARTIFACT_DIR}/dp-${width}.png` });
    await page.goto(`${at}/forum`); await page.locator('#mine [data-ck-author-dp]').waitFor();
    assert.equal(await page.locator('#other [data-ck-author-dp]').count(), 0);
  } finally { await browser.close(); await new Promise(r => server.close(r)); }
});
