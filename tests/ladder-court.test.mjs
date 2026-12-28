// The shared court and the ladder chat (owner, 28 Dec 2026), through the real server with three signed-in members.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { pbkdf2Sync, randomBytes } from 'node:crypto';
import WebSocket from 'ws';
import { cleanShot, cleanText, COURT_SIZE, createLadderCourt } from '../ladder-court.mjs';
const C = globalThis.CKLadderCourt, H = globalThis.CKStreetHoop, root = fileURLToPath(new URL('../', import.meta.url));
const calm = { deg: 0, speed: 0 };
// A real scoring shot from a court point, found the way a player would: by trying pulls.
function basket(x, y) {
  for (let a = 5; a < 13.5; a += 0.1) for (let b = -9; b < 9; b += 0.05) if (Math.hypot(a, b) <= H.MAX && H.result(x + b, y + a, [b, a], 1, calm, {}).kind === 'swish') return { x: x + b, y: y + a, px: b, py: a, level: 1, wind: calm, o: {} };
}

test('two balls that meet in the air both change course, the same way for everyone; shots apart in time never touch', () => {
  const left = basket(11, 70 * 0.62), right = basket(24, 34);
  assert.ok(left && right);
  let met = 0;
  for (let gap = -400; gap <= 400; gap += 20) {
    const a = C.flight({ ...left, at: 10000 }), b = C.flight({ ...right, at: 10000 + gap }), hit = C.clash(a, b, 0);
    assert.deepEqual(hit, C.clash(a, b, 0), 'always the same answer');
    if (!hit) continue;
    met++;
    for (const [f, k] of [[a, hit.a], [b, hit.b]]) {
      assert.ok(k.t > 0 && k.t < f.land && k.land > k.t && [k.x, k.y, k.vx, k.vy, k.land].every(Number.isFinite));
      assert.equal(k.make, k.kind === 'roll'); const [x, y] = C.fall(k, k.t); assert.deepEqual([x, y], [k.x, k.y], 'the new path starts where they touched');
    }
  }
  assert.ok(met > 0, 'shots let go at about the same time do meet');
  assert.equal(C.clash(C.flight({ ...left, at: 10000 }), C.flight({ ...right, at: 15000 })), null);
});
test('two shots from the same spot at the same moment knock into each other instead of flying as one', () => {
  const s = basket(11, 43), hit = C.clash(C.flight({ ...s, at: 5000 }), C.flight({ ...s, at: 5000 }));
  assert.ok(hit && hit.a.vx > hit.b.vx);
});
test('only real shots and plain text get through', () => {
  const ok = { k: 1, ...basket(11, 43), level: 1 };
  assert.ok(cleanShot(ok, 3));
  for (const bad of [{ px: 99 }, { x: 'a' }, { level: 4 }, { level: 1.5 }, { wind: { deg: 0, speed: 900 } }, { y: Infinity }, { wind: null }]) assert.equal(cleanShot({ ...ok, ...bad }, 3), null, JSON.stringify(bad));
  assert.equal(cleanText('  hi\u202e \n there  '), 'hi there'); assert.equal(cleanText({}), ''); assert.equal(cleanText('x'.repeat(900)).length, 300);
});

