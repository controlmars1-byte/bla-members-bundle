// COURT KINGZ — Shared Pre-Tip 5-Signal Evaluator for Board & Postgame Top Prop Results
// Pairs Elite Props exclusively with one Signal at a time:
// King Signal, Queen Alt Lines, Rebound Signal, Steal Signal, Block Signal.

import { normalizeCkMarket } from './scoring.mjs';
import { formatEtSlateDate, partitionPregameTopGroup } from './top-group.mjs';
import { queenLeaders } from './queen-signal.mjs';

export const SCORECARD_SIGNALS = Object.freeze(['King', 'Queen', 'Rebound', 'Steal', 'Block']);

export const SCORECARD_SIGNAL_LABELS = Object.freeze({
  King: 'King Props',
  Queen: 'Queen Alt Lines',
  Rebound: 'Rebound Signal',
  Steal: 'Steal Signal',
  Block: 'Block Signal',
});

const SIGNAL_MARKET_BY_STAT = Object.freeze({
  REB: 'reb',
  STL: 'stl',
  BLK: 'blk',
});

export function selectStatLeaderSignal(rows, players, options, market) {
  const statCode = String(market || '').toUpperCase();
  const requiredMarket = SIGNAL_MARKET_BY_STAT[statCode];
  if (!requiredMarket) return [];
  const elite = partitionPregameTopGroup(rows, { ...options, pinByDefault: false }).pinned;
  // Per-game season rank, from the shared season lists: rebounds top 30, steals top 10, blocks top 15 who are also top 30 rebounders.
  const leaders = queenLeaders({ status: 'fresh', players }).get(requiredMarket) || new Set();
  const best = new Map();
  for (const row of elite) {
    if (normalizeCkMarket(row?.market) !== requiredMarket) continue;
    const ns = row.nbaStats;
    const tg = row.topGroup;
    if (
      !tg?.qualifies ||
      !tg.matchupGreen ||
      !tg.rankGreen ||
      (requiredMarket === 'reb' && !tg.paceGreen) ||
      !leaders.has(ns?.nbaPlayerId) ||
      !Number.isFinite(ns?.seasonMpg) ||
      ns.seasonMpg < 28
    ) {
      continue;
    }
    const tip = Date.parse(row.tipISO);
    if (!Number.isFinite(tip)) continue;
    const key = ns.nbaPlayerId + '/' + formatEtSlateDate(tip);
    const prior = best.get(key);
    if (
      !prior ||
      row.rawScore > prior.rawScore ||
      (row.rawScore === prior.rawScore && String(row.id) < String(prior.id))
    ) {
      best.set(key, row);
    }
  }
  const ids = new Set([...best.values()].map(row => row.id));
  return (Array.isArray(rows) ? rows : []).filter(row => ids.has(row.id));
}
