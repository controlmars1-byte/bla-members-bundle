// Research-only display. Never substitute this threshold for the posted line or price.
import { evaluateTopGroupQualification } from './top-group.mjs?v=consolidated-8';

import { normalizeCkMarket } from './scoring.mjs';

const fieldsByMarket = new Map([
  ['pts', ['PTS']], ['reb', ['REB']], ['ast', ['AST']], ['ra', ['REB', 'AST']],
  ['pa', ['PTS', 'AST']], ['pr', ['PTS', 'REB']], ['pra', ['PTS', 'REB', 'AST']],
]);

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

export function queenPicks(rows, {stats, postedRows = rows, includePace = true, slateStale = false, nowMs = Date.now()} = {}) {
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
    const q = evaluateTopGroupQualification(r, {includePace, slateStale});
    return q.qualifies && q.paceGreen;
  });
}

export function queenResearchLabel(row) {
  if (row?.side !== 'over' || !Number.isFinite(row.line) || row.line <= 0) return '';
  const threshold = Number((row.line * 0.7).toFixed(3));
  return '<small class="cks-queen-research">Queen research only · 30% lower: Over ' + threshold + ' (not a posted line)</small>';
}

export const QUEEN_CROWN = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="19" height="19"><g fill="#e2e8f0" stroke="#8995ab" stroke-width="1.1" stroke-linejoin="round"><path d="M3 7q3 6 5 2l4-6 4 6q2 4 5-2l-2.5 10h-13z"/><rect x="5" y="18" width="14" height="3" rx="1.5"/><circle cx="3" cy="7" r="1.6"/><circle cx="12" cy="3" r="1.6"/><circle cx="21" cy="7" r="1.6"/></g><path fill="#7c3aed" d="m12 9 2.6 3.2-2.6 3.2-2.6-3.2z"/></svg>';
