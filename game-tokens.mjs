// Straight Shot tokens (owner, 27 Dec 2026). A game-only count with no value: nothing here reads or writes Play Coins.
// The site adds the tokens up itself. A browser only says which shots were made, never how many tokens it has, and the
// same rules the game shows (site/gemini/street-hoop.js) decide what each shot pays. A made-up shot can't be told from a
// real one, so shots are also held to the speed the game can really be played at. That keeps the board fair enough for fun,
// and is the reason tokens must never be worth anything.
import './site/gemini/street-hoop.js';
const H = globalThis.CKStreetHoop;
export const TOKEN_KEY = (uid) => 'ladder/tokens/' + uid;
const KINDS = ['swish', 'roll', 'glass', 'bank', 'wall', 'step', 'chest', 'rebound', 'brick', 'air', 'fence'];
const ONLY = { glass: 'glass', bank: 'glass', wall: 'wall', step: 'trick', chest: 'chest', rebound: 'rebound' }; // kinds that exist in one game only
const BURST = 60, BLITZ_SHOTS = 20;
export const emptyTokens = () => ({ tokens: 0, best: 0, used: {}, cards: [], run: { makes: 0, clean: 0, times: 1 }, game: 1, seat: '', shots: 0, blitz: null, open: false, allow: BURST, at: 0 });
// The ladders a member is in, named the way the game names them: { key, level }.
export function seatsOf(follows, own) {
  const out = (follows || []).filter((f) => f && f.target).map((f) => ({ key: `follow:${f.target}@${f.joinedAt || ''}`, level: Math.max(1, Math.min(10, (Number(f.joinedAtLevel) || 1) + (Number(f.wins) || 0))) }));
  if (own && !own.finished) out.push({ key: `own@${own.entryId || ''}`, level: Math.max(1, Math.min(10, Number(own.level) || 1)) });
  return out;
}
export function playTokens(saved, events, seats, nowMs) {
  const s = { ...emptyTokens(), ...(saved || {}) }; s.used = { ...s.used }; s.run = { ...s.run }; s.cards = [...(s.cards || [])];
  s.allow = Math.min(BURST, s.allow + Math.max(0, nowMs - (s.at || nowMs)) / 1000); s.at = nowMs;
  const today = Math.floor(nowMs / 864e5), kind = () => H.UNLOCKS[s.game - 1][1], here = () => seats.find((x) => x.key === s.seat);
  const spend = (book, mark) => { const first = !(s.used[book] || {})[mark]; if (first) s.used[book] = { ...s.used[book], [mark]: 1 }; return first; };
  for (const e of (Array.isArray(events) ? events : []).slice(0, 80)) {
    if (!Array.isArray(e)) continue;
    const [type, a, b] = e;
    if (type === 'g') { // a game was picked: only one the member's level has unlocked
      const seat = seats.find((x) => x.key === b), top = seat ? seat.level : 1;
      s.seat = seat ? seat.key : ''; s.game = Number.isInteger(a) && a >= 1 && a <= top ? a : 1; s.run = { makes: 0, clean: 0, times: 1 }; s.shots = 0; s.blitz = null; s.open = false;
    } else if (type === 'c') { if (Number.isInteger(a) && a >= 1 && a <= Math.max(0, ...seats.map((x) => x.level)) && !s.cards.includes(a)) s.cards.push(a); }
    else if (type === 'b') { if (kind() === 'blitz' && here()) s.blitz = { left: BLITZ_SHOTS, times: spend(`${s.seat}:${here().level}`, 'b') ? H.BLITZ.times : 1 }; }
    else if (type === 'e') s.blitz = null;
    else if (type === 's' && KINDS.includes(a)) {
      if (s.allow < 1) continue;
      s.allow -= 1;
      const id = kind(), seat = here();
      if (s.game > (seat ? seat.level : 1)) continue; // the ladder has ended or moved since the game was picked
      if ((ONLY[a] && ONLY[a] !== id) || (a === 'chest' && !s.open)) continue;
      let fixed = 0; const n = s.shots; s.shots += 1;
      if (id === 'blitz' && s.blitz) { if (s.blitz.left > 0) { s.blitz.left -= 1; fixed = s.blitz.times; } else s.blitz = null; }
      else if (id === 'trick' && spend(`${s.seat}:${seat.level}`, 't')) fixed = H.TRICK.times;
      else if (id === 'ghost') { const day = Number.isInteger(b) && Math.abs(b - today) <= 1 ? b : today; if (spend('day:' + day, 'g')) fixed = H.GHOST.times; }
      else if (id === 'money') { if (spend(`${s.seat}:${seat.level}`, 'm')) fixed = H.MONEY.times; else if (n % H.MONEY.every === H.MONEY.every - 1) fixed = H.MONEY.later; }
      if (H.NEED[id] && H.TOKENS[a] && !H.NEED[id][0].includes(a)) continue;
      const after = H.count({ ...s.run, tokens: s.tokens, best: s.best }, a, { fire: id === 'fire', fixed: fixed > 1 ? fixed : 0 });
      s.tokens = after.tokens; s.best = after.best; s.run = { makes: after.makes, clean: after.clean, times: after.times };
      s.open = id === 'chest' && a !== 'chest' ? !!H.TOKENS[a] || s.open : false;
    }
  }
  s.used = Object.fromEntries(Object.entries(s.used).slice(-40)); s.cards = s.cards.slice(-10); s.allow = Math.round(s.allow * 100) / 100;
  return s;
}
export const mineOf = (s) => ({ tokens: s?.tokens || 0, best: s?.best || 0, used: s?.used || {}, cards: s?.cards || [] });
export const rankTokens = (rows) => rows.filter((r) => r.tokens > 0).sort((a, b) => b.tokens - a.tokens || b.best - a.best || String(a.name).localeCompare(b.name)).map((r, i) => ({ ...r, rank: i + 1 }));

