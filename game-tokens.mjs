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
