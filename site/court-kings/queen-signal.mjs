// Research & verified BallDontLie ~30%-reduced alternate Over line selector for Queen Alt Lines.
import { evaluateTopGroupQualification } from './top-group.mjs?v=two-greens-1';

import { normalizeCkMarket } from './scoring.mjs';
import { LEADERBOARD_BY_CODE, SEASON_RANK_PRESETS, computePerGameLeaders } from './player-stats.mjs';

const esc = val =>
  String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

/**
 * Computes exact Last-10 threshold outcomes for a specific numeric line and side ('over' | 'under').
 * Pushes (stat === line), voids/DNPs, and missing stats are excluded from the decided denominator.
 */
export function computeExactLineLastTen(logs = [], line, side = 'over') {
  const threshold = Number(line);
  if (!Array.isArray(logs)) {
    return { total: 0, hits: 0, misses: 0, pushes: 0, voids: 0, missing: 0, decided: 0, hitRatePct: null };
  }
  if (!Number.isFinite(threshold) || threshold <= 0) {
    return { total: 0, hits: 0, misses: 0, pushes: 0, voids: 0, missing: 0, decided: 0, hitRatePct: null };
  }
  const windowLogs = logs.slice(0, 10);
  const isUnder = String(side || 'over').toLowerCase() === 'under';
  let hits = 0;
  let misses = 0;
  let pushes = 0;
  let voids = 0;
  let missing = 0;
  for (const g of windowLogs) {
    if (g?.void === true || g?.didNotPlay === true || String(g?.outcome || '').toLowerCase() === 'void') {
      voids += 1;
      continue;
    }
    const stat = typeof g?.stat === 'number' && Number.isFinite(g.stat) ? g.stat : null;
    if (stat === null) {
      missing += 1;
      continue;
    }
    if (Math.abs(stat - threshold) < 1e-9) {
      pushes += 1;
    } else if (isUnder ? stat < threshold : stat > threshold) {
      hits += 1;
    } else {
      misses += 1;
    }
  }
  const decided = hits + misses;
  return {
    total: windowLogs.length,
    hits,
    misses,
    pushes,
    voids,
    missing,
    decided,
    hitRatePct: decided > 0 ? Math.round((hits / decided) * 1000) / 10 : null,
  };
}

/**
 * Given a prop's opening/main Over line and verified posted Over alt-line candidates (e.g. from BALLDONTLIE),
 * returns the single posted alternate Over line (< mainLine) closest to a 30% reduction (0.70 * mainLine),
 * preserving its verified sportsbook odds, quote provenance, and exact Last-10 counts.
 * Fails closed on stale, unauthorized, mismatched, or unpriced offers; never interpolates unposted lines.
 */
