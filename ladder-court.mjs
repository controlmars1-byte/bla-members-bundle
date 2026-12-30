// One shared court and one private chat for each Ladder Challenge (owner, 28 Dec 2026).
// Everyone in the same ladder sees each other's basketball live, and two balls in the air at once can knock into each other.
// The chat opens for a member after their first passed level in that ladder and shuts when they swap, cash out or miss.
// The site decides both: a browser only says what was shot or typed. Nothing here reads or changes Coins, picks or levels.
import { createHash } from 'node:crypto';
import { WebSocketServer } from 'ws';
import './site/gemini/street-hoop.js';
import './site/gemini/ladder-court.js';
const C = globalThis.CKLadderCourt, H = globalThis.CKStreetHoop;
export const SOCKET = '/api/ladder-court/socket';
export const chatKey = (room) => 'ladder/chat/' + room;
export const REPORTS = 'ladder/chat-reports';
export const COURT_SIZE = 24, KEEP = 200, TEXT = 300;
export const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|au|io|bet|gg|ly|me|co|xyz|app)\b)/i;
const tag = (uid) => createHash('sha256').update('ladder-chat:' + uid).digest('hex').slice(0, 12); // stands in for a member's id
const num = (v, low, high) => (typeof v === 'number' && Number.isFinite(v) && v >= low && v <= high ? v : null);
// Only numbers a real shot can have are passed on to the other players.
export function cleanShot(m, topLevel) {
  const x = num(m.x, -10, 110), y = num(m.y, -10, 80), px = num(m.px, -H.MAX - 0.1, H.MAX + 0.1), py = num(m.py, -H.MAX - 0.1, H.MAX + 0.1), level = num(m.level, 1, Math.max(1, topLevel));
  const deg = num(m.wind?.deg, 0, 360), speed = num(m.wind?.speed, 0, 25), k = num(m.k, 0, 1e9);
  if ([x, y, px, py, level, deg, speed, k].includes(null) || !Number.isInteger(level) || Math.hypot(px, py) > H.MAX + 0.1) return null;
  const o = m.o && typeof m.o === 'object' ? m.o : {}, sx = num(o.step?.x, 0, 100), sy = num(o.step?.y, 0, 60);
  return { k, x, y, px, py, level, wind: { deg, speed }, o: { lit: o.lit === true, glass: o.glass === true, wall: o.wall === true, jackpot: o.jackpot === true, step: sx !== null && sy !== null ? { x: sx, y: sy, half: 3 } : null } };
}
export function cleanText(v) {
  return typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, TEXT) : '';
}