// Profile basketball spins (owner, 29 Dec 2026). Game-only tokens: nothing here reads or writes Play Coins.
// Small ball: 10 hits in a row on settled bets (up to 1,000). A level passed in a ladder, or the first spin of the day, also spins it (up to 100).
// Big ball: finishing Level 10 of a ladder (up to 10,000).
// How the prize is worked out stays on the site: the browser only sends the swipe, and no answer or page says what a swipe is worth.
export const SPIN_SINCE = Date.parse('2026-12-28T16:00:00Z');
export const SPIN_MAX = { big: 10000, ten: 1000, level: 100, daily: 100 };
const CARRY = 10, IN_A_ROW = 10, whole = (v) => Math.max(0, Math.floor(Number(v) || 0));
const emptySpin = () => ({ v: 2, big: 0, ten: 0, level: 0, lastDailyDay: null, follows: {}, lastLog: '', lastTen: null, totalSpinTokens: 0, lastWin: null });
// Spins not yet used under the first version of the balls come across as level spins, so nobody loses them all.
function carried(old, before) {
  const sp = { ...emptySpin(), lastDailyDay: old?.lastDailyDay ?? null, totalSpinTokens: whole(old?.totalSpinTokens), lastWin: old?.lastWin || null };
  const hits = Math.max(whole(old?.peakHits), whole(before?.hits)) - whole(old?.hitSpinsUsed);
  const ups = Math.max(whole(old?.peakLevelUps), whole(before?.levelUps)) + whole(old?.streakBigGranted) - whole(old?.levelSpinsUsed);
  sp.level = Math.min(CARRY, Math.max(0, hits) + Math.max(0, ups));
  return sp;
}
// facts: bets [{ id, hit, at }] settled bets, log [{ postedAt, tipUTC, level, status }] their own ladder, follows [{ key, joinedAt, joined, wins, base }].
export function earnSpins(saved, facts = {}) {
  const s = { ...emptyTokens(), ...(saved || {}) }, ms = (v) => Date.parse(v) || 0;
  const bets = (facts.bets || []).filter((b) => ms(b.at)), log = facts.log || [], follows = facts.follows || [], old = (f) => ms(f.joinedAt) < SPIN_SINCE;
  const sp = s.spin?.v === 2 ? { ...emptySpin(), ...s.spin, follows: { ...s.spin.follows } } : carried(s.spin, {
    hits: bets.filter((b) => b.hit && ms(b.at) < SPIN_SINCE).length,
    levelUps: log.filter((x) => x.status === 'HIT' && ms(x.tipUTC) < SPIN_SINCE).length + follows.filter(old).reduce((n, f) => n + whole(f.wins), 0),
  });
  const passed = (level) => { if (level === 10) sp.big += 1; else if (level < 10) sp.level += 1; };
  for (const f of follows) {
    const seen = sp.follows[f.key] ?? (old(f) ? whole(f.wins) : whole(f.base)), now = Math.max(seen, whole(f.wins));
    for (let w = seen + 1; w <= now; w++) passed((whole(f.joined) || 1) + w - 1);
    delete sp.follows[f.key]; sp.follows[f.key] = now;
  }
  sp.follows = Object.fromEntries(Object.entries(sp.follows).slice(-30));
  for (const x of log) if (x.status === 'HIT' && ms(x.tipUTC) >= SPIN_SINCE && String(x.postedAt) > sp.lastLog) passed(whole(x.level) || 1);
  sp.lastLog = log.reduce((m, x) => ms(x.tipUTC) >= SPIN_SINCE && String(x.postedAt) > m ? String(x.postedAt) : m, sp.lastLog);
  // A run is counted from the hit after the last one that paid, so a long run pays again at 20, 30 and so on.
  const sorted = [...bets].sort((a, b) => ms(a.at) - ms(b.at) || String(a.id).localeCompare(String(b.id)));
  const from = sp.lastTen ? sorted.findIndex((b) => String(b.id) === sp.lastTen.id) : -1;
  let run = 0;
  for (const b of from >= 0 ? sorted.slice(from + 1) : sorted.filter((x) => !sp.lastTen || ms(x.at) > ms(sp.lastTen.at))) {
    run = b.hit ? run + 1 : 0;
    if (run === IN_A_ROW) { run = 0; if (ms(b.at) >= SPIN_SINCE) { sp.ten += 1; sp.lastTen = { id: String(b.id), at: b.at }; } }
  }
  s.spin = sp;
  return s;
}
const nextSmall = (sp, today) => sp.ten > 0 ? 'ten' : sp.level > 0 ? 'level' : sp.lastDailyDay !== today ? 'daily' : null;
export function spinView(s, nowMs = Date.now()) {
  const sp = { ...emptySpin(), ...(s?.spin || {}) }, today = Math.floor(nowMs / 864e5), next = nextSmall(sp, today);
  return { tokens: whole(s?.tokens), small: { ready: sp.ten + sp.level + (sp.lastDailyDay !== today ? 1 : 0), max: SPIN_MAX[next || 'ten'] }, big: { ready: sp.big, max: SPIN_MAX.big } };
}
// How hard the ball was really swiped, 0 to 1. d: straight distance, path: distance the finger moved, ms: time. No swipe (the button, a keyboard) is a usual spin.
const USUAL = 0.45, HARD = 0.8;
export function swipeForce(f, mouse) {
  if (!f || typeof f !== 'object') return USUAL;
  const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0), d = n(f.d), ms = n(f.ms), path = Math.max(d, n(f.path));
  if (d < 12 || d > 3000 || ms < 16 || ms > 2000) return 0;
  return Math.pow(Math.min(1, d / ms / (mouse === true ? 7 : 4)), 0.7) * (d / path) ** 2 * Math.min(1, d / 70);
}
// The share of the top prize. rare is true only when the site has given out one of its few top spins for the week.
export function spinShare(force, roll, rare) {
  if (rare) return 0.9 + 0.1 * roll();
  const p = Math.max(0, Math.min(1, force)), base = p < USUAL ? 0.3 + 0.2 * (p / USUAL) : p < HARD ? 0.5 + 0.2 * ((p - USUAL) / (HARD - USUAL)) : 0.8;
  const lucky = base < 0.7 && p >= 0.25 && roll() >= 0.85;
  return Math.max(0.28, Math.min(0.82, (lucky ? 0.7 : base) + (roll() - 0.5) * 0.04));
}
export async function claimSpin(s, which, force, nowMs = Date.now(), roll = Math.random, rareLeft = async () => false) {
  const sp = { ...s.spin }, today = Math.floor(nowMs / 864e5), kind = which === 'big' ? (sp.big > 0 ? 'big' : null) : nextSmall(sp, today);
  if (!kind) return { ok: false, error: which === 'big' ? 'Finish Level 10 of a ladder to unlock the big ball.' : 'No spins ready. Get 10 hits in a row or pass a ladder level to unlock one.' };
  if (kind === 'daily') sp.lastDailyDay = today; else sp[kind] -= 1;
  const rare = force >= HARD && roll() < 0.05 && await rareLeft(), won = Math.round(SPIN_MAX[kind] * spinShare(force, roll, rare));
  sp.totalSpinTokens += won; sp.lastWin = { ball: which, kind, tokens: won, at: nowMs };
  return { ok: true, won, state: { ...s, tokens: whole(s.tokens) + won, spin: sp } };
}
