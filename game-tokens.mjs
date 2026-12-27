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

// Profile Card 3D Basketball Token Spins: game-only tokens (zero Play Coins).
// Small ball unlocks once every UTC day + 1 bonus spin per winning bet hit.
// Big Crown ball unlocks on every Ladder Challenge level-up + 1 bonus spin per 7-day daily spin streak, and always pays higher tokens.
const emptySpin = () => ({ lastDailyDay: null, streak: 0, hitSpinsUsed: 0, levelSpinsUsed: 0, streakBigGranted: 0, peakHits: 0, peakLevelUps: 0, totalSpinTokens: 0, lastWin: null });
const streakMultiplier = (streak) => (streak >= 5 ? 2 : streak >= 3 ? 1.5 : 1);
function normalizeSpin(saved, ctx) {
  const sp = { ...emptySpin(), ...(saved?.spin || {}) };
  const hits = Math.max(0, Math.floor(Number(ctx?.hits) || 0));
  const levelUps = Math.max(0, Math.floor(Number(ctx?.levelUps) || 0));
  sp.peakHits = Math.max(Math.max(0, Math.floor(Number(sp.peakHits) || 0)), hits);
  sp.peakLevelUps = Math.max(Math.max(0, Math.floor(Number(sp.peakLevelUps) || 0)), levelUps);
  sp.hitSpinsUsed = Math.max(0, Math.floor(Number(sp.hitSpinsUsed) || 0));
  sp.levelSpinsUsed = Math.max(0, Math.floor(Number(sp.levelSpinsUsed) || 0));
  sp.streakBigGranted = Math.max(0, Math.floor(Number(sp.streakBigGranted) || 0));
  sp.streak = Math.max(0, Math.floor(Number(sp.streak) || 0));
  sp.totalSpinTokens = Math.max(0, Math.floor(Number(sp.totalSpinTokens) || 0));
  return sp;
}
export function profileSpinView(saved, ctx, nowMs = Date.now()) {
  const sp = normalizeSpin(saved, ctx);
  const today = Math.floor(nowMs / 864e5);
  const activeStreak = sp.lastDailyDay === today || sp.lastDailyDay === today - 1 ? sp.streak : 0;
  const dailyReady = sp.lastDailyDay !== today;
  const hitBonus = Math.max(0, sp.peakHits - sp.hitSpinsUsed);
  const bigTotal = sp.peakLevelUps + sp.streakBigGranted;
  const bigReady = Math.max(0, bigTotal - sp.levelSpinsUsed);
  const level = Math.max(1, Math.min(10, Math.floor(Number(ctx?.level) || 1)));
  const bigMin = 150 + (level - 1) * 20;
  const nextDailyMs = Math.max(0, (today + 1) * 864e5 - nowMs);
  return {
    tokens: Math.max(0, Math.floor(Number(saved?.tokens) || 0)),
    streak: activeStreak,
    streakMult: streakMultiplier(activeStreak),
    nextStreakBigIn: 7 - (activeStreak % 7),
    totalSpinTokens: sp.totalSpinTokens,
    lastWin: sp.lastWin || null,
    small: { ready: (dailyReady ? 1 : 0) + hitBonus, dailyReady, hitBonus, min: 15, max: 75, lucky: 150, nextDailyMs },
    big: { ready: bigReady, levelUps: sp.peakLevelUps, streakBonus: sp.streakBigGranted, min: bigMin, max: 500, jackpot: 1000 },
  };
}
export function claimProfileSpin(saved, ctx, which, nowMs = Date.now(), roll = Math.random) {
  if (which !== 'small' && which !== 'big') return { ok: false, error: 'Choose small or big basketball.' };
  const s = { ...emptyTokens(), ...(saved || {}) };
  s.used = { ...(s.used || {}) }; s.run = { ...(s.run || { makes: 0, clean: 0, times: 1 }) }; s.cards = [...(s.cards || [])];
  const sp = normalizeSpin(s, ctx);
  const today = Math.floor(nowMs / 864e5);
  const dailyReady = sp.lastDailyDay !== today;
  const hitBonus = Math.max(0, sp.peakHits - sp.hitSpinsUsed);
  const bigReady = Math.max(0, sp.peakLevelUps + sp.streakBigGranted - sp.levelSpinsUsed);
  const r1 = Math.max(0, Math.min(0.999999, Number(roll()) || 0));
  const r2 = Math.max(0, Math.min(0.999999, Number(roll()) || 0));
  let won = 0, jackpot = false, mult = 1, unlockedBigFromStreak = false;
  if (which === 'small') {
    if (!dailyReady && hitBonus <= 0) return { ok: false, error: 'No small ball spins ready right now. Come back tomorrow or hit a bet to unlock one!' };
    if (dailyReady) {
      sp.streak = sp.lastDailyDay === today - 1 ? sp.streak + 1 : 1;
      sp.lastDailyDay = today;
      if (sp.streak % 7 === 0) { sp.streakBigGranted += 1; unlockedBigFromStreak = true; }
    } else {
      sp.hitSpinsUsed += 1;
    }
    const curStreak = sp.lastDailyDay === today || sp.lastDailyDay === today - 1 ? sp.streak : 0;
    mult = streakMultiplier(curStreak);
    const lucky = r1 >= 0.92;
    const base = lucky ? 150 : 15 + Math.floor(r2 * 61); // 15..75 base, or 150 lucky pop
    won = Math.round(base * mult);
    jackpot = lucky;
  } else {
    if (bigReady <= 0) return { ok: false, error: 'Level up on the Ladder Challenge or hit a 7-day spin streak to unlock the Mega Crown Ball!' };
    sp.levelSpinsUsed += 1;
    const level = Math.max(1, Math.min(10, Math.floor(Number(ctx?.level) || 1)));
    const floor = 150 + (level - 1) * 20; // 150 at L1 up to 330 at L10
    const isJackpot = r1 >= 0.90;
    won = isJackpot ? 1000 : floor + Math.floor(r2 * (500 - floor + 1)); // 150..500 or 1000 jackpot
    jackpot = isJackpot;
  }
  s.tokens = Math.max(0, Math.floor(Number(s.tokens) || 0)) + won;
  sp.totalSpinTokens += won;
  sp.lastWin = { ball: which, tokens: won, jackpot, mult, streak: sp.streak, unlockedBigFromStreak, at: nowMs };
  s.spin = sp;
  return { ok: true, state: s, won, jackpot, mult, streak: sp.streak, unlockedBigFromStreak, view: profileSpinView(s, ctx, nowMs) };
}
