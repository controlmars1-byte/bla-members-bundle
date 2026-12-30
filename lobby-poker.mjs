// Texas Hold'em in the games lobby, for members waiting for their race (owner, 29 Dec 2026).
// Played with the game's own tokens: 100 to sit down, and what is in front of a member goes back to their tokens when they stand up.
// Tokens have no value. They cannot be bought or cashed out, and nothing here reads or writes Play Coins or money.
// The site shuffles, deals and decides everything. A browser is only ever sent its own cards until a showdown.
import { randomInt, randomUUID } from 'node:crypto';
import { WebSocketServer } from 'ws';
export const SEATS = 8, TABLES = 10, STACK = 100, SMALL = 1, BIG = 2, TURN_MS = 20000, NEXT_MS = 6000, RACE_HOLD_MS = 120000;

const RANKS = '23456789TJQKA', SUITS = 'shdc';
export const freshDeck = () => { const d = []; for (const s of SUITS) for (const r of RANKS) d.push(r + s); return d; };
export function shuffle(deck, pick = randomInt) { for (let i = deck.length - 1; i > 0; i--) { const j = pick(i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; } return deck; }

// The best five of up to seven cards, as numbers to compare from left to right.
export const HANDS = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
const straightTop = (values) => { const has = new Set(values); if (has.has(14)) has.add(1); for (let top = 14; top >= 5; top--) if ([0, 1, 2, 3, 4].every((k) => has.has(top - k))) return top; return 0; };
export function rankHand(cards) {
  const v = cards.map((c) => RANKS.indexOf(c[0]) + 2).sort((a, b) => b - a), count = new Map(), suits = {};
  for (const n of v) count.set(n, (count.get(n) || 0) + 1);
  for (const c of cards) (suits[c[1]] ||= []).push(RANKS.indexOf(c[0]) + 2);
  const flush = Object.values(suits).find((s) => s.length >= 5)?.sort((a, b) => b - a);
  if (flush) { const top = straightTop(flush); if (top) return [8, top]; }
  const groups = [...count].sort((a, b) => b[1] - a[1] || b[0] - a[0]), rest = (n, ...skip) => v.filter((x) => !skip.includes(x)).slice(0, n);
  const [a, b] = groups;
  if (a[1] === 4) return [7, a[0], ...rest(1, a[0])];
  if (a[1] === 3 && b?.[1] >= 2) return [6, a[0], Math.max(...groups.slice(1).filter((g) => g[1] >= 2).map((g) => g[0]))];
  if (flush) return [5, ...flush.slice(0, 5)];
  const top = straightTop(v); if (top) return [4, top];
  if (a[1] === 3) return [3, a[0], ...rest(2, a[0])];
  if (a[1] === 2 && b?.[1] === 2) return [2, a[0], b[0], ...rest(1, a[0], b[0])];
  if (a[1] === 2) return [1, a[0], ...rest(3, a[0])];
  return [0, ...v.slice(0, 5)];
}
export function compareHands(a, b) { for (let i = 0; i < Math.max(a.length, b.length); i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) - (b[i] || 0); return 0; }

// Splits what everyone put in into a main pot and side pots. `live` players can win; folded chips stay in.
export function makePots(players) {
  const pots = []; let before = 0;
  for (const level of [...new Set(players.filter((p) => p.live).map((p) => p.put))].sort((a, b) => a - b)) {
    const amount = players.reduce((n, p) => n + Math.max(0, Math.min(p.put, level) - before), 0), who = players.filter((p) => p.live && p.put >= level).map((p) => p.id);
    if (amount) pots.push({ amount, who }); before = level;
  }
  const over = players.reduce((n, p) => n + Math.max(0, p.put - before), 0); if (over && pots.length) pots.at(-1).amount += over; // a folded player's extra
  return pots;
}

export class PokerTable {
  constructor(id, { now = Date.now, deck = () => shuffle(freshDeck()), raceIn = () => Infinity, onStand = () => {}, onHand = () => {} } = {}) {
    // The display number can be reused after the last player leaves.
    this.roomKey = randomUUID();
    Object.assign(this, { id, now, deck, raceIn, onStand, onHand, seats: Array(SEATS).fill(null), board: [], stage: 'waiting', button: -1, turn: -1, bet: 0, raise: BIG, endsAt: 0, nextAt: 0, result: null, hand: 0 });
  }
  get players() { return this.seats.filter(Boolean); }
  seatOf(uid) { return this.seats.findIndex((s) => s?.uid === uid); }
  get playing() { return !['waiting', 'done'].includes(this.stage); }
  sit(uid, name) {
    if (this.seatOf(uid) >= 0) return true;
    const i = this.seats.indexOf(null); if (i < 0) return false;
    this.seats[i] = { uid, name, chips: STACK, cards: [], bet: 0, put: 0, in: false, folded: false, acted: false, won: 0 };
    if (!this.playing && this.players.length >= 2) this.nextAt ||= this.now() + 3000;
    return true;
  }
  stand(uid) {
    const i = this.seatOf(uid); if (i < 0) return;
    const s = this.seats[i], live = this.playing && s.in;
    if (live && !s.folded) { s.folded = true; s.acted = true; }
    if (live) this.gone = [...(this.gone || []), { id: 'gone' + i + ':' + this.hand, put: s.put, live: false }]; // their chips stay in the pot
    this.seats[i] = null; this.onStand(s.uid, s.chips);
    if (live) { if (this.turn === i || this.#left().length < 2) this.#advance(i); }
    else if (this.players.length < 2) { this.nextAt = 0; if (this.stage === 'done') this.#clear(); }
  }
  #clear() { this.stage = 'waiting'; this.board = []; this.result = null; this.turn = -1; for (const s of this.players) Object.assign(s, { cards: [], bet: 0, put: 0, in: false, folded: false }); }
  #left() { return this.players.filter((s) => s.in && !s.folded); }
  #after(i, ok) { for (let k = 1; k <= SEATS; k++) { const j = (i + k) % SEATS; if (this.seats[j] && ok(this.seats[j])) return j; } return -1; }
  #pay(s, n) { const x = Math.min(n, s.chips); s.chips -= x; s.bet += x; s.put += x; return x; }
  // Nobody whose race is less than two minutes away is dealt a new hand.
  ready(s) { return this.raceIn(s.uid) > RACE_HOLD_MS; }
  start() {
    for (const s of this.players) if (s.chips < BIG) this.stand(s.uid); // out of tokens: they can sit down again
    const who = this.players.filter((s) => this.ready(s)); if (who.length < 2) { this.nextAt = 0; this.#clear(); return false; }
    this.gone = []; this.hand++; this.result = null; this.board = []; this.cards = this.deck();
    for (const s of this.players) { Object.assign(s, { cards: [], bet: 0, put: 0, folded: false, acted: false, won: 0, in: who.includes(s), last: '' }); }
    const dealt = (s) => s.in;
    this.button = this.#after(this.button, dealt);
    const small = who.length === 2 ? this.button : this.#after(this.button, dealt), big = this.#after(small, dealt); // heads-up: the button posts the small blind
    for (let r = 0; r < 2; r++) for (let k = 0, i = this.button; k < who.length; k++) { i = this.#after(i, dealt); this.seats[i].cards.push(this.cards.pop()); }
    this.#pay(this.seats[small], SMALL); this.#pay(this.seats[big], BIG);
    this.stage = 'preflop'; this.bet = BIG; this.raise = BIG; this.nextAt = 0;
    this.#toAct(big); return true;
  }
  #toAct(from) {
    const need = (s) => s.in && !s.folded && s.chips > 0 && (!s.acted || s.bet < this.bet);
    const j = this.#after(from, need);
    // One player with chips and nothing to call has nobody left to bet against.
    const able = this.#left().filter((s) => s.chips > 0);
    if (j < 0 || (able.length === 1 && able[0].bet >= this.bet && this.#left().length > 1)) return this.#street();
    this.turn = j; this.endsAt = this.now() + TURN_MS;
  }
  #advance(from) { if (this.#left().length < 2) return this.#finish(); this.#toAct(from); }
  #street() {
    for (const s of this.players) { s.bet = 0; s.acted = false; }
    this.bet = 0; this.raise = BIG; this.turn = -1;
    const next = { preflop: ['flop', 3], flop: ['turn', 1], turn: ['river', 1] }[this.stage];
    if (!next) return this.#finish();
    this.cards.pop(); for (let i = 0; i < next[1]; i++) this.board.push(this.cards.pop()); // burn one, then deal
    this.stage = next[0]; this.#toAct(this.button);
  }
  #finish() {
    const left = this.#left(), shown = left.length > 1;
    const all = [...this.players.filter((s) => s.in).map((s) => ({ id: s.uid, put: s.put, live: !s.folded })), ...(this.gone || [])];
    const best = new Map(left.map((s) => [s.uid, shown ? rankHand([...s.cards, ...this.board]) : [0]])), winners = new Map();
    for (const pot of makePots(all)) {
      const top = pot.who.reduce((b, id) => (b === null || compareHands(best.get(id), b) > 0 ? best.get(id) : b), null), split = pot.who.filter((id) => compareHands(best.get(id), top) === 0);
      const order = []; for (let k = 1; k <= SEATS; k++) { const s = this.seats[(this.button + k) % SEATS]; if (s && split.includes(s.uid)) order.push(s.uid); } // an odd chip goes to the first seat after the button
      let odd = pot.amount % split.length; for (const id of order) winners.set(id, (winners.get(id) || 0) + Math.floor(pot.amount / split.length) + (odd-- > 0 ? 1 : 0));
    }
    for (const s of left) { s.won = winners.get(s.uid) || 0; s.chips += s.won; }
    this.result = { shown, winners: left.filter((s) => s.won).map((s) => ({ name: s.name, won: s.won, hand: shown ? HANDS[best.get(s.uid)[0]] : '' })) };
    this.stage = 'done'; this.turn = -1; this.bet = 0; for (const s of this.players) s.bet = 0; this.nextAt = this.now() + NEXT_MS; this.onHand(this.players);
  }
  // act(uid, 'fold' | 'check' | 'call' | 'raise', amount): `amount` is the total bet for this round. Returns an error text or ''.
  act(uid, move, amount) {
    const i = this.seatOf(uid), s = this.seats[i];
    if (!s || !this.playing || this.turn !== i) return "It isn't your turn.";
    const owed = this.bet - s.bet;
    if (move === 'fold') { s.folded = true; s.last = 'Fold'; }
    else if (move === 'check') { if (owed > 0) return 'There is a bet to call.'; s.last = 'Check'; }
    else if (move === 'call') { if (owed <= 0) return 'Nothing to call.'; this.#pay(s, owed); s.last = s.chips ? 'Call' : 'All in'; }
    else if (move === 'raise') {
      const most = s.bet + s.chips, to = Number(amount);
      if (!Number.isSafeInteger(to) || to <= this.bet || to > most) return 'That bet is not allowed.';
      if (to < this.bet + this.raise && to !== most) return `Raise to at least ${this.bet + this.raise}.`;
      if (s.acted && owed < this.raise) return 'You can only call here.'; // a short all-in does not reopen the betting
      const full = to - this.bet >= this.raise; if (full) this.raise = to - this.bet;
      this.#pay(s, to - s.bet); this.bet = to; if (full) for (const q of this.players) if (q !== s) q.acted = false;
      s.last = s.chips ? 'Raise' : 'All in';
    } else return 'Unknown move.';
    s.acted = true; this.#advance(i); return '';
  }
  // Called about once a second: slow players are checked or folded, races are respected, the next hand is dealt. True when something changed.
  tick() {
    let changed = false; const t = this.now();
    for (const s of this.players) if (this.raceIn(s.uid) <= 0) { this.stand(s.uid); changed = true; }
    if (this.playing && t >= this.endsAt && this.turn >= 0) { const s = this.seats[this.turn]; this.act(s.uid, s.bet < this.bet ? 'fold' : 'check'); changed = true; }
    if (!this.playing && this.nextAt && t >= this.nextAt) { this.start(); changed = true; }
    else if (this.stage === 'waiting' && !this.nextAt && this.players.filter((s) => this.ready(s)).length >= 2) this.nextAt = t + 1500;
    return changed;
  }
  // What one member may see. Other players' cards appear only at a showdown they reached.
  view(uid) {
    const me = this.seatOf(uid), pot = this.players.reduce((n, s) => n + s.put, 0) + (this.gone || []).reduce((n, g) => n + g.put, 0), t = this.now();
    return { id: this.id, roomKey: this.roomKey, stage: this.stage, hand: this.hand, board: [...this.board], pot: this.stage === 'waiting' ? 0 : pot, bet: this.bet, minRaise: this.bet + this.raise, button: this.button, turn: this.turn, left: this.turn >= 0 ? Math.max(0, this.endsAt - t) : 0, next: this.nextAt ? Math.max(0, this.nextAt - t) : 0, me, result: this.result,
      seats: this.seats.map((s, i) => s && { name: s.name, chips: s.chips, bet: s.bet, in: s.in, folded: s.folded, last: s.last || '', won: s.won, held: s.cards.length, cards: i === me || (this.stage === 'done' && this.result?.shown && s.in && !s.folded) ? [...s.cards] : [] }) };
  }
}

// Turns Worker Two's raceClock (lolnba-race.mjs) into the milliseconds the tables use.
// Not queued: free to play. Racing: leave the table now. Queued but the time is unknown: finish this hand, deal no new one, stay seated.
export function raceInFrom(raceClock) {
  return (uid) => {
    let r; try { r = raceClock.forMember(uid); } catch { return RACE_HOLD_MS; }
    if (r?.state === 'racing') return 0;
    if (Number.isFinite(r?.msToRace)) return r.msToRace;
    // Queued with no start time means another race is still on, so there is time to play. The clock gives a time once theirs is near.
    return r?.state === 'idle' || r?.state === 'queued' ? Infinity : RACE_HOLD_MS;
  };
}

// Up to ten tables of eight. A new one opens when the others are full; an empty one closes. Members can swap when they like.
export class PokerLobby {
  constructor(options = {}) { this.options = options; this.tables = new Map(); }
  tableOf(uid) { return [...this.tables.values()].find((t) => t.seatOf(uid) >= 0) || null; }
  list() { return [...this.tables.values()].map((t) => ({ id: t.id, players: t.players.length, seats: SEATS })); }
  join(uid, name, wanted) {
    if ((this.options.raceIn?.(uid) ?? Infinity) <= RACE_HOLD_MS) return { error: 'Your race is about to start.' };
    const was = this.tableOf(uid); if (was && (!wanted || was.id === wanted)) return { table: was };
    let to = wanted ? this.tables.get(wanted) : [...this.tables.values()].filter((t) => t.players.length < SEATS).sort((a, b) => b.players.length - a.players.length)[0];
    if (wanted && (!to || to.players.length >= SEATS) && wanted !== 'new') return { error: 'That table is full.' };
    if (!to) {
      if (this.tables.size >= TABLES) return { error: 'Every table is full. Try again in a moment.' };
      let id = 1; while (this.tables.has(id)) id++; to = new PokerTable(id, this.options); this.tables.set(id, to);
    }
    if (was) { was.stand(uid); if (!was.players.length) this.tables.delete(was.id); }
    to.sit(uid, name); return { table: to };
  }
  leave(uid) { const t = this.tableOf(uid); if (!t) return; t.stand(uid); if (!t.players.length) this.tables.delete(t.id); }
  tick() { const changed = []; for (const t of [...this.tables.values()]) { if (t.tick()) changed.push(t); if (!t.players.length) this.tables.delete(t.id); } return changed; }
}

// A member's tokens while they are seated. `poker` marks what is on the table, so a site restart in the middle of a hand can give it back.
export function buyIn(saved, seat) {
  const s = refund(saved), have = Math.max(0, Math.floor(Number(s?.tokens) || 0));
  return have < STACK ? { error: `You need ${STACK} tokens to sit down. You have ${have}.`, state: s } : { state: { ...s, tokens: have - STACK, poker: { seat, chips: STACK } } };
}
export const keepStack = (saved, seat, chips) => (saved?.poker?.seat === seat ? { ...saved, poker: { seat, chips } } : null);
export function cashIn(saved, seat, chips) { if (saved?.poker?.seat !== seat) return null; const { poker, ...rest } = saved; return { ...rest, tokens: Math.max(0, Number(rest.tokens) || 0) + chips }; }
export function refund(saved) { return saved?.poker ? cashIn(saved, saved.poker.seat, Math.max(0, Math.floor(Number(saved.poker.chips) || 0))) : saved; }

export const POKER_SOCKET = '/api/lobby-poker/socket';
const AWAY_MS = 30000;
export function createPoker({ verifyMember, name, load, save, locked, origin, tokenKey, raceClock, now = Date.now, deck }) {
  const all = new Set(), held = new Map(), away = new Map(); let server = null, timers = [], count = 0;
  const change = (uid, fn) => locked(tokenKey(uid), async () => { const next = fn(await load(tokenKey(uid))); if (next) await save(tokenKey(uid), next); return next; });
  const put = (uid, fn) => change(uid, fn).catch((e) => console.error('Poker tokens not saved', e?.message)); // the marker stays, so the next visit gives them back
  const lobby = new PokerLobby({ now, ...(deck ? { deck } : {}), raceIn: raceClock ? raceInFrom(raceClock) : () => Infinity,
    onStand(uid, chips) { const seat = held.get(uid); held.delete(uid); away.delete(uid); if (seat) put(uid, (s) => cashIn(s, seat, chips)).then(() => purse(uid)); },
    onHand(players) { for (const p of players) { const seat = held.get(p.uid), chips = p.chips; if (seat) put(p.uid, (s) => keepStack(s, seat, chips)); } } });
  const tell = (p, m) => { if (p.ws.readyState === 1 && p.ws.bufferedAmount < 262144) p.ws.send(JSON.stringify(m)); };
  const mine = (uid) => [...all].filter((p) => p.uid === uid);
  async function purse(uid) { const s = await load(tokenKey(uid)).catch(() => null); for (const p of mine(uid)) tell(p, { t: 'tokens', tokens: Math.max(0, Number(s?.tokens) || 0) }); }
  function show(p) { const table = lobby.tableOf(p.uid); tell(p, table ? { t: 'table', ...table.view(p.uid) } : { t: 'lobby', tables: lobby.list(), buyIn: STACK, canOpen: lobby.tables.size < TABLES }); }
  function refresh(tables = []) { const uids = new Set(tables.flatMap((t) => t.players.map((s) => s.uid))); for (const p of all) if (uids.has(p.uid) || !lobby.tableOf(p.uid)) show(p); }
  async function sit(p, wanted) {
    if (wanted !== undefined && wanted !== 'new' && !Number.isInteger(wanted)) return;
    const was = lobby.tableOf(p.uid); if (was && (!wanted || was.id === wanted)) return show(p);
    const raceIn = lobby.options.raceIn, target = Number.isInteger(wanted) ? lobby.tables.get(wanted) : null;
    if (raceIn(p.uid) <= RACE_HOLD_MS) return tell(p, { t: 'no', error: 'Your race is about to start.' });
    if (Number.isInteger(wanted) && (!target || target.players.length >= SEATS)) return tell(p, { t: 'no', error: 'That table is full.' });
    if (was) lobby.leave(p.uid);
    const seat = `${now()}-${++count}`, got = await locked(tokenKey(p.uid), async () => { const b = buyIn(await load(tokenKey(p.uid)), seat); if (b.state) await save(tokenKey(p.uid), b.state); return b; });
    if (got.error) { tell(p, { t: 'no', error: got.error }); refresh(was ? [was] : []); return purse(p.uid); }
    const who = await name(p.uid), res = p.ws.readyState === 1 && !lobby.tableOf(p.uid) ? lobby.join(p.uid, who, wanted) : { error: 'Please try again.' };
    if (res.error) { await put(p.uid, (s) => cashIn(s, seat, STACK)); tell(p, { t: 'no', error: res.error }); } else held.set(p.uid, seat);
    refresh([was, res.table].filter(Boolean)); await purse(p.uid);
  }
  const queue = (p, fn) => { p.work = (p.work || Promise.resolve()).then(fn).catch(() => tell(p, { t: 'no', error: 'Please try again.' })); };
  function hear(p, raw) {
    const t = now(); if (t - (p.window || 0) > 1000) { p.window = t; p.heard = 0; } if (++p.heard > 20) return p.ws.close(1008, 'Too fast');
    let m; try { m = JSON.parse(String(raw)); } catch { return; } if (!m || typeof m !== 'object') return;
    if (m.t === 'sit') return queue(p, () => sit(p, m.table));
    if (m.t === 'leave') return queue(p, () => { const table = lobby.tableOf(p.uid); lobby.leave(p.uid); refresh(table ? [table] : []); show(p); });
    if (m.t === 'act') { const table = lobby.tableOf(p.uid); if (!table || m.hand !== table.hand) return; const error = table.act(p.uid, m.move, m.amount); if (error) tell(p, { t: 'no', error }); refresh([table]); }
  }
  async function upgrade(req, raw, head) {
    try {
      const site = origin(); if (!site || req.headers.origin !== site) throw { status: 403 };
      const uid = await verifyMember(req); if (!uid) throw { status: 401 };
      if (all.size >= 1000 || mine(uid).length >= 3) throw { status: 429 }; if (raw.destroyed) return;
      server.handleUpgrade(req, raw, head, (ws) => {
        const p = { ws, uid, alive: true, member: () => verifyMember(req) }; all.add(p); away.delete(uid);
        ws.on('error', () => ws.terminate()); ws.on('pong', () => { p.alive = true; }); ws.on('message', (d) => hear(p, d));
        ws.on('close', () => { all.delete(p); if (!mine(uid).length && lobby.tableOf(uid)) away.set(uid, now() + AWAY_MS); }); // a dropped connection keeps the seat for half a minute
        queue(p, async () => { if (!held.has(uid)) await change(uid, (s) => (s?.poker && !held.has(uid) ? refund(s) : null)); show(p); await purse(uid); });
      });
    } catch (e) { if (!raw.destroyed) raw.end(`HTTP/1.1 ${e?.status || 403} Rejected\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); }
  }
  function tick() { const t = now(); for (const [uid, at] of away) if (t >= at) lobby.leave(uid); const changed = lobby.tick(); if (changed.length) refresh(changed); }
  function install(http) {
    if (server) return; server = new WebSocketServer({ noServer: true, maxPayload: 512, perMessageDeflate: false });
    const on = (req, raw, head) => { if (req.url === POKER_SOCKET) upgrade(req, raw, head); }; http.on('upgrade', on);
    const stop = raceClock?.onStart?.(({ uid }) => { const table = lobby.tableOf(uid); if (table) { lobby.leave(uid); refresh([table]); for (const p of mine(uid)) tell(p, { t: 'race' }); } });
    timers = [setInterval(tick, 1000), setInterval(() => { for (const p of [...all]) { if (!p.alive) { p.ws.terminate(); continue; } p.alive = false; p.ws.ping(); queue(p, async () => { if (await p.member() !== p.uid) p.ws.close(4001, 'Sign in again'); }); } }, 20000)]; timers.forEach((x) => x.unref?.());
    http.once('close', () => { timers.forEach(clearInterval); stop?.(); http.off('upgrade', on); for (const p of all) p.ws.terminate(); server.close(); });
  }
  return { install, lobby, matches: (url) => url === POKER_SOCKET };
}