export function findClosestQueenAltLine(mainLine, candidates = [], context = {}) {
  const base = Number(mainLine);
  if (!Number.isFinite(base) || base <= 0 || !Array.isArray(candidates) || !candidates.length) return null;
  if (context?.stale === true || context?.unauthorized === true) return null;
  const targetLine = Number((base * 0.7).toFixed(3));
  const preferredVendor = context?.preferredVendor ? String(context.preferredVendor).trim().toLowerCase() : '';
  const ctxMarket = context?.market ? normalizeCkMarket(context.market) : '';
  const ctxEventId = context?.eventId ? String(context.eventId) : '';
  const ctxPlayerId = context?.playerId ? String(context.playerId) : '';
  const nowMs = Number.isFinite(Number(context?.nowMs)) ? Number(context.nowMs) : null;
  const maxQuoteAgeMs = Number.isFinite(Number(context?.maxQuoteAgeMs)) && Number(context.maxQuoteAgeMs) > 0
    ? Number(context.maxQuoteAgeMs)
    : null;

  const byLine = new Map();
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'object') continue;
    if (raw.stale === true || raw.oddsStale === true || raw.unauthorized === true) continue;
    if (nowMs !== null && maxQuoteAgeMs !== null && (raw.quotedAt || raw.updatedAt)) {
      const qMs = Date.parse(raw.quotedAt || raw.updatedAt);
      if (Number.isFinite(qMs) && nowMs - qMs > maxQuoteAgeMs) continue;
    }
    if (raw.side && String(raw.side).toLowerCase() !== 'over') continue;
    if (ctxMarket && raw.market && normalizeCkMarket(raw.market) !== ctxMarket) continue;
    if (ctxEventId && raw.eventId && String(raw.eventId) !== ctxEventId) continue;
    if (ctxPlayerId && raw.playerId && String(raw.playerId) !== ctxPlayerId) continue;

    const line = Math.round(Number(raw.line) * 10) / 10;
    const dec = Number(raw.decimalOdds);
    if (!Number.isFinite(line) || line <= 0 || line >= base - 1e-9) continue;
    if (!Number.isFinite(dec) || dec <= 1.001 || dec > 1000) continue;

    const vendor = String(raw.vendor || raw.bookmaker || '').trim() || null;
    const sameVendor = Boolean(preferredVendor && vendor && vendor.toLowerCase() === preferredVendor);
    const prev = byLine.get(line);
    if (!prev || (sameVendor && !prev.sameVendor) || (sameVendor === prev.sameVendor && dec > prev.decimalOdds)) {
      byLine.set(line, {
        line,
        decimalOdds: Math.round(dec * 100) / 100,
        americanOdds: raw.americanOdds || null,
        bookmaker: raw.bookmaker || vendor,
        vendor: vendor || raw.bookmaker || null,
        source: raw.source || 'BALLDONTLIE',
        quoteId: raw.quoteId != null ? String(raw.quoteId) : null,
        quotedAt: raw.quotedAt || raw.updatedAt || null,
        eventId: raw.eventId != null ? String(raw.eventId) : (ctxEventId || null),
        playerId: raw.playerId != null ? String(raw.playerId) : (ctxPlayerId || null),
        market: raw.market ? normalizeCkMarket(raw.market) : (ctxMarket || null),
        marketType: raw.marketType || null,
        sameVendor,
      });
    }
  }
  if (!byLine.size) return null;
  const sorted = [...byLine.values()].sort((a, b) => {
    const da = Math.abs(a.line - targetLine);
    const db = Math.abs(b.line - targetLine);
    if (Math.abs(da - db) > 1e-9) return da - db;
    if (a.sameVendor !== b.sameVendor) return a.sameVendor ? -1 : 1;
    return a.line - b.line || b.decimalOdds - a.decimalOdds;
  });
  const best = sorted[0];
  const l10 = Array.isArray(context?.logs) ? computeExactLineLastTen(context.logs, best.line, 'over') : null;
  return {
    line: best.line,
    targetLine,
    reductionPct: Math.round(((base - best.line) / base) * 1000) / 10,
    decimalOdds: best.decimalOdds,
    americanOdds: best.americanOdds,
    bookmaker: best.bookmaker,
    vendor: best.vendor,
    source: best.source,
    quoteId: best.quoteId,
    quotedAt: best.quotedAt,
    eventId: best.eventId,
    playerId: best.playerId,
    market: best.market,
    side: 'over',
    marketType: best.marketType,
    ...(l10 ? { l10 } : {}),
  };
}

// Saved with each new frozen Queen result. Entries without it were frozen under the earlier Queen rule.
export const QUEEN_RULE_VERSION = 'elite-alt-4';

/** A real posted Over quote below the regular line, with a real price. Never an estimate. */
export function genuineQueenAlt(row) {
  const alt = row?.queenAltLine;
  return Boolean(alt && row.side === 'over' && Number.isFinite(row.line) &&
    Number.isFinite(alt.line) && alt.line > 0 && alt.line < row.line &&
    Number.isFinite(alt.decimalOdds) && alt.decimalOdds > 1.001 &&
    alt.stale !== true && alt.oddsStale !== true);
}