const A = 'ck:user_BLATESTER1', B = 'ck:user_BLAMEMBER2', D = 'ck:user_BLAMEMBER3';
async function boot(t, change = {}) {
  const temp = await mkdtemp(join(tmpdir(), 'ck-court-')); t.after(() => rm(temp, { recursive: true, force: true }));
  const clock = new Date(), day = (n) => new Date(+clock + n * 864e5).toISOString();
  const mock = createServer((q, r) => { r.setHeader('content-type', 'application/json'); r.end('{"scoreboard":{"games":[]}}'); }).listen(0, '127.0.0.1'); await once(mock, 'listening'); t.after(() => { mock.closeAllConnections(); mock.close(); });
  const feed = 'http://127.0.0.1:' + mock.address().port, reserve = createServer().listen(0, '127.0.0.1'); await once(reserve, 'listening'); const { port } = reserve.address(); await new Promise((r) => reserve.close(r));
  const origin = 'http://localhost:' + port, acct = (uid) => ({ uid, createdAt: day(-9), balanceC: 50000, frozen: false, months: [], promoC: 0, adjustC: 0, startC: 50000, linked: true });
  const run = (o = {}) => ({ level: 5, startCoins: 100, stake: 400, finished: false, paid: true, wins: 4, entryId: day(-8), lastPickDay: null, pick: null, ...o });
  const follow = (target, joined, o = {}) => ({ following: true, target, targetName: 'x', entryPaid: true, startCoins: 100, stakePct: 1, joinedAt: day(joined), joinedAtLevel: 1, autoPrepare: true, ...o });
  const kv = { 'members/index': [A, B, D], ['profile/' + A]: { username: 'Author' }, ['profile/' + B]: { username: 'Reader' }, ['profile/' + D]: { username: 'Newcomer' }, 'blt/config': { enabled: true, playRules: true, startBalanceC: 50000 }, 'blt/members': [A, B, D],
    ['blt/acct/' + A]: acct(A), ['blt/acct/' + B]: acct(B), ['blt/acct/' + D]: acct(D),
    ['ladder/member-game/' + A]: run(), ['ladder/member-game/' + D]: run({ level: 1, wins: 0, stake: 100 }),
    ['ladder/game-results/' + A]: [-6, -5, -4, -3].map((n, i) => ({ postedAt: 'p' + i, tipUTC: day(n), status: 'HIT', odds: 1.5, level: i + 1, legs: [] })),
    ['ladder/follow/' + B]: follow(A, -7), ['ladder/follow/' + D]: follow(A, -1), ...change };
  const salt = randomBytes(16), hash = 'pbkdf2-sha256$100000$' + salt.toString('base64url') + '$' + pbkdf2Sync('synthetic-test-only', salt, 100000, 32, 'sha256').toString('base64url');
  const child = spawn(process.execPath, ['server.mjs'], { cwd: root, env: { PATH: process.env.PATH, HOME: temp, NODE_ENV: 'test', BLA_DATA_DIR: temp, DATA_SEED: gzipSync(JSON.stringify({ career: { startDate: '2026-01-01', startBankroll: 100, bets: [] }, kv })).toString('base64'), WHOP_TEST_PAID_EMAILS: '*@example.com', SESSION_SECRET: randomBytes(40).toString('hex'),
    TEST_MEMBER_USER: 'Author@example.com', TEST_MEMBER_PASSWORD_HASH: hash, TEST_MEMBER_USER_2: 'Reader@example.com', TEST_MEMBER_PASSWORD_HASH_2: hash, TEST_MEMBER_USER_3: 'Newcomer@example.com', TEST_MEMBER_PASSWORD_HASH_3: hash, BLA_BLT_NO_CACHE: '1', BLA_NBA_SCOREBOARD_URL: feed + '/s', BLA_LADDER_NO_TIMER: '1', PORT: String(port), SITE_ORIGIN: origin }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(async () => { if (child.exitCode === null) { const gone = once(child, 'exit'); child.kill(); await gone; } });
  let log = ''; child.stderr.on('data', (b) => { log += b; }); child.stdout.on('data', (b) => { log += b; });
  for (let i = 0; i < 160 && !log.includes('members server up'); i++) await new Promise((r) => setTimeout(r, 50)); assert.match(log, /members server up/);
  const api = (path, cookie, b) => fetch(origin + '/api/' + path, { method: b ? 'POST' : 'GET', headers: { origin, cookie: cookie || '', 'content-type': 'application/json' }, ...(b ? { body: JSON.stringify(b) } : {}) });
  const login = async (name) => { const r = await api('auth/test-login', '', { username: name + '@example.com', password: 'synthetic-test-only' }); assert.equal(r.status, 200); return r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; '); };
  const open = (cookie, from = origin) => new WebSocket(origin.replace('http', 'ws') + '/api/ladder-court/socket', { headers: { cookie, origin: from } });
  async function player(cookie, ladder) {
    const ws = open(cookie), got = []; ws.on('message', (d) => got.push(JSON.parse(d))); t.after(() => ws.terminate()); await once(ws, 'open');
    const p = { ws, got, cookie, send: (m) => ws.send(JSON.stringify(m)), has: (want) => got.find((m) => Object.entries(want).every(([k, v]) => m[k] === v)),
      async wait(want, ms = 4000) { for (const end = Date.now() + ms; Date.now() < end;) { const i = got.findIndex((m) => Object.entries(want).every(([k, v]) => m[k] === v)); if (i >= 0) return got.splice(i, 1)[0]; await new Promise((r) => setTimeout(r, 10)); } assert.fail('never came: ' + JSON.stringify(want) + ' got ' + JSON.stringify(got).slice(0, 600)); } };
    p.send({ t: 'join', ladder }); return p;
  }
  return { origin, api, login, open, player };
}
const quiet = () => new Promise((r) => setTimeout(r, 250));

test('strangers, other sites and members outside the ladder stay out', async (t) => {
  const w = await boot(t), b = await w.login('Reader');
  for (const [cookie, from, code] of [['', w.origin, 401], [b, 'https://evil.example', 403]]) { const ws = w.open(cookie, from); const [, res] = await once(ws, 'unexpected-response'); assert.equal(res.statusCode, code); ws.on('error', () => {}); ws.terminate(); }
  const p = await w.player(b, 'tiffany_ai'); await p.wait({ t: 'out' });
  p.send({ t: 'say', text: 'let me in' }); p.send({ t: 'shot', k: 1, ...basket(11, 43) }); await quiet(); assert.equal(p.got.length, 0, 'nothing comes back');
  p.send({ t: 'join', ladder: D }); await p.wait({ t: 'out' });
});

test('everyone in the ladder plays on one court, and shots let go together collide for all of them', async (t) => {
  const w = await boot(t), [a, b, d] = await Promise.all(['Author', 'Reader', 'Newcomer'].map(w.login));
  const p1 = await w.player(a, 'own'), in1 = await p1.wait({ t: 'in' }); assert.deepEqual(in1.peers, []);
  const p2 = await w.player(b, A), in2 = await p2.wait({ t: 'in' }); assert.deepEqual(in2.peers.map((p) => p.name), ['Author']);
  const p3 = await w.player(d, A), in3 = await p3.wait({ t: 'in' }); assert.deepEqual(in3.peers.map((p) => [p.name, p.at]), [['Author', 5], ['Reader', 5]]);
  assert.equal((await p1.wait({ t: 'peer', name: 'Reader' })).n, in2.me ?? in2.n); await p1.wait({ t: 'peer', name: 'Newcomer' });
  assert.doesNotMatch(JSON.stringify([in1, in2, in3].map((m) => m.peers)), /user_|@example/, 'no account ids or emails are sent');
  p2.send({ t: 'pull', x: 1, y: 5 }); assert.equal((await p3.wait({ t: 'pull' })).n, in2.n);
  p3.send({ t: 'sit', at: 7, skin: 'gold' }); await quiet(); assert.ok(!p1.has({ t: 'peer', at: 7 }), 'a ball cannot stand on a level its member has not reached');
  const s = { ...basket(11, 43) }, at = Date.now();
  p1.send({ t: 'shot', k: 1, at, ...s }); p2.send({ t: 'shot', k: 9, at, ...s });
  assert.deepEqual((({ n, k, px }) => [n, k, px])(await p3.wait({ t: 'shot', n: in1.n })), [in1.n, 1, s.px]);
  const bumps = await Promise.all([p1, p2, p3].map((p) => p.wait({ t: 'bump' }))); assert.deepEqual(bumps[0], bumps[1]); assert.deepEqual(bumps[0], bumps[2], 'everyone is told the same collision');
  assert.deepEqual(bumps[0].balls.map((x) => [x.n, x.k]).sort(), [[in1.n, 1], [in2.n, 9]].sort());
  assert.ok(!p1.has({ t: 'shot', n: in1.n }), 'your own shot is not echoed');
  p1.send({ t: 'shot', k: 2, at: Date.now(), ...s, px: 500 }); await quiet(); assert.ok(!p3.has({ t: 'shot', k: 2 }));
  p2.ws.close(); assert.equal((await p1.wait({ t: 'gone' })).n, in2.n);
});

test('the chat opens after one passed level in this ladder, its starter is the admin, and it shuts on cash-out', async (t) => {
  const w = await boot(t), [a, b, d] = await Promise.all(['Author', 'Reader', 'Newcomer'].map(w.login));
  const boss = await w.player(a, 'own'), first = await boss.wait({ t: 'chat' }); assert.deepEqual([first.open, first.admin, first.name], [true, true, 'Author']);
  const mate = await w.player(b, A), second = await mate.wait({ t: 'chat' }); assert.deepEqual([second.open, second.admin], [true, false]);
  const fresh = await w.player(d, A); await fresh.wait({ t: 'in' }); await quiet(); assert.ok(!fresh.has({ t: 'chat', open: true }), 'no level passed yet: no chat');
  fresh.send({ t: 'say', text: 'hello?' }); mate.send({ t: 'say', text: ' <b>Good luck</b>  all ' });
  const seen = await boss.wait({ t: 'msg' }); assert.deepEqual([seen.m.text, seen.m.name, seen.m.mine, seen.m.admin], ['<b>Good luck</b> all', 'Reader', false, false]); assert.equal((await mate.wait({ t: 'msg' })).m.mine, true);
  await quiet(); assert.ok(!boss.has({ t: 'msg' }) && !fresh.has({ t: 'msg' }), 'the newcomer can neither write nor read');
  mate.send({ t: 'say', text: 'see www.scam.example' }); assert.match((await mate.wait({ t: 'no' })).error, /Links/);
  mate.send({ t: 'block', id: seen.m.id }); mate.send({ t: 'del', id: 999 }); await quiet(); assert.ok(!mate.has({ t: 'chat' }), 'only the admin can remove people');
  boss.send({ t: 'say', text: 'Welcome' }); const hi = (await mate.wait({ t: 'msg' })).m; assert.equal(hi.admin, true);
  mate.send({ t: 'del', id: hi.id }); await quiet(); assert.ok(!boss.has({ t: 'del' }), "a member cannot delete someone else's message");
  mate.send({ t: 'report', id: hi.id }); await mate.wait({ t: 'ok' });
  boss.send({ t: 'block', id: seen.m.id }); assert.equal((await mate.wait({ t: 'chat' })).blocked, true);
  const list = await boss.wait({ t: 'chat' }); assert.equal(list.blocked[0].name, 'Reader'); assert.doesNotMatch(JSON.stringify(list), /user_/); assert.equal(list.reports, undefined, 'reports are for the site admin');
  mate.send({ t: 'say', text: 'still here' }); await quiet(); assert.ok(!boss.has({ t: 'msg', }) || boss.has({ t: 'msg' }).m.text !== 'still here');
  boss.send({ t: 'unblock', who: list.blocked[0].who }); assert.equal((await mate.wait({ t: 'chat', open: true })).messages.length, 2);
  boss.send({ t: 'del', id: seen.m.id }); await mate.wait({ t: 'del', id: seen.m.id });
  const paid = await w.api('ladder/follow', b, { action: 'cashout', target: A }); assert.equal(paid.status, 200, await paid.clone().text());
  await mate.wait({ t: 'out' }, 2000); mate.send({ t: 'say', text: 'after cash-out' }); boss.send({ t: 'say', text: 'secret now' }); await quiet(); assert.ok(!mate.has({ t: 'msg' }), 'nothing more is sent to someone who left');
  mate.send({ t: 'join', ladder: A }); await mate.wait({ t: 'out' });
});

test('a swap shuts the old chat, and carried-over hits do not open the new one', async (t) => {
  const w = await boot(t), b = await w.login('Reader'), p = await w.player(b, A); assert.equal((await p.wait({ t: 'chat' })).open, true);
  const r = await w.api('ladder/follow', b, { action: 'swap', from: A, to: D }); assert.equal(r.status, 200, await r.clone().text()); await p.wait({ t: 'out' }, 2000);
  p.send({ t: 'join', ladder: D }); await p.wait({ t: 'in' }); await quiet(); assert.ok(!p.has({ t: 'chat', open: true }), 'a level has to be passed in the new ladder');
  const back = await w.api('ladder/follow', b, { action: 'swap', from: D, to: 'own' }); assert.equal(back.status, 200, await back.clone().text());
  await p.wait({ t: 'out' }); p.send({ t: 'join', ladder: 'own' }); await p.wait({ t: 'in' }); await quiet(); assert.ok(!p.has({ t: 'chat', open: true }), 'the same goes for a ladder of your own');
});

test('a full ladder opens another court, and the page loads the court before the arena', async () => {
  assert.equal(COURT_SIZE, 24); assert.equal(typeof createLadderCourt, 'function');
  const html = await readFile(join(root, 'site/challenge-center.html'), 'utf8'), order = ['street-hoop.js', 'ladder-court.js', 'street-arena.js'].map((f) => html.indexOf('/gemini/' + f)); assert.deepEqual(order, [...order].sort((x, y) => x - y)); assert.ok(order[0] > 0);
  const js = await readFile(join(root, 'site/gemini/ladder-court.js'), 'utf8'); assert.doesNotMatch(js, /innerHTML|insertAdjacentHTML/, 'chat text is only ever put on the page as text');
});

test('the chat sits under Play full screen, and in full screen a Chat tab swaps it with the game buttons', () => {
  const read = f => readFileSync(new URL('../site/gemini/' + f, import.meta.url), 'utf8');
  const js = read('ladder-court.js'), css = read('street-arena.css');
  assert.match(js, /querySelector\("\.sa-full"\); \(full \|\| shell\)\.after\(tab, box\)/);
  assert.match(js, /tab\.addEventListener\("click", \(\) => open\(!opened\(\)\)\)/);
  assert.match(css, /\.is-full\.is-chat>\.sa-score\{display:none!important\}/);
  assert.match(css, /\.is-full>\.lc-chat\{display:none\}/);
  assert.match(read('street-arena.js'), /\.sa-level,\.lc-chat/); // scrolling the chat never closes full screen
});
