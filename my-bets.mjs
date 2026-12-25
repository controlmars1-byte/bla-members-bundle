// My Bets, Copy Bets and Results for one member (owner, 26 Dec 2026). Read only: it shapes saved bets into rows.
// Nothing here prices, settles or invents a bet. A missing price or stake stays null and the page shows a dash.
const cap = (s) => { const t = String(s || ''); return t ? t[0].toUpperCase() + t.slice(1) : ''; };
const RESULT = { WON: 'HIT', HIT: 'HIT', LOST: 'MISS', MISS: 'MISS', VOID: 'VOID' };
const statusOf = (r) => RESULT[String(r || '').toUpperCase()] || 'PENDING';
const n2 = (n) => n === null || n === undefined || n === '' || !Number.isFinite(Number(n)) ? null : Math.round(Number(n) * 100) / 100;

export function legText(l, names = {}) {
  if (typeof l === 'string') return { player: l, pick: '' };
  const market = names[l.market] || l.market || '';
  const num = l.lineNum ?? l.line, plain = typeof num === 'number' || /^\d+(\.\d+)?$/.test(String(num ?? ''));
  const line = plain ? `${cap(l.side || 'over')} ${num}` : String(num ?? '');
  return { player: l.player || '', pick: [line, market].filter(Boolean).join(' ') };
}
const row = (x) => ({ pnl: null, level: null, who: null, unit: 'Coins', ...x, odds: n2(x.odds), stake: n2(x.stake), status: statusOf(x.status) });

// Single and two-leg Pro Bettor slips on the Coins ledger.
export const slipRow = (s, names) => row({ id: s.id, type: s.legs.length > 1 ? 'Parlay' : 'Single', legs: s.legs.map((l) => legText(l, names)), odds: s.odds, stake: s.stakeC / 100, status: s.status, at: s.settledAt || s.createdAt, ...(s.settlement && s.settlement.source === 'cancelled' ? { cancelled: true } : {}), pnl: s.status === 'won' || s.status === 'lost' ? n2(((s.payoutC || 0) - s.stakeC) / 100) : null });
// Pro Bettor picks from before the Coins ledger, counted in units.
export const handRow = (p, names) => row({ id: p.id, type: p.kind === 'parlay' ? 'Parlay' : 'Single', legs: (p.legs && p.legs.length ? p.legs : [p]).map((l) => legText(l, names)), odds: p.odds, stake: p.units, unit: 'units', status: p.result, at: p.settledAt || p.createdAt, ...(p.cancelled ? { cancelled: true } : {}) });
// Bets a member typed in by hand.
export const entryRow = (e) => row({ id: e.trackId, type: (e.legs || []).length > 1 ? 'Parlay' : 'Single', legs: (e.legs && e.legs.length ? e.legs : [e.label || 'My bet']).map((l) => legText(l)), odds: e.odds, stake: e.stake, unit: '', status: e.result, at: e.settledAt || e.date, pnl: n2(e.pnl), manual: true });
// The member's own ladder: the pick waiting now, and every result the site has recorded.
export function ownLadderRows(run, log, names) {
  const out = [], pick = run && run.pick;
  for (const r of log || []) {
    const legs = r.legs || (pick && pick.postedAt === r.postedAt ? pick.legs : null);
    out.push(row({ id: 'own-' + r.postedAt, type: 'Ladder', level: r.level, legs: legs ? legs.map((l) => legText(l, names)) : [], odds: r.pickOdds ?? r.odds ?? (pick && pick.postedAt === r.postedAt ? pick.odds : null), stake: r.stake ?? null, status: r.status, at: r.tipUTC }));
  }
  if (pick && pick.status === 'PENDING' && !run.finished) out.push(row({ id: 'own-' + pick.postedAt, type: 'Ladder', level: pick.level, legs: pick.legs.map((l) => legText(l, names)), odds: pick.odds, stake: pick.stake, status: 'PENDING', at: pick.postedAt }));
  return out;
}
// A ladder the member copies: only picks that count for them, by the same rule their Coins use.
export function copyRows(follow, { days = [], pendingSlot = null, run = null, log = [] }, names) {
  const since = Date.parse(follow.since || follow.joinedAt || follow.updatedAt || '') || 0;
  const base = { type: 'Copy', who: follow.targetName || 'Member', stake: null }, key = `${follow.target}-${follow.joinedAt || ''}`, out = [];
  if (follow.target === 'tiffany_ai') {
    const from = Number(follow.fromDay) || 0, first = from || Number(follow.joinedAtLevel) || 1;
    const seen = new Set(), add = (d) => {
      const day = Number(d.day) || 0, ms = Date.parse(d.date || '') || 0;
      if (d.placeholder || day < first || seen.has(day) || (!from && since && ms && ms < since)) return;
      const legs = d.legs && d.legs.length ? d.legs : d.slipLegs && d.slipLegs.length ? d.slipLegs : d.labels || [];
      if (!legs.length) return;
      seen.add(day);
      out.push(row({ ...base, id: `copy-${key}-${day}`, level: day, legs: legs.map((l) => legText(l, names)), odds: d.odds, status: d.outcome || d.result, at: d.date }));
    };
    for (const d of days) add(d);
    if (pendingSlot) add(pendingSlot);
    return out;
  }
  for (const r of ownLadderRows(run, (log || []).filter((x) => Date.parse(x.tipUTC) > since), names)) {
    if (r.status === 'PENDING' && !run.pick.legs.every((l) => Date.parse(l.tipUTC) > since)) continue;
    out.push({ ...r, ...base, id: `copy-${key}-${r.id}` });
  }
  return out;
}
export function groupBets({ mine = [], copy = [] }) {
  const newest = (a, b) => (Date.parse(b.at) || 0) - (Date.parse(a.at) || 0), open = (r) => r.status === 'PENDING';
  const seen = new Set(), done = [...mine, ...copy].filter((r) => !open(r) && !seen.has(r.id) && seen.add(r.id)).sort(newest);
  return { mine: mine.filter(open).sort(newest), copy: copy.filter(open).sort(newest), done: done.slice(0, 100), doneTotal: done.length };
}
