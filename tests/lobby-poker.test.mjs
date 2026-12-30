import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import WebSocket from 'ws';
import { rankHand, compareHands, makePots, freshDeck, shuffle, PokerTable, PokerLobby, STACK, SEATS, TABLES, HANDS, raceInFrom, RACE_HOLD_MS, buyIn, cashIn, keepStack, refund, createPoker, POKER_SOCKET } from '../lobby-poker.mjs';
const r = s => rankHand(s.split(' ')), beats = (a, b) => assert.ok(compareHands(r(a), r(b)) > 0, a + ' > ' + b);

test('hands rank in the right order, with kickers, the low straight and best five of seven', () => {
  const order = ['As Kd 9h 7c 4s 3d 2h', 'As Ad 9h 7c 4s 3d 2h', 'As Ad 9h 9c 4s 3d 2h', 'As Ad Ah 9c 4s 3d 2h', 'As 2d 3h 4c 5s Kd Kh', 'As Ks 9s 7s 4s 3d 2h', 'As Ad Ah 9c 9s 3d 2h', 'As Ad Ah Ac 9s 3d 2h', '9s 8s 7s 6s 5s Ad Ah'];
  order.forEach((h, i) => { assert.equal(r(h)[0], i, HANDS[i]); if (i) beats(h, order[i - 1]); });
  beats('6d 5s 4h 3c 2d Kh Kd', 'As 2d 3h 4c 5s Kd Kh'); beats('As Ad Kh 7c 4s', 'Ah Ac Qh 7d 4d'); beats('Ks Kd Kh Qc Qs Jd Jh', 'Qs Qd Qh Kc Ks Jd Jh');
  assert.equal(compareHands(r('As Kd Qh Jc 9s 2d 3h'), r('Ah Kc Qs Jd 9d 2s 3c')), 0);
  assert.equal(r('Ks Kd Qh Qc Js Jd Ah')[0], 2); assert.deepEqual(r('Ks Kd Qh Qc Js Jd Ah'), [2, 13, 12, 14]);
});
test('side pots pay only the players who covered them', () => {
  assert.deepEqual(makePots([{ id: 'a', put: 50, live: true }, { id: 'b', put: 100, live: true }, { id: 'c', put: 100, live: true }, { id: 'd', put: 30, live: false }]), [{ amount: 180, who: ['a', 'b', 'c'] }, { amount: 100, who: ['b', 'c'] }]);
  assert.deepEqual(makePots([{ id: 'a', put: 20, live: true }, { id: 'b', put: 60, live: false }]), [{ amount: 80, who: ['a'] }]);
});
test('other players never receive your cards before a showdown', () => {
  const t = new PokerTable(1); for (const u of ['a', 'b', 'c']) t.sit(u, u); t.start();
  const v = t.view('a'); assert.equal(v.seats[0].cards.length, 2); assert.deepEqual([v.seats[1].cards, v.seats[2].cards], [[], []]);
  const text = JSON.stringify(v); for (const c of [...t.seats[1].cards, ...t.seats[2].cards, ...t.cards]) assert.ok(!text.includes(`"${c}"`), c);
  assert.deepEqual(t.view('watcher').seats.slice(0, 3).map(s => s.cards.length), [0, 0, 0]);
  while (t.playing) t.act(t.seats[t.turn].uid, 'fold'); assert.equal(t.result.shown, false); assert.equal(t.view('a').seats.filter(s => s?.cards.length).length, 1);
});
test('heads-up blinds, turn order, minimum raise and no acting out of turn', () => {
  const t = new PokerTable(1); t.sit('a', 'a'); t.sit('b', 'b'); t.start();
  assert.deepEqual([t.button, t.turn, t.seats[0].bet, t.seats[1].bet], [0, 0, 1, 2]);
  assert.match(t.act('b', 'check'), /turn/); assert.match(t.act('a', 'check'), /bet to call/); assert.match(t.act('a', 'raise', 3), /at least 4/); assert.match(t.act('a', 'raise', 1e9), /not allowed/); assert.match(t.act('a', 'raise', 20.5), /not allowed/);
  assert.equal(t.act('a', 'call'), ''); assert.equal(t.stage, 'preflop'); assert.equal(t.act('b', 'check'), ''); assert.equal(t.stage, 'flop'); assert.equal(t.turn, 1);
});
test('ten thousand random hands never create, lose or strand a chip', () => {
  let seed = 7; const rnd = n => (seed = seed * 16807 % 2147483647) % n; let clock = 0;
  let out = 0; const t = new PokerTable(1, { now: () => clock, deck: () => shuffle(freshDeck(), rnd), onStand: (u, chips) => { out += chips; } }); for (let i = 0; i < 6; i++) t.sit('p' + i, 'p' + i);
  for (let h = 0; h < 10000; h++) {
    for (const p of [...t.players]) if (p.chips < 2 && h % 3) t.stand(p.uid);
    for (let i = 0; i < 6; i++) t.sit('p' + i, 'p' + i);
    if (t.players.filter(p => p.chips >= 2).length < 2) for (const p of [...t.players]) if (p.chips < 2) { t.stand(p.uid); t.sit(p.uid, p.uid); }
    const before = t.players.reduce((n, s) => n + s.chips, 0); out = 0; assert.ok(t.start()); assert.equal(t.players.reduce((n, s) => n + s.chips + s.put, 0) + out, before); out = 0; const total = t.players.reduce((n, s) => n + s.chips + s.put, 0); let moves = 0;
    while (t.playing) {
      assert.ok(++moves < 200, 'a hand always ends'); const s = t.seats[t.turn]; assert.ok(s && !s.folded && s.chips > 0);
      if (rnd(60) === 0 && t.players.length > 2) { const n = t.players.length; t.stand(s.uid); assert.equal(t.players.length, n - 1); continue; }
      const x = rnd(10), to = x < 2 ? s.bet + s.chips : t.bet + t.raise * (1 + rnd(3));
      if (x > 5 || t.act(s.uid, 'raise', to)) { if (rnd(5) === 0 && t.bet > s.bet) t.act(s.uid, 'fold'); else if (t.act(s.uid, t.bet > s.bet ? 'call' : 'check')) assert.fail('stuck'); }
    }
    assert.equal(t.players.reduce((n, s) => n + s.chips, 0) + out, total, 'hand ' + h); assert.ok(t.players.every(s => s.chips >= 0));
  }
});
test('a slow player is folded, and the race always comes first', () => {
  let clock = 0; const race = { a: 1e9, b: 1e9, c: 1e9 }, o = { now: () => clock, raceIn: u => race[u] - clock }, t = new PokerTable(1, o);
  for (const u of ['a', 'b', 'c']) t.sit(u, u); clock = 3000; assert.ok(t.tick()); assert.ok(t.playing);
  const slow = t.seats[t.turn].uid; clock += 20000; t.tick(); assert.equal(t.seats[t.seatOf(slow)].folded, true);
  race.b = clock; t.tick(); assert.equal(t.seatOf('b'), -1, 'left for the race');
  while (t.playing) t.act(t.seats[t.turn].uid, 'fold');
  race.a = clock + 60000; clock = t.nextAt; t.tick(); assert.equal(t.playing, false, 'no new hand within two minutes of a race');
  assert.match(new PokerLobby(o).join('a', 'a').error, /race/);
});
test('tables hold eight, a new one opens when full, ten at most, and members can swap', () => {
  const l = new PokerLobby(); for (let i = 0; i < SEATS * TABLES; i++) assert.ok(l.join('u' + i, 'x').table);
  assert.equal(l.tables.size, TABLES); assert.ok(l.list().every(t => t.players === SEATS)); assert.match(l.join('late', 'x').error, /full/); assert.match(l.join('u0', 'x', 2).error, /full/);
  l.leave('u8'); assert.equal(l.join('u0', 'x', 2).table.id, 2); assert.equal(l.tables.get(1).players.length, 7); assert.equal(l.tableOf('u0').seats.find(s => s?.uid === 'u0').chips, STACK);
  for (let i = 0; i < SEATS * TABLES; i++) l.leave('u' + i); assert.equal(l.tables.size, 0);
});
test('the race clock: idle plays on, unknown pauses new hands without unseating, racing leaves at once', () => {
  const on = { a: { state: 'idle', msToRace: null }, b: { state: 'idle', msToRace: null } }; let clock = 0;
  const raceIn = raceInFrom({ forMember: u => on[u] }), t = new PokerTable(1, { now: () => clock, raceIn });
  t.sit('a', 'a'); t.sit('b', 'b'); assert.ok(t.start()); t.act(t.seats[t.turn].uid, 'fold');
  assert.equal(raceInFrom({ forMember: () => ({ state: 'queued', msToRace: null }) })('b'), Infinity, 'waiting for a race that is not close yet still plays');
  on.b = { state: 'something new', msToRace: null }; assert.equal(raceIn('b'), RACE_HOLD_MS); clock = t.nextAt; t.tick(); assert.equal(t.playing, false); assert.equal(t.seatOf('b'), 1);
  on.b = { state: 'queued', msToRace: 120000 }; assert.equal(t.start(), false); on.b.msToRace = 120001; assert.ok(t.start());
  on.b = { state: 'racing', msToRace: null }; t.tick(); assert.equal(t.seatOf('b'), -1); assert.equal(t.playing, false);
  assert.equal(raceInFrom({ forMember() { throw new Error('down'); } })('a'), RACE_HOLD_MS);
});
test('sitting costs 100 tokens, standing gives back the stack once, and a restart loses nothing', () => {
  assert.match(buyIn({ tokens: 99 }, 'x').error, /need 100/); assert.match(buyIn(null, 'x').error, /You have 0/);
  const a = buyIn({ tokens: 250, best: 4 }, 'x').state; assert.deepEqual(a, { tokens: 150, best: 4, poker: { seat: 'x', chips: 100 } });
  const b = keepStack(a, 'x', 180); assert.equal(keepStack(a, 'other', 9999), null); assert.deepEqual(cashIn(b, 'x', 180), { tokens: 330, best: 4 });
  assert.equal(cashIn(cashIn(b, 'x', 180), 'x', 180), null, 'never paid twice'); assert.deepEqual(refund(b), { tokens: 330, best: 4 }); assert.equal(buyIn(b, 'y').state.tokens, 230);
});
test('live: members only, real tokens, hidden cards, dropped players and the race', async () => {
  const kv = new Map([['k/a', { tokens: 300 }], ['k/b', { tokens: 100 }], ['k/c', { tokens: 40 }], ['k/d', { tokens: 5, poker: { seat: 'old', chips: 70 } }]]); let chain = Promise.resolve();
  const race = {}, starts = new Set(), srv = http.createServer(); await new Promise(r => srv.listen(0, r)); const site = 'http://127.0.0.1:' + srv.address().port;
  const poker = createPoker({ origin: () => site, verifyMember: async q => /uid=(\w)/.exec(q.headers.cookie || '')?.[1] || null, name: async u => 'Name ' + u, tokenKey: u => 'k/' + u, load: async k => structuredClone(kv.get(k)), save: async (k, v) => { kv.set(k, structuredClone(v)); }, locked: (k, fn) => (chain = chain.then(fn, fn)), raceClock: { forMember: u => race[u] || { state: 'idle' }, onStart: f => { starts.add(f); return () => starts.delete(f); } } });
  poker.install(srv); const url = site.replace('http', 'ws') + POKER_SOCKET;
  const status = o => new Promise(r => { const w = new WebSocket(url, o); w.on('unexpected-response', (_, x) => r(x.statusCode)); w.on('open', () => r(101)); w.on('error', () => {}); });
  assert.equal(await status({ headers: { origin: site } }), 401); assert.equal(await status({ headers: { origin: 'http://evil', cookie: 'uid=a' } }), 403);
  const open = u => new Promise(r => { const w = new WebSocket(url, { headers: { origin: site, cookie: 'uid=' + u } }); w.got = []; w.on('message', d => w.got.push(JSON.parse(d))); w.say = m => w.send(JSON.stringify(m)); w.last = t => w.got.filter(m => m.t === t).at(-1); w.on('open', () => r(w)); });
  const until = async (f, what) => { for (let i = 0; i < 400; i++) { if (f()) return; await new Promise(r => setTimeout(r, 25)); } assert.fail(what); };
  const [a, b, c, d] = await Promise.all(['a', 'b', 'c', 'd'].map(open));
  await until(() => d.last('tokens')?.tokens === 75, 'a stack left by a restart comes back');
  c.say({ t: 'sit' }); await until(() => /need 100/.test(c.last('no')?.error), 'too few tokens'); assert.equal(kv.get('k/c').tokens, 40);
  a.say({ t: 'sit' }); a.say({ t: 'sit' }); await until(() => a.last('table'), 'a sits'); b.say({ t: 'sit' }); await until(() => a.last('table')?.stage === 'preflop' && b.last('table')?.stage === 'preflop', 'dealt');
  assert.deepEqual([kv.get('k/a').tokens, kv.get('k/b').tokens], [200, 0], 'one buy-in each'); const theirs = b.last('table').seats[b.last('table').me].cards; assert.equal(theirs.length, 2); for (const x of theirs) assert.ok(!JSON.stringify(a.got).includes(x));
  const table = poker.lobby.tableOf('a'), who = table.seats[table.turn].uid, ws = { a, b }; ws[who].say({ t: 'act', hand: table.hand, move: 'fold' }); await until(() => a.last('table').stage === 'done', 'hand ends');
  race.b = { state: 'racing' }; for (const f of starts) f({ uid: 'b' }); await until(() => b.last('race') && b.last('lobby'), 'b goes to the race');
  a.say({ t: 'leave' }); await until(() => !kv.get('k/a').poker && !kv.get('k/b').poker, 'stacks returned'); assert.equal(kv.get('k/a').tokens + kv.get('k/b').tokens, 400);
  for (const w of [a, b, c, d]) w.close(); await new Promise(r => srv.close(r));
});
test('the screen offers only legal moves and never puts names in as HTML', async () => {
  await import('../site/gemini/lobby-poker.js'); const { choices, face } = globalThis.CKPoker, seat = (bet, chips) => ({ bet, chips });
  assert.equal(choices({ me: 0, turn: 1, seats: [seat(0, 100)] }), null);
  assert.deepEqual(choices({ me: 0, turn: 0, bet: 10, minRaise: 20, pot: 14, seats: [seat(2, 98)] }), { owed: 8, check: false, raise: true, least: 20, most: 100, pot: 32, half: 21 });
  const short = choices({ me: 0, turn: 0, bet: 50, minRaise: 90, pot: 60, seats: [seat(0, 30)] }); assert.deepEqual([short.owed, short.raise], [30, false]);
  assert.deepEqual(face('Th'), { rank: '10', suit: '\u2665', red: true, say: '10 of hearts' });
  const { readFileSync } = await import('node:fs'); assert.doesNotMatch(readFileSync(new URL('../site/gemini/lobby-poker.js', import.meta.url), 'utf8'), /innerHTML|insertAdjacentHTML/);
});
