// The calling server resolves identity, permissions and game room on every
// command. No client-supplied room, role or target account is trusted.
import { randomUUID } from 'node:crypto';
import { cleanText, LINK } from './ladder-court.mjs';

const GUARD = 'games/chat/moderation';
const roomKey = room => 'games/chat/room/' + room;
const DAY = 86400000;
const deny = error => ({ reply: { t: 'notice', error } });
const publicName = name => {
  const n = cleanText(name).slice(0, 32);
  return !n || n.includes('@') || LINK.test(n) ? 'Member' : n;
};

export function createGameChat({ load, save, locked, now = Date.now }) {
  const recent = new Map();
  const guard = async () => await load(GUARD) || { warnings: [], blocks: [], reports: [] };
  const messages = async room => await load(roomKey(room)) || [];
  const blocked = async uid => (await guard()).blocks.some(b => b.uid === uid);

  async function snapshot({ uid, staff }, room) {
    const doc = await guard();
    if (doc.blocks.some(b => b.uid === uid)) return { t: 'blocked' };
    const rows = await messages(room);
    const data = { t:'chat', room, admin:!!staff, messages:rows
      .map(({ id, at, name, text, uid: from }) => ({ id, at, name, text, mine:from === uid })) };
    if (staff) data.review = [...doc.blocks,...doc.reports].map(({ id, at, kind, name, text }) =>
      ({ id, at, kind, name, text }));
    return data;
  }
  function handle(user, room, m) {
    const { uid, staff } = user;
    if (!uid || !room || !m) return Promise.resolve(deny('Unavailable'));
    return locked(GUARD, async () => {
      const at = now(), doc = await guard();
      const name = publicName(user.name);
      if (doc.blocks.some(b => b.uid === uid)) return { reply: {t:'blocked'} };
      if (staff && m.t === 'review') {
        const list = m.action === 'restore' ? doc.blocks : m.action === 'dismiss' ? doc.reports : [];
        const i = list.findIndex(r => r.id === m.id);
        if (i < 0) return {};
        const [event] = list.splice(i, 1);
        if (event.kind !== 'report') {
          recent.delete(event.uid);
          doc.warnings = doc.warnings.filter(w => w.uid !== event.uid);
        }
        await save(GUARD, doc);
        return { changed:true };
      }
      const rows = await messages(room);
      if (m.t === 'say') {
        const text = cleanText(m.text);
        if (!text || LINK.test(text)) return deny('Plain text only');
        if (typeof m.nonce !== 'string' || !/^[a-zA-Z0-9_-]{8,64}$/.test(m.nonce)) return {};
        const key = text.toLowerCase(), id = m.nonce;
        if (recent.size > 500) for (const [who,r] of recent)
          if (at - r.at >= 600000) recent.delete(who);
        const r = recent.get(uid) || { seen:[], sent:[], burst:[], at };
        if (r.seen.includes(id) || rows.some(x => x.uid === uid && x.nonce === id)) return {};
        r.at = at;
        r.seen = [...r.seen.slice(-99), id];
        r.sent = r.sent.filter(t => at - t < 600000);
        r.burst = r.burst.filter(e => at - e.at < 10000);
        recent.set(uid, r);
        doc.warnings = doc.warnings.filter(w => at - w.at < DAY);
        const warning = doc.warnings.find(w => w.uid === uid);
        if (warning && at - warning.at < 10000) return {};
        r.burst.push({ key, at });
        // Count distinct submissions. One double-send, an ordinary rate
        // limit, or a report by somebody else can never trigger removal.
        const spam = r.burst.filter(e => e.key === key).length >= 4 ||
          r.burst.filter(e => at - e.at < 2500).length >= 8;
        if (spam) {
          r.burst = [];
          if (!warning) {
            doc.warnings.push({uid,at});
            await save(GUARD, doc);
            return { reply:{t:'warning'} };
          }
          doc.blocks.push({ uid, name, id:randomUUID(), room, kind:'spam', at, warnedAt:warning.at, text });
          await save(GUARD, doc);
          return { blocked:uid };
        }
        if (at - (r.sent.at(-1) ?? -Infinity) < 1000 || r.sent.length >= 80)
          return deny('Please slow down');
        r.sent.push(at);
        const row = { id:randomUUID(), uid, name, text, nonce:id, at };
        await save(roomKey(room), [...rows.slice(-49), row]);
        return { changed:true };
      }
      const row = rows.find(r => r.id === m.id);
      if (!row) return {};
      if (m.t === 'del' && (staff || row.uid === uid)) {
        await save(roomKey(room), rows.filter(r => r !== row));
        return {changed:true};
      }
      if (m.t === 'report' && row.uid !== uid) {
        if (!doc.reports.some(r => r.id === row.id)) {
          doc.reports = [{...row, room, kind:'report'}, ...doc.reports].slice(0,200);
          await save(GUARD, doc);
        }
        return {reply:{t:'notice',error:'Reported'}, changed:true};
      }
      if (m.t === 'block' && staff && row.uid !== uid && !doc.blocks.some(r => r.uid === row.uid)) {
        doc.blocks.push({ ...row, room, at, kind:'moderator' });
        await save(GUARD, doc);
        return { blocked:row.uid, changed:true };
      }
      return {};
    });
  }
  return { handle, snapshot, blocked };
}
