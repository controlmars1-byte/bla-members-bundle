// Verified-only auto-settlement for the Ladder Challenge.
// Reuses the same official ESPN box-score resolver already trusted by the
// Court Kings postgame audit (resolveOfficialFinalsForDate). Never guesses:
// a day settles only when every leg's market is one we know how to grade
// AND the game is an official final with a parsed box score for that player.
// Anything else returns { settled: false } and the day stays PENDING.
import { resolveOfficialFinalsForDate } from './court-kings/scorecard-server.mjs';

// Markets we can grade from a parsed ESPN player box line. Anything not
// listed here (Double-double, 2PM, AR, made two-pointers, ...) is left to a
// human, exactly as the "never invent" design already requires.
const STAT_GETTERS = {
  points: (b) => b.pts,
  rebounds: (b) => b.reb,
  assists: (b) => b.ast,
  'points + rebounds + assists': (b) => (b.pts ?? null) + (b.reb ?? null) + (b.ast ?? null),
};

function normMarket(market) {
  return String(market || '').trim().toLowerCase();
}

function parseGameTeams(game) {
  const m = /^([A-Z]{2,4})\s*(?:@|vs\.?|v)\s*([A-Z]{2,4})$/i.exec(String(game || '').trim());
  if (!m) return null;
  return { away: m[1].toUpperCase(), home: m[2].toUpperCase() };
}

function cleanKey(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Grades one ladder day against the official box score. Returns either
// { settled: false, reason } or { settled: true, result, statResult, actual, verifiedAt, source, legResults }.
// `day` is a CK_OFFICIAL_LADDER day entry (slipLegs + game + date).
export async function ckLadderAutoSettleDay(day, { fetchImpl = globalThis.fetch, nowMs = Date.now() } = {}) {
  if (!day || !day.date || !day.game) return { settled: false, reason: 'missing day/date/game' };
  const legs = Array.isArray(day.slipLegs) && day.slipLegs.length ? day.slipLegs : null;
  if (!legs) return { settled: false, reason: 'no single-market slip legs on this day (manual review required)' };

  const teams = parseGameTeams(day.game);
  if (!teams) return { settled: false, reason: `could not parse teams from game "${day.game}"` };
  const gameKey = `${teams.away}-${teams.home}`;

  const finals = await resolveOfficialFinalsForDate(day.date, { fetchImpl, nowMs });
  const rec = finals.get(gameKey);
  if (!rec) return { settled: false, reason: `no scoreboard entry for ${gameKey} on ${day.date}` };
  if (rec.voidedGame) return { settled: false, reason: 'game postponed/canceled' };
  if (!rec.officialFinal) return { settled: false, reason: `game not yet an official final (${rec.finalScoreLabel || 'in progress'})` };

  const legResults = [];
  for (const leg of legs) {
    const market = normMarket(leg.market);
    const getter = STAT_GETTERS[market];
    if (!getter) return { settled: false, reason: `market "${leg.market}" not supported by auto-settle (manual review required)` };
    const box = rec.playersByKey.get(cleanKey(leg.player));
    if (!box) return { settled: false, reason: `no verified box line for ${leg.player} (manual review required)` };
    const actual = getter(box);
    if (!Number.isFinite(actual)) return { settled: false, reason: `incomplete box stats for ${leg.player}` };
    const lineNum = Number(leg.lineNum);
    const side = String(leg.side || 'over').toLowerCase();
    const hit = side === 'under' ? actual < lineNum : actual > lineNum;
    legResults.push({ player: leg.player, market: leg.market, line: leg.line, actual, hit });
  }

  const allHit = legResults.every((r) => r.hit);
  const note = legResults
    .map((r) => `${r.player} ${r.actual} (${r.line} target)`)
    .join(', ');
  return {
    settled: true,
    result: allHit ? 'WON' : 'LOST',
    statResult: allHit ? 'HIT' : 'MISS',
    legResults,
    verifiedAt: new Date(nowMs).toISOString(),
    source: 'espn-boxscore',
    note: `${note}. Confirmed ${allHit ? 'HIT' : 'MISS'} (auto-settled from the official box score).`,
  };
}
