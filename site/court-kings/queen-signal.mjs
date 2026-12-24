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
    if (nowMs !== null && (raw.quotedAt || raw.updatedAt)) {
      const qMs = Date.parse(raw.quotedAt || raw.updatedAt);
      if (Number.isFinite(qMs) && qMs > nowMs) continue;
    }
    if (raw.providerQuote) {
      if (nowMs !== null) {
        if (Number.isFinite(raw.providerQuote.expiresAt) && nowMs >= raw.providerQuote.expiresAt) continue;
        if (raw.providerQuote.quotedAt) {
          const pqMs = Date.parse(raw.providerQuote.quotedAt);
          if (Number.isFinite(pqMs) && pqMs > nowMs) continue;
        }
      }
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
        ...(raw.providerQuote ? { providerQuote: raw.providerQuote } : {}),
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
  let best = sorted[0];

  const effectiveMarket = normalizeCkMarket(best.market || ctxMarket || '');
  if (effectiveMarket === 'pts') {
    const achievedThreshold = Math.floor(best.line) + 1;
    if (achievedThreshold >= 5 && achievedThreshold % 5 === 0) {
      const requiredThreshold = achievedThreshold - 1;
      const requiredLine = Math.round((requiredThreshold - 0.5) * 10) / 10;
      const steppedDown = byLine.get(requiredLine);
      if (!steppedDown) return null;
      best = steppedDown;
    }
  }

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
    ...(best.providerQuote ? { providerQuote: best.providerQuote } : {}),
    ...(l10 ? { l10 } : {}),
  };
}

export function resolveProspectiveQueenAltLine(mainLine, preselectedAlt, candidates = [], context = {}) {
  if (!preselectedAlt || typeof preselectedAlt !== 'object') {
    return findClosestQueenAltLine(mainLine, candidates, context);
  }
  const direct = findClosestQueenAltLine(mainLine, [preselectedAlt], context);
  if (direct) {
    return direct;
  }
  if (context?.stale === true || context?.unauthorized === true) return null;
  const base = Number(mainLine);
  if (!Number.isFinite(base) || base <= 0) return null;
  if (preselectedAlt.stale === true || preselectedAlt.oddsStale === true || preselectedAlt.unauthorized === true) return null;
  if (preselectedAlt.side && String(preselectedAlt.side).toLowerCase() !== 'over') return null;

  const ctxMarket = context?.market ? normalizeCkMarket(context.market) : '';
  const ctxEventId = context?.eventId ? String(context.eventId) : '';
  const ctxPlayerId = context?.playerId ? String(context.playerId) : '';
  if (ctxMarket && preselectedAlt.market && normalizeCkMarket(preselectedAlt.market) !== ctxMarket) return null;
  if (ctxEventId && preselectedAlt.eventId && String(preselectedAlt.eventId) !== ctxEventId) return null;
  if (ctxPlayerId && preselectedAlt.playerId && String(preselectedAlt.playerId) !== ctxPlayerId) return null;

  const line = Math.round(Number(preselectedAlt.line) * 10) / 10;
  const dec = Number(preselectedAlt.decimalOdds);
  if (!Number.isFinite(line) || line <= 0 || line >= base - 1e-9) return null;
  if (!Number.isFinite(dec) || dec <= 1.001 || dec > 1000) return null;

  const nowMs = Number.isFinite(Number(context?.nowMs)) ? Number(context.nowMs) : null;
  const maxQuoteAgeMs = Number.isFinite(Number(context?.maxQuoteAgeMs)) && Number(context.maxQuoteAgeMs) > 0
    ? Number(context.maxQuoteAgeMs)
    : null;
  if (nowMs !== null && maxQuoteAgeMs !== null && (preselectedAlt.quotedAt || preselectedAlt.updatedAt)) {
    const qMs = Date.parse(preselectedAlt.quotedAt || preselectedAlt.updatedAt);
    if (Number.isFinite(qMs) && nowMs - qMs > maxQuoteAgeMs) return null;
  }
  if (nowMs !== null && (preselectedAlt.quotedAt || preselectedAlt.updatedAt)) {
    const qMs = Date.parse(preselectedAlt.quotedAt || preselectedAlt.updatedAt);
    if (Number.isFinite(qMs) && qMs > nowMs) return null;
  }
  if (preselectedAlt.providerQuote && nowMs !== null) {
    if (Number.isFinite(preselectedAlt.providerQuote.expiresAt) && nowMs >= preselectedAlt.providerQuote.expiresAt) return null;
    if (preselectedAlt.providerQuote.quotedAt) {
      const pqMs = Date.parse(preselectedAlt.providerQuote.quotedAt);
      if (Number.isFinite(pqMs) && pqMs > nowMs) return null;
    }
  }

  const preMarket = normalizeCkMarket(preselectedAlt.market || ctxMarket || '');
  if (preMarket !== 'pts') return null;

  const achievedThreshold = Math.floor(line) + 1;
  if (!(achievedThreshold >= 5 && achievedThreshold % 5 === 0)) return null;

  const requiredThreshold = achievedThreshold - 1;
  const requiredLine = Math.round((requiredThreshold - 0.5) * 10) / 10;

  const exactLowerCandidates = (Array.isArray(candidates) ? candidates : []).filter(
    c => c && Math.round(Number(c.line) * 10) / 10 === requiredLine
  );
  return findClosestQueenAltLine(mainLine, exactLowerCandidates, context);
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
