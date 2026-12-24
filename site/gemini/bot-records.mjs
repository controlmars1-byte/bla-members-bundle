// Turns the site's existing read-only answers into one shared slip shape for both panels.
// One slip counts once, whatever its number of legs. Nothing is guessed: an unknown result is "unavailable".
export const DAY_ZONE = 'Australia/Sydney';
const dayOf = v => {
  if (!v) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(v))) return String(v);
  const t = new Date(v);
  return Number.isNaN(+t) ? null : new Intl.DateTimeFormat('en-CA', { timeZone: DAY_ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(t);
};
const STATUS = { HIT: 'hit', WON: 'hit', WIN: 'hit', MISS: 'miss', LOST: 'miss', LOSS: 'miss', VOID: 'void', PUSH: 'void', PENDING: 'pending' };
export const statusOf = v => STATUS[String(v || '').toUpperCase()] || 'unavailable';
const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const side = v => ({ over: 'Over', under: 'Under' })[String(v || '').toLowerCase()] || '';
const legText = l => {
  const line = String(l.line ?? l.lineNum ?? '').trim(), s = side(l.side);
  return [l.player, /^(over|under)\b/i.test(line) ? '' : s, /^yes$/i.test(line) ? '' : line, l.market].filter(Boolean).join(' ');
};

// GET /api/ladder/official. Guests get { locked: true } with the picks removed by the server.
// A placeholder with no legs is "not published yet", never a pending pick.
export function tiffanyLadder(official) {
  if (!Array.isArray(official?.resultedBets)) throw new Error('Unexpected Ladder answer');
  const slips = [];
  for (const d of official?.resultedBets || []) {
    for (const [i, a] of (d.priorAttempts || []).entries()) {
      slips.push({ id: `t-${d.day}-try-${i}`, kind: 'ladder', step: `Level ${d.day}, earlier try`, date: dayOf(a.date), legs: a.slipLegs?.length ? a.slipLegs.map(legText) : a.legs || [], odds: num(a.odds), status: statusOf(a.result), note: a.declaredNote || '' });
    }
    slips.push({ id: `t-${d.day}`, kind: 'ladder', step: `Level ${d.day}`, date: dayOf(d.date), legs: (d.legs || []).map(legText), odds: num(d.odds), status: statusOf(d.outcome || d.result), note: d.note || '' });
  }
  for (const [i, p] of (official?.pendingPicks || []).entries()) {
    if (p.placeholder || !p.legs?.length) continue;
    slips.push({ id: `t-open-${i}`, kind: 'ladder', step: `Level ${p.day}`, date: dayOf(p.date), legs: p.legs.map(legText), odds: num(p.odds), status: 'pending', note: '' });
  }
  return slips;
}

// GET /api/ladder/personal?mode=member-game (signed in). The site stores only the latest pick, not a history.
export function memberLadder(answer) {
  const p = answer?.run?.pick;
  if (!p) return [];
  return [{ id: `m-ladder-${p.day}`, kind: 'ladder', step: `Level ${p.level}`, date: dayOf(p.day), legs: (p.legs || []).map(legText), odds: num(p.odds), status: statusOf(p.status), coins: num(p.stake), note: '' }];
}

// GET /api/props/picks (signed in). Only auto picks are settled by the site from the official box score.
// Picks a member marks by hand are shown apart and never counted.
export function memberPro(answer) {
  const counted = [], byHand = [];
  for (const p of answer?.picks || []) {
    const legs = p.legs?.length ? p.legs.map(legText) : [legText(p)];
    (p.auto === true ? counted : byHand).push({ id: `m-pro-${p.id}`, kind: 'pro', step: 'Pro Bettor', date: dayOf(p.createdAt), createdAt: p.createdAt, legs, odds: num(p.odds), status: statusOf(p.result || 'PENDING'), coins: num(p.coins), note: '' });
  }
  return { counted, byHand };
}

// What a history list shows: every unresolved pick, plus the 30 newest finished ones. Display only; hit rates use every record.
export const HISTORY_MAX = 30;
export function latest(slips, max = HISTORY_MAX) {
  // Preserve source order when only the day is known; use genuine timestamps when available.
  const time = s => /T/.test(s.createdAt || '') ? Date.parse(s.createdAt) || 0 : 0;
  const byDate = (a, b) => String(b.date || '').localeCompare(String(a.date || '')) || time(b) - time(a);
  const decided = s => s.status === 'hit' || s.status === 'miss' || s.status === 'void';
  const done = slips.filter(decided).sort(byDate), keep = new Set(done.slice(0, max));
  return { rows: slips.filter(s => !decided(s) || keep.has(s)).sort(byDate), finished: done.length, hidden: Math.max(0, done.length - max) };
}

export function tally(slips) {
  const t = { hit: 0, miss: 0, void: 0, pending: 0, unavailable: 0 };
  for (const s of slips) t[s.status] += 1;
  const settled = t.hit + t.miss;
  return { ...t, settled, rate: settled ? t.hit / settled : null };
}