/** Season leaders for the Rebound, Steal and Block Signals: Map<market, Set<nbaPlayerId>>. Empty unless the season stats are fresh. */
export function queenLeaders(stats) {
  const leaders = new Map();
  if (stats?.status !== 'fresh' || !Array.isArray(stats.players)) return leaders;
  for (const { code } of SEASON_RANK_PRESETS) {
    leaders.set(LEADERBOARD_BY_CODE.get(code).ckMarket, new Set(computePerGameLeaders(stats.players, code).map(p => p.id)));
  }
  return leaders;
}

/**
 * Queen Alt Lines require an Elite Over and a glowing posted alternate quote.
 * Elite (score over 60, any two greens, last 5 at 70%+), 28+ minutes, and the player ranks in the locked season table for the prop's own stat. No games-played rule.
 */
export const QUEEN_MIN_MPG = 28;
export function queenPicks(rows, {postedRows = rows, includePace = true, slateStale = false, nowMs = Date.now(), leaders = null} = {}) {
  // Needs fresh season stats (leaders from queenLeaders): the rank for the prop's own stat is part of the rule, so missing stats fail closed.
  if (slateStale || !Array.isArray(rows) || !(leaders instanceof Map)) return [];
  const posted = new Map((Array.isArray(postedRows) ? postedRows : []).map(r => [r?.id, r]));
  const picks = rows.filter(r => {
    const original = posted.get(r?.id);
    // General board scoring has legacy defaults to points/over. Don't inherit those for Queen.
    if (!original || original.side !== 'over' || normalizeCkMarket(original.market) !== r.market ||
        original.line == null || Number(original.line) !== r.line) return false;
    // Drop a ranked card if its posted alternate moved or expired during refresh.
    if (!genuineQueenAlt(original) || original.queenAltLine.line !== r.queenAltLine?.line ||
        original.oddsStale === true || original.queenAltLine.side && original.queenAltLine.side !== 'over') return false;
    // Use the same unfiltered game window as the card glow. Ranked logs can omit voids.
    const tip = Date.parse(r?.tipISO);
    if (!r?.id || (r.gameState && r.gameState !== 'pre') || !Number.isFinite(tip) || tip <= nowMs ||
        r.side !== 'over' || !Number.isFinite(r.line) || r.line <= 0 || r.oddsStale === true ||
        !altAllGreen(r, original.logs ?? r.logs, includePace)) return false;
    // Owner rule, 25 Dec 2026: 28+ minutes, a top-ranked player for this prop's own stat (locked table), no games-played rule.
    const ns = r.nbaStats;
    if (!Number.isFinite(ns?.seasonMpg) || ns.seasonMpg < QUEEN_MIN_MPG || !leaders.get(r.market)?.has(ns?.nbaPlayerId)) return false;
    const q = evaluateTopGroupQualification(r, {includePace, slateStale});
    // Elite itself now needs the last 5 at 70% or better of decided games, so Queen inherits it.
    return q.qualifies;
  });
  // Two regular lines can lead to the same alternate offer. Keep one: the higher score, whatever the view order.
  const score = r => Number.isFinite(r.rawScore) ? r.rawScore : Number(r.score) || 0;
  const best = new Map();
  const offer = r => r.playerKey || r.player ? [r.playerKey || r.player, r.gameKey || r.game || r.tipISO, r.market, r.queenAltLine.line].join('|') : r.id;
  for (const r of picks) {
    const prev = best.get(offer(r));
    if (!prev || score(r) > score(prev) || (score(r) === score(prev) && String(r.id) < String(prev.id))) best.set(offer(r), r);
  }
  return picks.filter(r => best.get(offer(r)) === r);
}

