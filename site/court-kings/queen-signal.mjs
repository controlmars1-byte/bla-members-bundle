// Research & verified BallDontLie ~30%-reduced alternate Over line selector for Queen Alt Lines.
import { evaluateTopGroupQualification } from './top-group.mjs?v=consolidated-9';

import { normalizeCkMarket } from './scoring.mjs';

const fieldsByMarket = new Map([
  ['pts', ['PTS']], ['reb', ['REB']], ['ast', ['AST']], ['ra', ['REB', 'AST']],
  ['pa', ['PTS', 'AST']], ['pr', ['PTS', 'REB']], ['pra', ['PTS', 'REB', 'AST']],
]);

const esc = val =>
  String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/**
 * Given a prop's opening/main Over line and verified posted Over alt-line candidates (e.g. from BALLDONTLIE),
 * returns the single posted alternate Over line (< mainLine) closest to a 30% reduction (0.70 * mainLine),
 * preserving its verified sportsbook odds. Never fabricates unposted lines or odds.
 */
export function findClosestQueenAltLine(mainLine, candidates = []) {
  const base = Number(mainLine);
  if (!Number.isFinite(base) || base <= 0 || !Array.isArray(candidates) || !candidates.length) return null;
  const targetLine = Number((base * 0.7).toFixed(3));
  const byLine = new Map();
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'object') continue;
    if (raw.side && String(raw.side).toLowerCase() !== 'over') continue;
    const line = Math.round(Number(raw.line) * 10) / 10;
    const dec = Number(raw.decimalOdds);
    if (!Number.isFinite(line) || line <= 0 || line >= base - 1e-9) continue;
    if (!Number.isFinite(dec) || dec <= 1.001 || dec > 1000) continue;
    const prev = byLine.get(line);
    if (!prev || dec > prev.decimalOdds) {
      byLine.set(line, {
        line,
        decimalOdds: Math.round(dec * 100) / 100,
        americanOdds: raw.americanOdds || null,
        bookmaker: raw.bookmaker || null,
        source: raw.source || 'BALLDONTLIE',
      });
    }
  }
  if (!byLine.size) return null;
  const sorted = [...byLine.values()].sort((a, b) => {
    const da = Math.abs(a.line - targetLine);
    const db = Math.abs(b.line - targetLine);
    if (Math.abs(da - db) > 1e-9) return da - db;
    return a.line - b.line || b.decimalOdds - a.decimalOdds;
  });
  const best = sorted[0];
  return {
    line: best.line,
    targetLine,
    reductionPct: Math.round(((base - best.line) / base) * 1000) / 10,
    decimalOdds: best.decimalOdds,
    americanOdds: best.americanOdds,
    bookmaker: best.bookmaker,
    source: best.source,
  };
}

// Rank the whole eligible league first. A low-minute top-50 player still occupies a rank.
export function queenLeaders(stats) {
  const leaders = new Map();
  if (stats?.status !== 'fresh' || !Array.isArray(stats.players)) return leaders;
  for (const [market, fields] of fieldsByMarket) {
    const ranked = [];
    for (const p of stats.players) {
      if (!Number.isSafeInteger(p?.id) || p.id <= 0 || !Number.isInteger(p.GP) || p.GP < 20 ||
          !fields.every(f => Number.isFinite(p[f]) && p[f] >= 0)) continue;
      ranked.push({ id: p.id, total: fields.reduce((sum, f) => sum + p[f], 0), gp: p.GP });
    }
    ranked.sort((a, b) => b.total * a.gp - a.total * b.gp || a.id - b.id);
    leaders.set(market, new Set(ranked.slice(0, 50).map(r => r.id)));
  }
  return leaders;
}

export function queenPicks(rows, {stats, postedRows = rows, includePace = true, slateStale = false, nowMs = Date.now(), requireAltLine = false} = {}) {
  if (!includePace || slateStale || stats?.status !== 'fresh' || !Array.isArray(rows)) return [];
  const leaders = queenLeaders(stats);
  const posted = new Map((Array.isArray(postedRows) ? postedRows : []).map(r => [r?.id, r]));
  return rows.filter(r => {
    const original = posted.get(r?.id);
    // General board scoring has legacy defaults to points/over. Don't inherit those for Queen.
    if (!original || original.side !== 'over' || normalizeCkMarket(original.market) !== r.market ||
        original.line == null || Number(original.line) !== r.line) return false;
    const tip = Date.parse(r?.tipISO);
    if (!r?.id || (r.gameState && r.gameState !== 'pre') || !Number.isFinite(tip) || tip <= nowMs ||
        r.side !== 'over' || !Number.isFinite(r.line) || r.line <= 0 || r.oddsStale === true ||
        !leaders.get(r.market)?.has(r.nbaStats?.nbaPlayerId) ||
        !Number.isFinite(r.nbaStats?.seasonMpg) || r.nbaStats.seasonMpg < 30) return false;
    if (requireAltLine && !(r.queenAltLine && Number.isFinite(r.queenAltLine.line))) return false;
    const q = evaluateTopGroupQualification(r, {includePace, slateStale});
    return q.qualifies && q.paceGreen;
  });
}

export function queenResearchLabel(row) {
  if (row?.side !== 'over' || !Number.isFinite(row.line) || row.line <= 0) return '';
  const alt = row.queenAltLine;
  if (alt && Number.isFinite(alt.line) && alt.line > 0 && alt.line < row.line) {
    const price = alt.americanOdds
      ? `${alt.americanOdds}${Number.isFinite(alt.decimalOdds) ? ' (' + alt.decimalOdds.toFixed(2) + ')' : ''}`
      : Number.isFinite(alt.decimalOdds)
        ? alt.decimalOdds.toFixed(2)
        : '';
    return `<small class="cks-queen-research">Queen Alt Line (~${esc(alt.reductionPct)}% less): Over ${esc(alt.line)}${price ? ' · ' + esc(price) : ''}${alt.bookmaker ? ' · ' + esc(alt.bookmaker) : ''}</small>`;
  }
  const threshold = Number((row.line * 0.7).toFixed(3));
  return '<small class="cks-queen-research">Queen research only · 30% lower: Over ' + threshold + ' (not a posted line)</small>';
}

export const QUEEN_CROWN = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="19" height="19"><g fill="#e2e8f0" stroke="#8995ab" stroke-width="1.1" stroke-linejoin="round"><path d="M3 7q3 6 5 2l4-6 4 6q2 4 5-2l-2.5 10h-13z"/><rect x="5" y="18" width="14" height="3" rx="1.5"/><circle cx="3" cy="7" r="1.6"/><circle cx="12" cy="3" r="1.6"/><circle cx="21" cy="7" r="1.6"/></g><path fill="#7c3aed" d="m12 9 2.6 3.2-2.6 3.2-2.6-3.2z"/></svg>';