// seat(uid, ladder) -> null, or { room, level, wins, owner, since } for a ladder the member is in right now.
export function createLadderCourt({ verifyMember, seat, name, siteAdmin, load, save, locked, origin, now = Date.now, checkEvery = 20000 }) {
  const rooms = new Map(), all = new Set();
  let server = null, timer = null, count = 0;
  const tell = (p, body) => { if (p.ws.readyState === 1 && p.ws.bufferedAmount < 262144) p.ws.send(JSON.stringify(body)); };
  const peersOf = (id) => rooms.get(id)?.peers || new Set();
  const mates = (p) => [...peersOf(p.room)].filter((q) => q !== p && q.court === p.court && q.playing);
  const cardOf = (p) => ({ t: 'peer', n: p.n, name: p.name, at: p.at, skin: p.skin });
  const chatOf = async (room) => { const d = await load(chatKey(room)); return { seq: d?.seq || 0, messages: d?.messages || [], blocked: d?.blocked || {} }; };
  const messageFor = (p, m, room) => ({ id: m.id, name: m.name, text: m.text, at: m.at, mine: m.uid === p.uid, admin: m.uid === room || m.staff === true });
  const boss = (p) => p.owner || (p.room === 'tiffany_ai' && p.staff); // who runs this chat
  function online(id) { const names = new Set([...peersOf(id)].filter((p) => p.chat).map((p) => p.uid)); for (const p of peersOf(id)) if (p.chat) tell(p, { t: 'online', count: names.size }); }

  async function chatState(p) {
    const doc = await chatOf(p.room), blocked = !!doc.blocked[p.uid] && !boss(p), open = !blocked && (p.wins >= 1 || (p.room === 'tiffany_ai' && p.staff));
    const was = p.chat; p.chat = open; p.since = p.since || 0;
    if (!open) { if (was || blocked) tell(p, { t: 'chat', open: false, blocked }); if (was) online(p.room); return; }
    const out = { t: 'chat', open: true, admin: boss(p), name: p.ladderName, messages: doc.messages.filter((m) => m.at >= p.since).slice(-100).map((m) => messageFor(p, m, p.room)) };
    if (out.admin) out.blocked = Object.entries(doc.blocked).map(([uid, b]) => ({ who: tag(uid), name: b.name }));
    if (p.staff) out.reports = (await load(REPORTS) || []).map(({ id, room, text, name: from }) => ({ id, room: tag(room), text, name: from }));
    tell(p, out); online(p.room);
  }
  function leave(p, why) {
    const r = rooms.get(p.room); if (!r) return;
    const id = p.room, others = mates(p);
    r.peers.delete(p); r.flights = r.flights.filter((f) => f.p !== p); if (!r.peers.size) rooms.delete(id);
    for (const q of others) tell(q, { t: 'gone', n: p.n });
    const talked = p.chat; p.room = null; p.ladder = null; p.chat = false; p.playing = false;
    if (talked) online(id);
    if (why) tell(p, { t: 'out' });
  }
  async function join(p, ladder) {
    const s = await seat(p.uid, ladder), watcher = !s && ladder === 'tiffany_ai' && p.staff;
    if (p.ws.readyState !== 1) return;
    if (p.room) leave(p);
    if (!s && !watcher) { tell(p, { t: 'out' }); return; }
    const room = s ? s.room : 'tiffany_ai';
    Object.assign(p, { ladder, room, level: s?.level || 1, wins: s?.wins || 0, owner: s?.owner === true, since: s?.since || 0, playing: !!s, at: s?.level || 1, skin: 'classic' });
    p.name = await name(p.uid); p.ladderName = await name(room);
    if (p.ws.readyState !== 1 || p.room !== room) return;
    if (!rooms.has(room)) rooms.set(room, { peers: new Set(), flights: [] });
    const r = rooms.get(room), size = new Map(); for (const q of r.peers) if (q.playing) size.set(q.court, (size.get(q.court) || 0) + 1);
    p.court = 0; while ((size.get(p.court) || 0) >= COURT_SIZE) p.court++; // a very busy ladder opens another court
    r.peers.add(p);
    tell(p, { t: 'in', ladder, n: p.n, now: now(), peers: mates(p).filter((q) => q.uid !== p.uid).map(cardOf) });
    if (p.playing) for (const q of mates(p)) if (q.uid !== p.uid) tell(q, cardOf(p));
    await chatState(p);
  }
  // Has anything changed for this member: a new level, a swap, a cash-out or a miss?
  async function check(p) {
    if (await p.member() !== p.uid) { p.ws.close(4001, 'Sign in again'); return; }
    if (!p.ladder) return;
    const ladder = p.ladder, s = await seat(p.uid, ladder);
    if (p.ladder !== ladder) return;
    if (!s) { if (p.playing || !p.staff) leave(p, true); return; }
    if (!p.playing || s.room !== p.room) { await join(p, ladder); return; }
    const changed = s.wins !== p.wins || s.owner !== p.owner || (s.since || 0) !== p.since;
    Object.assign(p, { level: s.level, wins: s.wins, owner: s.owner === true, since: s.since || 0 });
    if (changed) await chatState(p);
  }
  function shoot(p, m) {
    const clock = now(), shot = p.playing && cleanShot(m, p.level);
    if (!shot || clock - (p.shotAt || 0) < 250) return;
    p.shotAt = clock;
    const r = rooms.get(p.room), at = Math.max(clock - 400, Math.min(clock + 50, num(m.at, 0, 1e15) ?? clock));
    let f; try { f = C.flight({ ...shot, at }); } catch { return; }
    for (const q of mates(p)) if (q.uid !== p.uid) tell(q, { t: 'shot', n: p.n, at, ...shot });
    const mine = { p, f, k: shot.k, hit: false };
    r.flights = r.flights.filter((x) => x.f.end > clock);
    let first = null;
    for (const x of r.flights) {
      if (x.hit || x.p.uid === p.uid || x.p.court !== p.court) continue;
      const c = C.clash(mine.f, x.f, clock + 60);
      if (c && (!first || c.time < first.c.time)) first = { c, x };
    }
    r.flights.push(mine);
    if (!first) return;
    mine.hit = first.x.hit = true;
    const body = { t: 'bump', balls: [{ n: p.n, k: mine.k, ...first.c.a }, { n: first.x.p.n, k: first.x.k, ...first.c.b }] };
    for (const q of peersOf(p.room)) if (q.court === p.court) tell(q, body);
  }
  const no = (p, error) => tell(p, { t: 'no', error });
  async function say(p, m) {
    const ladder = p.ladder; await check(p); // the right to write is checked on every message
    if (!p.chat || p.ladder !== ladder) return;
    const text = cleanText(m.text), clock = now(), room = p.room;
    if (!text) return;
    if (LINK.test(text)) return no(p, "Links aren't allowed in the ladder chat.");
    p.said = (p.said || []).filter((t) => clock - t < 600000);
    if (clock - (p.said.at(-1) || 0) < 1000 || p.said.length >= 80) return no(p, 'Too fast. Wait a moment and send it again.');
    p.said.push(clock);
    await locked(chatKey(room), async () => {
      const doc = await chatOf(room);
      if (doc.blocked[p.uid] && !boss(p)) return;
      const msg = { id: doc.seq + 1, uid: p.uid, name: p.name, text, at: clock, ...(p.staff && room === 'tiffany_ai' ? { staff: true } : {}) };
      await save(chatKey(room), { ...doc, seq: msg.id, messages: [...doc.messages, msg].slice(-KEEP) });
      for (const q of peersOf(room)) if (q.chat && msg.at >= q.since) tell(q, { t: 'msg', m: messageFor(q, msg, room) });
    });
  }
  async function moderate(p, m) {
    const ladder = p.ladder; await check(p);
    if (!p.chat || p.ladder !== ladder) return;
    const room = p.room, id = Number(m.id); let again = [];
    if (m.t === 'seen') { // site admin only: a report has been dealt with
      if (!p.staff) return;
      await locked(REPORTS, async () => {
        const list = await load(REPORTS) || [], hit = list.find((r) => r.id === m.id); if (!hit) return;
        if (m.remove === true) await remove(hit.room, hit.message);
        await save(REPORTS, list.filter((r) => r !== hit));
      });
      return chatState(p);
    }
    if (m.t === 'report') {
      const hit = (await chatOf(room)).messages.find((x) => x.id === id && x.at >= p.since); if (!hit || hit.uid === p.uid) return;
      p.reports = (p.reports || 0) + 1; if (p.reports > 20) return no(p, 'Too many reports. Try again later.');
      await locked(REPORTS, async () => {
        const list = await load(REPORTS) || [], key = room + '#' + id;
        if (!list.some((r) => r.id === key)) await save(REPORTS, [{ id: key, room, message: id, uid: hit.uid, name: hit.name, text: hit.text, at: now() }, ...list].slice(0, 100));
      });
      return tell(p, { t: 'ok', text: 'Reported. Thank you.' });
    }
    if (m.t === 'del') {
      const hit = (await chatOf(room)).messages.find((x) => x.id === id);
      if (hit && (hit.uid === p.uid || boss(p))) await remove(room, id);
      return;
    }
    if (!boss(p)) return;
    await locked(chatKey(room), async () => {
      const doc = await chatOf(room), blocked = { ...doc.blocked };
      if (m.t === 'block') {
        const hit = doc.messages.find((x) => x.id === id); if (!hit || hit.uid === p.uid || hit.uid === room) return;
        blocked[hit.uid] = { name: hit.name, at: now() }; again = [hit.uid];
      } else {
        const uid = Object.keys(blocked).find((u) => tag(u) === m.who); if (!uid) return;
        delete blocked[uid]; again = [uid];
      }
      await save(chatKey(room), { ...doc, blocked });
    });
    for (const q of [...peersOf(room)]) if (q === p || again.includes(q.uid)) await chatState(q);
  }
  async function remove(room, id) {
    await locked(chatKey(room), async () => { const doc = await chatOf(room); await save(chatKey(room), { ...doc, messages: doc.messages.filter((m) => m.id !== id) }); });
    for (const q of peersOf(room)) if (q.chat) tell(q, { t: 'del', id });
  }
  // Messages from one browser are handled one after another, so a swap can never be overtaken by a chat line.
  const queue = (p, fn) => { p.work = (p.work || Promise.resolve()).then(fn).catch(() => {}); };
  function hear(p, raw) {
    const clock = now();
    if (clock - (p.window || 0) > 1000) { p.window = clock; p.heard = 0; }
    if (++p.heard > 40) { p.ws.close(1008, 'Too fast'); return; }
    let m; try { m = JSON.parse(String(raw)); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.t === 'ping') return tell(p, { t: 'pong', c: num(m.c, 0, 1e15) || 0, s: clock });
    if (m.t === 'join' && typeof m.ladder === 'string' && m.ladder.length <= 90) return queue(p, () => join(p, m.ladder));
    if (m.t === 'say') return queue(p, () => say(p, m));
    if (['del', 'block', 'unblock', 'report', 'seen'].includes(m.t)) return queue(p, () => moderate(p, m));
    if (!p.room || !p.playing) return;
    if (m.t === 'shot') return shoot(p, m);
    if (m.t === 'pull') { const x = num(m.x, -20, 20), y = num(m.y, -20, 20); if (x !== null && y !== null) for (const q of mates(p)) if (q.uid !== p.uid) tell(q, { t: 'pull', n: p.n, x, y }); return; }
    if (m.t === 'sit') { const at = num(m.at, 1, 10); if (!Number.isInteger(at) || at > Math.max(1, p.level)) return; p.at = at; p.skin = ['black', 'classic', 'green', 'gold'].includes(m.skin) ? m.skin : 'classic'; for (const q of mates(p)) if (q.uid !== p.uid) tell(q, cardOf(p)); }
  }
  async function upgrade(req, raw, head) {
    try {
      const site = origin();
      if (!site || req.headers.origin !== site) throw Object.assign(new Error('BAD_ORIGIN'), { status: 403 });
      const uid = await verifyMember(req);
      if (!uid) throw Object.assign(new Error('SIGN_IN'), { status: 401 });
      if (all.size >= 2000 || [...all].filter((p) => p.uid === uid).length >= 4) throw Object.assign(new Error('BUSY'), { status: 429 });
      const staff = await siteAdmin(req);
      if (raw.destroyed) return;
      server.handleUpgrade(req, raw, head, (ws) => {
        const p = { ws, uid, staff, n: ++count, room: null, ladder: null, alive: true, member: () => verifyMember(req) };
        all.add(p);
        ws.on('error', () => ws.terminate()); ws.on('pong', () => { p.alive = true; });
        ws.on('close', () => { all.delete(p); leave(p); });
        ws.on('message', (data) => hear(p, data));
      });
    } catch (e) { if (!raw.destroyed) raw.end(`HTTP/1.1 ${e?.status || 403} Rejected\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); }
  }
  function install(http) {
    if (server) return;
    server = new WebSocketServer({ noServer: true, maxPayload: 2048, perMessageDeflate: false });
    const on = (req, raw, head) => { if (req.url === SOCKET) upgrade(req, raw, head); else if (http.listenerCount('upgrade') === 1) raw.destroy(); };
    http.on('upgrade', on);
    timer = setInterval(() => { for (const p of [...all]) { if (!p.alive) { p.ws.terminate(); continue; } p.alive = false; p.ws.ping(); queue(p, () => check(p)); } }, checkEvery); timer.unref?.();
    http.once('close', () => { clearInterval(timer); http.off('upgrade', on); for (const p of all) p.ws.terminate(); server.close(); });
  }
  // Called straight after a member changes a ladder, so a swap or cash-out shuts the chat at once.
  const recheck = (uid) => Promise.all([...all].filter((p) => p.uid === uid).map((p) => { queue(p, () => check(p)); return p.work; }));
  return { install, recheck, matches: (url) => url === SOCKET };
}