export function queenResearchLabel(row, name = 'Queen Alt Line') {
  if (!genuineQueenAlt(row)) {
    if (row && row.side === 'over') return `<small class="cks-queen-research">${esc(name)}: <span class="cks-alt-unavailable">unavailable</span></small>`;
    return '';
  }
  const alt = row.queenAltLine;
  const price = alt.americanOdds ? `${alt.americanOdds} (${alt.decimalOdds.toFixed(2)})` : alt.decimalOdds.toFixed(2);
  return `<small class="cks-queen-research">${esc(name)}: Over ${esc(alt.line)} · ${esc(price)}${alt.bookmaker ? ' · ' + esc(alt.bookmaker) : ''}</small>`;
}

// Hit rate at one exact line and side. Pushes, voids and missing games are left out; under 3 decided games is not enough.
export function exactLineHitRate(logs, line, side, games) {
  const r = computeExactLineLastTen(Array.isArray(logs) ? logs.slice(0, games) : [], line, side);
  return { pct: r.decided >= 3 ? Math.round(r.hitRatePct) : null, hits: r.hits, decided: r.decided };
}

/** Pro alternate row: the line, then its own last 5 and last 10 hit rates. The price is beside the regular one; the book is in the breakdown. */
// Both the price glow and Queen selection require five hits in the latest five slots.
export function altAllGreen(row, logs, includePace = true) {
  const b = row && row.breakdown;
  if (!b || !genuineQueenAlt(row)) return false;
  const l5 = exactLineHitRate(logs, row.queenAltLine.line, 'over', 5);
  if (l5.pct !== 100 || l5.decided !== 5) return false;
  // Scorecard must be strictly over 60
  const scorecard = Number(row.score ?? row.scorecard ?? row.totalScore ?? 0);
  if (!(scorecard > 60)) return false;
  // Any TWO of DvP, Zones, Pace must be green (no minutes filter)
  let greenCount = 0;
  if (Boolean(b.defenseAvailable) && b.defensePts > 0) greenCount++;
  if (!b.zonesSkipped && Boolean(b.zonesAvailable) && b.zonePts > 0.05) greenCount++;
  if (Boolean(includePace && b.paceAvailable) && b.pacePts > 0.05) greenCount++;
  return greenCount >= 2;
}
export function proAltRowHtml(row, logs, name = 'Alt Line') {
  if (!genuineQueenAlt(row)) {
    if (row && row.side === 'over') return `<small class="cks-queen-research">${esc(name)}: <span class="cks-alt-unavailable">unavailable</span></small>`;
    return '';
  }
  const alt = row.queenAltLine;
  const rate = games => {
    const r = exactLineHitRate(logs, alt.line, 'over', games);
    const spoken = r.pct === null ? `not enough decided games in the last ${games}` : `last ${games}: ${r.pct}%, ${r.hits} of ${r.decided} decided games over ${alt.line}`;
    return `<span class="cks-alt-rate" title="${esc(spoken[0].toUpperCase() + spoken.slice(1))}"><span aria-hidden="true">L${games} – ${r.pct === null ? '—' : r.pct + '%'}</span><span class="cks-sr-only">${esc(spoken)}</span></span>`;
  };
  return `<small class="cks-queen-research">${esc(name)}: Over ${esc(alt.line)} · ${rate(5)} ${rate(10)}</small>`;
}

export const QUEEN_CROWN = '<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="19" height="19"><g fill="#e2e8f0" stroke="#8995ab" stroke-width="1.1" stroke-linejoin="round"><path d="M3 7q3 6 5 2l4-6 4 6q2 4 5-2l-2.5 10h-13z"/><rect x="5" y="18" width="14" height="3" rx="1.5"/><circle cx="3" cy="7" r="1.6"/><circle cx="12" cy="3" r="1.6"/><circle cx="21" cy="7" r="1.6"/></g><path fill="#7c3aed" d="m12 9 2.6 3.2-2.6 3.2-2.6-3.2z"/></svg>';
