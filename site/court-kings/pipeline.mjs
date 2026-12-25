import { bdlQuoteProvenance, readOnlyQuoteFields } from './provider-quote-provenance.mjs';
import { createBdlHydrationEvidence } from './provider-hydration-evidence.mjs';
// Automated daily NBA slate discovery, full 10-market live prop ingestion,
// 30-team L5/L10 Pace, DvP (#1-#30), 6-zone half-court shot defense, player L10 logs,
// BALLDONTLIE compatibility, and site prop unifier for Court Kings.
// Never invents stats, odds, or results: missing inputs stay null ("Unavailable" / neutral 50 baseline).

import { CK_MARKETS, CK_ZONES, normalizeCkMarket, scorePropRow } from './scoring.mjs';
import { computeExactLineLastTen, findClosestQueenAltLine } from './queen-signal.mjs';

const TEAM_ALIASES = Object.freeze({
  GS: 'GSW', NO: 'NOP', NY: 'NYK', SA: 'SAS', UTAH: 'UTA',
  WSH: 'WAS', PHO: 'PHX', BRK: 'BKN', CHO: 'CHA', NJN: 'BKN',
});

export function normalizeTeamTri(code) {
  if (typeof code !== 'string') return '';
  const up = code.trim().toUpperCase().replace(/[^A-Z]/g, '');
  return TEAM_ALIASES[up] || up;
}

export function parseMatchupCode(gameText) {
  if (typeof gameText !== 'string') return null;
  const m = gameText.toUpperCase().match(/\b([A-Z]{2,4})\s*(?:@|\bAT\b|\bVS\.?\b|\bV\.?\b)\s*([A-Z]{2,4})\b/);
  if (!m) return null;
  const isVs = /\bVS\.?\b|\bV\.?\b/.test(m[0]);
  const away = normalizeTeamTri(isVs ? m[2] : m[1]);
  const home = normalizeTeamTri(isVs ? m[1] : m[2]);
  if (!away || !home || away === home) return null;
  return { away, home, gameKey: `${away}-${home}`, label: `${away} @ ${home}` };
}

export function parseOddsPair(rawOdds, rawDecimal = null) {
  if (rawDecimal !== null && rawDecimal !== undefined && rawDecimal !== '') {
    const d = Number(rawDecimal);
    if (Number.isFinite(d) && d > 1.001 && d <= 1000) {
      const dec = Math.round(d * 100) / 100;
      let am = null;
      if (rawOdds !== null && rawOdds !== undefined && rawOdds !== '') {
        const s = String(rawOdds).trim().replace(/[−–]/g, '-');
        if (/^[+-]?\d{3,5}$/.test(s)) {
          const n = Number(s);
          am = n > 0 ? `+${n}` : String(n);
        }
      }
      if (!am) {
        const us = dec >= 2 ? Math.round((dec - 1) * 100) : -Math.round(100 / (dec - 1));
        am = us > 0 ? `+${us}` : String(us);
      }
      return { decimalOdds: dec, americanOdds: am };
    }
  }
  if (rawOdds === null || rawOdds === undefined || rawOdds === '') {
    return { decimalOdds: null, americanOdds: null };
  }
  const s = String(rawOdds).trim().replace(/[−–]/g, '-');
  if (/^[+-]\d{3,5}$/.test(s)) {
    const us = Number(s);
    if (!Number.isFinite(us) || Math.abs(us) < 100) return { decimalOdds: null, americanOdds: null };
    const dec = us > 0 ? 1 + us / 100 : 1 + 100 / Math.abs(us);
    return {
      decimalOdds: Math.round(dec * 100) / 100,
      americanOdds: us > 0 ? `+${us}` : String(us),
    };
  }
  const n = Number(s);
  if (!Number.isFinite(n)) return { decimalOdds: null, americanOdds: null };
  if (n >= 100 || n <= -100) {
    const us = Math.round(n);
    const dec = us > 0 ? 1 + us / 100 : 1 + 100 / Math.abs(us);
    return {
      decimalOdds: Math.round(dec * 100) / 100,
      americanOdds: us > 0 ? `+${us}` : String(us),
    };
  }
  if (n > 1.001 && n <= 1000) {
    const dec = Math.round(n * 100) / 100;
    const us = dec >= 2 ? Math.round((dec - 1) * 100) : -Math.round(100 / (dec - 1));
    return {
      decimalOdds: dec,
      americanOdds: us > 0 ? `+${us}` : String(us),
    };
  }
  return { decimalOdds: null, americanOdds: null };
}

export function parseSideAndLine(rawLine, fallbackSide = 'over') {
  if (typeof rawLine === 'number' && Number.isFinite(rawLine) && rawLine >= 0) {
    return { side: fallbackSide === 'under' ? 'under' : 'over', line: Math.round(rawLine * 10) / 10 };
  }
  if (typeof rawLine !== 'string') return null;
  const cleaned = rawLine.trim();
  const m = cleaned.match(/^(?:(over|under|o|u)\s*)?(\d{1,3}(?:\.[05])?)/i);
  if (!m) return null;
  const token = (m[1] || fallbackSide || 'over').toLowerCase();
  const side = token.startsWith('u') ? 'under' : 'over';
  const line = Number(m[2]);
  if (!Number.isFinite(line) || line < 0) return null;
  return { side, line: Math.round(line * 10) / 10 };
}

function cleanPlayerKey(name) {
  return String(name || '')
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\b(jr|sr|ii|iii|iv)\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function posBucket(pos) {
  const p = String(pos || '').toUpperCase().trim();
  if (p.includes('PG')) return 'PG';
  if (p.includes('SG')) return 'SG';
  if (p.includes('SF')) return 'SF';
  if (p.includes('PF')) return 'PF';
  if (p === 'C' || p.startsWith('C-') || p.endsWith('-C')) return 'C';
  if (p.startsWith('G')) return 'G';
  if (p.startsWith('F')) return 'F';
  return 'G';
}

function verifiedPosBucket(pos) {
  const p = String(pos || '').toUpperCase().trim();
  if (!p) return null;
  if (p.includes('PG')) return 'PG';
  if (p.includes('SG')) return 'SG';
  if (p.includes('SF')) return 'SF';
  if (p.includes('PF')) return 'PF';
  if (p === 'C' || p.startsWith('C-') || p.endsWith('-C')) return 'C';
  if (p.startsWith('G')) return 'G';
  if (p.startsWith('F')) return 'F';
  return null;
}

function inferRegularSeasonTag(nowMs) {
  const ymd = formatEtDate(nowMs, 0);
  const [y, m] = ymd.split('-').map(Number);
  const start = m >= 10 ? y : y - 1;
  return `${start}-${String(start + 1).slice(-2)}`;
}

function parseMinutesNum(minVal) {
  if (typeof minVal === 'number' && Number.isFinite(minVal) && minVal >= 0) return minVal;
  if (typeof minVal !== 'string') return 0;
  const parts = minVal.trim().split(':');
  if (parts.length === 2) {
    const m = Number(parts[0]), s = Number(parts[1]);
    return Number.isFinite(m) && Number.isFinite(s) ? m + s / 60 : 0;
  }
  const n = Number(parts[0]);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parseDashPair(str) {
  const m = /^(\d+)-(\d+)$/.exec(String(str ?? '').trim());
  return m ? [Number(m[1]), Number(m[2])] : [0, 0];
}

function statForMarket(market, box) {
  const n = k => (typeof box?.[k] === 'number' && Number.isFinite(box[k]) ? box[k] : 0);
  switch (market) {
    case 'pts': return n('pts');
    case 'reb': return n('reb');
    case 'ast': return n('ast');
    case 'fg3m': return n('fg3m');
    case 'fgm': return n('fgm');
    case 'pra': return n('pts') + n('reb') + n('ast');
    case 'pr': return n('pts') + n('reb');
    case 'pa': return n('pts') + n('ast');
    case 'ra': return n('reb') + n('ast');
    case 'stl': return n('stl');
    case 'blk': return n('blk');
    default: return null;
  }
}

function formatEtDate(ms, offsetDays = 0) {
  const d = new Date(ms + offsetDays * 86400000);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d).map(p => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function classifyHalfCourtZone(x, y, pointsAttempted) {
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (Math.abs(x) > 100 || Math.abs(y) > 100 || y > 47) return null;
  if (pointsAttempted === 3) {
    if (y <= 14 && x <= 8) return 'leftCorner';
    if (y <= 14 && x >= 42) return 'rightCorner';
    return 'aboveArc';
  }
  if (pointsAttempted === 2) {
    const dist = Math.hypot(x - 25, Math.max(0, y));
    if (dist <= 4.75) return 'rim';
    if (Math.abs(x - 25) <= 8 && y <= 19) return 'paint';
    return 'midRange';
  }
  return null;
}

async function mapBatched(items, batchSize, worker) {
  const out = [];
  for (let i = 0; i < items.length; i += batchSize) {
    const chunk = items.slice(i, i + batchSize);
    const res = await Promise.all(chunk.map(item => worker(item).catch(() => null)));
    out.push(...res);
  }
  return out;
}

/**
 * Computes L5 and L10 team pace (possessions per 48 min) and Opponent DvP ranks (#1-#30)
 * from verified final BALLDONTLIE player box score rows (used when BDL stat rows are provided).
 */
export function buildTeamAnalyticsFromStats(statRows) {
  if (!Array.isArray(statRows) || !statRows.length) {
    return { teamPace: new Map(), dvpRanks: new Map() };
  }
  const games = new Map();
  for (const r of statRows) {
    const g = r?.game;
    const teamId = r?.team?.id;
    const tri = normalizeTeamTri(r?.team?.abbreviation);
    if (!g || (g.status_state !== 'final' && g.status !== 'Final') || g.postponed === true || g.postseason === true) continue;
    if (!g.id || !teamId || !tri) continue;
    const mins = parseMinutesNum(r.min);
    const played = mins > 0 || ['fga', 'fgm', 'reb', 'ast', 'stl', 'blk'].some(k => Number(r[k]) > 0);
    if (!played) continue;

    let gEntry = games.get(g.id);
    if (!gEntry) {
      gEntry = { id: g.id, date: String(g.date || ''), teams: new Map() };
      games.set(g.id, gEntry);
    }
    let tEntry = gEntry.teams.get(teamId);
    if (!tEntry) {
      tEntry = { teamId, tri, min: 0, fga: 0, fta: 0, oreb: 0, turnover: 0, players: [] };
      gEntry.teams.set(teamId, tEntry);
    }
    tEntry.min += mins;
    tEntry.fga += Number(r.fga) || 0;
    tEntry.fta += Number(r.fta) || 0;
    tEntry.oreb += Number(r.oreb) || 0;
    tEntry.turnover += Number(r.turnover) || 0;
    tEntry.players.push({ pos: posBucket(r?.player?.position), row: r, mins });
  }

  return finalizeAnalyticsFromGames([...games.values()]);
}

function finalizeAnalyticsFromGames(gameEntries, zoneDefenseTotals = null, seasonTag = null) {
  const teamGamePaces = new Map();
  const oppAllowed = new Map();

  for (const g of gameEntries) {
    const sides = [...g.teams.values()];
    if (sides.length !== 2) continue;
    const [t1, t2] = sides;
    const poss1 = t1.fga + 0.44 * t1.fta - t1.oreb + t1.turnover;
    const poss2 = t2.fga + 0.44 * t2.fta - t2.oreb + t2.turnover;
    if (poss1 > 40 && poss2 > 40) {
      const avgPoss = (poss1 + poss2) / 2;
      const gameMins = g.gameMinutes || Math.max(48, Math.round(((t1.min + t2.min) / 10) / 5) * 5 || 48);
      const pace48 = (avgPoss / gameMins) * 48;
      if (pace48 >= 80 && pace48 <= 122) {
        for (const t of sides) {
          const arr = teamGamePaces.get(t.tri) || [];
          arr.push({ date: g.date, pace: pace48 });
          teamGamePaces.set(t.tri, arr);
        }
      }
    }

    for (const [defTeam, offTeam] of [[t1, t2], [t2, t1]]) {
      const broadTotals = { G: {}, F: {}, C: {} };
      const broadSeen = { G: false, F: false, C: false };
      for (const p of offTeam.players) {
        const broad = p.pos === 'PG' || p.pos === 'SG' || p.pos === 'G' ? 'G' : p.pos === 'C' ? 'C' : 'F';
        broadSeen[broad] = true;
        for (const m of CK_MARKETS) {
          if (m.id === 'all') continue;
          const val = statForMarket(m.id, p.row) || 0;
          broadTotals[broad][m.id] = (broadTotals[broad][m.id] || 0) + val;
          if (['PG', 'SG', 'SF', 'PF', 'C'].includes(p.pos)) {
            const keyExact = `${defTeam.tri}|${p.pos}|${m.id}`;
            const rec = oppAllowed.get(keyExact) || { sum: 0, count: 0, games: new Set() };
            rec.sum += val;
            rec.count += Math.max(p.mins / 32, 0.25);
            rec.games.add(g.id);
            oppAllowed.set(keyExact, rec);
          }
        }
      }
      for (const broad of ['G', 'F', 'C']) {
        if (!broadSeen[broad]) continue;
        for (const [mId, total] of Object.entries(broadTotals[broad])) {
          const keyBroad = `${defTeam.tri}|${broad}|${mId}`;
          const rec = oppAllowed.get(keyBroad) || { sum: 0, count: 0, games: new Set() };
          rec.sum += total;
          rec.count += 1;
          rec.games.add(g.id);
          oppAllowed.set(keyBroad, rec);
        }
      }
    }
  }

  const teamPace = new Map();
  for (const [tri, list] of teamGamePaces) {
    list.sort((a, b) => b.date.localeCompare(a.date));
    const l5Slice = list.slice(0, 5);
    const l10Slice = list.slice(0, 10);
    const avg = arr => (arr.length ? Math.round((arr.reduce((s, x) => s + x.pace, 0) / arr.length) * 100) / 100 : null);
    teamPace.set(tri, { l5: avg(l5Slice), l10: avg(l10Slice), sample: l10Slice.length });
  }

  const dvpRanks = new Map();
  const posGroups = ['PG', 'SG', 'SF', 'PF', 'C', 'G', 'F'];
  for (const pos of posGroups) {
    for (const m of CK_MARKETS) {
      if (m.id === 'all') continue;
      const entries = [];
      for (const [k, rec] of oppAllowed) {
        const [tri, kPos, kMkt] = k.split('|');
        if (kPos === pos && kMkt === m.id && rec.count >= 1.5) {
          entries.push({ tri, perGame: rec.sum / rec.count, oppGames: rec.games.size });
        }
      }
      if (entries.length < 4) continue;
      entries.sort((a, b) => a.perGame - b.perGame);
      const n = entries.length;
      entries.forEach((item, idx) => {
        const scaledRank = n === 30 ? idx + 1 : Math.max(1, Math.min(30, Math.round(1 + (idx / Math.max(1, n - 1)) * 29)));
        dvpRanks.set(`${item.tri}|${pos}|${m.id}`, {
          rank: scaledRank,
          unscaledRank: idx + 1,
          scaled: n !== 30,
          teamsRanked: n,
          oppGames: item.oppGames,
          season: seasonTag,
          allowedPerGame: Math.round(item.perGame * 10) / 10,
        });
      });
    }
  }

  // Rank opponent FG% allowed per half-court shot zone (#1 = lowest FG% allowed, #30 = highest FG% allowed)
  const zoneDefenseRanks = new Map();
  if (zoneDefenseTotals instanceof Map) {
    for (const z of CK_ZONES) {
      const list = [];
      for (const [tri, byZone] of zoneDefenseTotals) {
        const zRec = byZone[z.id];
        if (zRec && zRec.fga >= 6) {
          list.push({ tri, fgPct: (zRec.fgm / zRec.fga) * 100, fga: zRec.fga });
        }
      }
      if (list.length < 4) continue;
      list.sort((a, b) => a.fgPct - b.fgPct);
      const n = list.length;
      list.forEach((item, idx) => {
        const rank = n === 30 ? idx + 1 : Math.max(1, Math.min(30, Math.round(1 + (idx / Math.max(1, n - 1)) * 29)));
        zoneDefenseRanks.set(`${item.tri}|${z.id}`, {
          rank,
          oppFgPct: Math.round(item.fgPct * 10) / 10,
        });
      });
    }
  }

  return { teamPace, dvpRanks, zoneDefenseRanks };
}

export function extractSitePropCandidates({ researchDoc, testerCards = [], tiffanyMarkets = [], nowMs = Date.now() }) {
  const candidates = new Map();
  const addCandidate = raw => {
    const market = normalizeCkMarket(raw.market);
    if (!market) return;
    const player = typeof raw.player === 'string' ? raw.player.trim() : '';
    if (!player || player.length < 3) return;
    const parsedLine = parseSideAndLine(raw.line, raw.side);
    if (!parsedLine) return;
    const matchup = parseMatchupCode(raw.game || '');
    const gameKey = matchup?.gameKey || '';
    const gameLabel = matchup?.label || String(raw.game || '').trim();
    if (!gameLabel) return;
    const tipMs = raw.tipUTC ? Date.parse(raw.tipUTC) : raw.tipAEDT ? Date.parse(raw.tipAEDT) : NaN;
    if (Number.isFinite(tipMs) && tipMs <= nowMs - 3.5 * 3600 * 1000) return;

    const { decimalOdds, americanOdds } = parseOddsPair(raw.odds);
    const dedupeKey = `${cleanPlayerKey(player)}|${gameKey || gameLabel}|${market}|${parsedLine.side}|${parsedLine.line}`;
    const existing = candidates.get(dedupeKey);
    if (existing) {
      if (decimalOdds && (!existing.decimalOdds || decimalOdds > existing.decimalOdds)) {
        existing.decimalOdds = decimalOdds;
        existing.americanOdds = americanOdds;
        existing.bookmaker = raw.bookmaker || existing.bookmaker;
      }
      if (raw.coinEligible) existing.coinEligible = true;
      if (raw.marketId && !existing.marketId) existing.marketId = raw.marketId;
      if (raw.exactSplits && !existing.exactSplits) existing.exactSplits = raw.exactSplits;
      if (raw.shotChartInputs && !existing.shotChartInputs) existing.shotChartInputs = raw.shotChartInputs;
      return;
    }

    let hits = null, misses = null, sampleSize = null, l10Pct = null;
    const l10Split = raw.exactSplits?.l10;
    if (l10Split && Number.isInteger(l10Split.hit) && Number.isInteger(l10Split.of) && l10Split.of > 0) {
      hits = l10Split.hit;
      misses = l10Split.of - l10Split.hit;
      sampleSize = l10Split.of;
      l10Pct = Math.round((hits / sampleSize) * 1000) / 10;
    } else if (typeof raw.l10 === 'number' && Number.isFinite(raw.l10)) {
      l10Pct = raw.l10;
    }

    let zones = null;
    const l5Zones = raw.shotChartInputs?.lastFive?.zones;
    const h2hZones = raw.shotChartInputs?.headToHead?.zones;
    if (l5Zones || h2hZones) {
      zones = {};
      for (const z of CK_ZONES) {
        const a1 = Number(l5Zones?.[z.id]?.attempted) || 0;
        const m1 = Number(l5Zones?.[z.id]?.made) || 0;
        const a2 = Number(h2hZones?.[z.id]?.attempted) || 0;
        const m2 = Number(h2hZones?.[z.id]?.made) || 0;
        const att = a1 + a2;
        const made = m1 + m2;
        if (att > 0) {
          const fgPct = (made / att) * 100;
          const estRank = Math.max(1, Math.min(30, Math.round(1 + ((fgPct - 28) / 40) * 29)));
          zones[z.id] = { fga: att, fgm: made, oppFgPct: Math.round(fgPct * 10) / 10, oppRank: estRank };
        }
      }
      if (!Object.keys(zones).length) zones = null;
    }

    candidates.set(dedupeKey, {
      id: raw.id || `ck-${Buffer.from(dedupeKey).toString('base64url').slice(0, 22)}`,
      player,
      playerKey: cleanPlayerKey(player),
      team: normalizeTeamTri(raw.team || '') || '',
      opp: '',
      position: raw.position || '',
      availability: raw.availability || (raw.questionable ? 'Q' : ''),
      questionable: Boolean(raw.questionable || raw.availability === 'Q'),
      game: gameLabel,
      gameKey,
      away: matchup?.away || '',
      home: matchup?.home || '',
      tipISO: Number.isFinite(tipMs) ? new Date(tipMs).toISOString() : null,
      market,
      side: parsedLine.side,
      line: parsedLine.line,
      decimalOdds,
      americanOdds,
      bookmaker: raw.bookmaker || null,
      source: raw.source || 'Court Kingz Research',
      coinEligible: Boolean(raw.coinEligible && decimalOdds && decimalOdds >= 1.01),
      marketId: raw.marketId || null,
      espnGameId: raw.espnGameId || null,
      espnPlayerId: raw.espnPlayerId || null,
      hits,
      misses,
      sampleSize,
      l10Pct,
      zones,
      logs: Array.isArray(raw.logs) ? raw.logs : [],
      dvpRank: typeof raw.dvpRank === 'number' ? raw.dvpRank : null,
      dvpAllowed: typeof raw.dvpAllowed === 'number' ? raw.dvpAllowed : null,
      paceL10: raw.paceL10 || null,
      paceL5: raw.paceL5 || null,
    });
  };

  for (const r of Array.isArray(researchDoc?.props) ? researchDoc.props : []) {
    if (!r || typeof r !== 'object') continue;
    addCandidate({
      id: r.id, player: r.player, team: r.team, game: r.game,
      tipAEDT: r.tipAEDT || r.tipUTC, market: r.market || r.prop,
      side: r.side === 'under' ? 'under' : 'over', line: r.line, odds: r.odds,
      bookmaker: r.bookmaker || r.bookie || r.book || null,
      l10: r.l10, exactSplits: r.exactSplits,
      source: "Today's Props", coinEligible: true,
    });
  }

  for (const r of Array.isArray(researchDoc?.alerts) ? researchDoc.alerts : []) {
    if (!r || typeof r !== 'object') continue;
    addCandidate({
      id: r.id, player: r.player, team: r.team, game: r.game,
      tipAEDT: r.tipAEDT || r.tipUTC, market: r.prop || r.market,
      side: r.side, line: r.line, odds: r.odds,
      bookmaker: r.bookmaker || r.bookie || r.book || null,
      l10: r.l10, exactSplits: r.exactSplits,
      source: 'AI Watching', coinEligible: true,
    });
  }

  for (const r of Array.isArray(testerCards) ? testerCards : []) {
    if (!r || typeof r !== 'object') continue;
    addCandidate({
      id: r.id, player: r.player, team: r.team, game: r.game,
      tipAEDT: r.tipAEDT, market: r.market, line: r.line, odds: r.odds,
      bookmaker: r.bookmaker || null, l10: r.l10, exactSplits: r.exactSplits,
      shotChartInputs: r.shotChartInputs,
      source: 'AI Watching Card', coinEligible: false,
    });
  }

  for (const m of Array.isArray(tiffanyMarkets) ? tiffanyMarkets : []) {
    if (!m || typeof m !== 'object' || m.status !== 'open') continue;
    addCandidate({
      id: `blt-${m.id}`, marketId: m.id, player: m.player, game: m.game,
      tipUTC: m.tipUTC, market: m.market, side: m.side, line: m.lineNum, odds: m.odds,
      bookmaker: 'Tiffany_AI', source: 'Tiffany_AI Board', coinEligible: true,
    });
  }

  return [...candidates.values()];
}

const ESPN_PROP_TYPE_MAP = Object.freeze({
  'Total Points': 'pts',
  'Total Rebounds': 'reb',
  'Total Assists': 'ast',
  'Total 3-Point Field Goals': 'fg3m',
  'Total Field Goals': 'fgm',
  'Total Field Goals Made': 'fgm',
  'Total Points, Rebounds, and Assists': 'pra',
  'Total Points and Rebounds': 'pr',
  'Total Points and Assists': 'pa',
  'Total Assists and Rebounds': 'ra',
  'Total Steals': 'stl',
  'Total Blocks': 'blk',
});

const ESPN_MILESTONE_TYPE_MAP = Object.freeze({
  'Points Milestones': 'pts',
  'Rebounds Milestones': 'reb',
  'Assists Milestones': 'ast',
  '3-Point Field Goals Milestones': 'fg3m',
  'Steals Milestones': 'stl',
  'Blocks Milestones': 'blk',
  'Points + Assists + Rebounds Milestones': 'pra',
  'Points + Rebounds Milestones': 'pr',
  'Points + Assists Milestones': 'pa',
  'Rebounds + Assists Milestones': 'ra',
  'Assists + Rebounds Milestones': 'ra',
});

const BDL_PROP_MARKET_MAP = Object.freeze({
  points: 'pts',
  rebounds: 'reb',
  assists: 'ast',
  threes: 'fg3m',
  three_pointers_made: 'fg3m',
  field_goals_made: 'fgm',
  fgm: 'fgm',
  points_rebounds_assists: 'pra',
  points_rebounds: 'pr',
  points_assists: 'pa',
  rebounds_assists: 'ra',
  steals: 'stl',
  blocks: 'blk',
});

export function createCourtKingsSlateService({
  getBdlKey = () => process.env.BALLDONTLIE_API_KEY || '',
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
  ttlMs = 15 * 60 * 1000,
  analyticsTtlMs = 45 * 60 * 1000,
  rosterTtlMs = 30 * 60 * 1000,
  onAltLinesUpdated = () => {},
  loadGames = async () => null,
  saveGames = async () => {},
} = {}) {
  const rawBdlEvidence = createBdlHydrationEvidence({ clock: () => now().getTime() });
  let cachedExternal = null;
  let cachedExternalAt = 0;
  let inflightExternal = null;

  let cachedAnalytics = null;
  let cachedAnalyticsAt = 0;
  let cachedRosters = null;
  let cachedRostersAt = 0;
  const completedGameCache = new Map(); // eventId -> parsed completed game analytics object
  const propSnapshotByGame = new Map(); // gameKey -> last seen active props while game !== post

  // Persistent rate-gated BALLDONTLIE alternate-line caches (autopilot hydration without HTTP 429 bursts)
  const bdlPlayersByIdCache = new Map(); // bdlPlayerId -> { name, team, position }
  let bdlPlayersCachedAt = 0;
  const bdlAltOverByGameKey = new Map(); // gameKey -> Map<playerKey|gameKey|market, candidate[]>
  const bdlRegularByGameKey = new Map(); // gameKey -> Map<playerKey|gameKey|market|side|line, candidate[]>
  const bdlAltOverGameAt = new Map(); // gameKey -> timestamp
  const BDL_ALT_MAX_AGE_MS = 30 * 60 * 1000;
  const bdlGameHydratedAt = new Map(); // bdlGameId -> timestamp
  let bdlAutopilotInflight = null;
  let lastBdlOddsStatus = null;

  const sleepUnref = ms =>
    ms <= 0
      ? Promise.resolve()
      : new Promise(resolve => {
          const timer = setTimeout(resolve, ms);
          timer.unref?.();
        });

  async function fetchJsonSafe(url, headers = { Accept: 'application/json' }, timeoutMs = 7000) {
    if (typeof fetchImpl !== 'function') return null;
    try {
      const res = await fetchImpl(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
      return res.ok ? await res.json() : null;
    } catch {
      return null;
    }
  }

  async function bdlGetStepped(path, params, apiKey, { paceMs = 0, maxRetries = 2 } = {}) {
    if (!apiKey || typeof fetchImpl !== 'function') return { ok: false, status: 0, json: null };
    const tryPaths = path === '/v2/odds/player_props' ? ['/v2/odds/player_props', '/nba/v2/odds/player_props'] : [path];
    for (const candidatePath of tryPaths) {
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        if (paceMs > 0) await sleepUnref(paceMs);
        const url = new URL(candidatePath, 'https://api.balldontlie.io');
        for (const [k, v] of params) url.searchParams.append(k, String(v));
        try {
          const res = await fetchImpl(url, {
            headers: { Accept: 'application/json', Authorization: apiKey.trim() },
            signal: AbortSignal.timeout(9000),
          });
          const status = Number(res?.status) || (res?.ok ? 200 : 0);
          if (res?.ok) {
            const json = await res.json();
            return { ok: true, status: 200, json };
          }
          if (status === 429 && attempt < maxRetries) {
            const rawRetry = res?.headers?.get?.('retry-after');
            const retrySec = typeof rawRetry === 'string' && /^\d+$/.test(rawRetry) ? Number(rawRetry) * 1000 : 0;
            await sleepUnref(paceMs > 0 ? Math.max(13500, retrySec) : 0);
            continue;
          }
          if (status === 404 && tryPaths.length > 1 && candidatePath === tryPaths[0]) {
            break; // try /nba/v2/odds/player_props fallback
          }
          return { ok: false, status, json: null };
        } catch {
          if (attempt < maxRetries && paceMs > 0) {
            await sleepUnref(2000);
            continue;
          }
          return { ok: false, status: 0, json: null };
        }
      }
    }
    return { ok: false, status: 404, json: null };
  }

  async function bdlGet(path, params, apiKey) {
    const out = await bdlGetStepped(path, params, apiKey, { paceMs: 0, maxRetries: 0 });
    return out.ok ? out.json : null;
  }

  async function refreshRosters(teamIds, nowMs) {
    if (cachedRosters && nowMs - cachedRostersAt < rosterTtlMs && cachedRosters.byId.size >= 100) {
      return cachedRosters;
    }
    const base30 = Array.from({ length: 30 }, (_, i) => String(i + 1));
    const ids = [...new Set([...base30, ...teamIds])];
    const byId = new Map();
    const byKey = new Map();

    await mapBatched(ids, 10, async tid => {
      const j = await fetchJsonSafe(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams/${tid}/roster`);
      const teamTri = normalizeTeamTri(j?.team?.abbreviation || '');
      for (const a of Array.isArray(j?.athletes) ? j.athletes : []) {
        const aid = String(a?.id || '');
        const name = String(a?.fullName || a?.displayName || '').trim();
        if (!aid || !name) continue;
        const injStatus = String(a?.injuries?.[0]?.status || '').trim();
        const isOut = /^out$/i.test(injStatus);
        const isQ = /^(questionable|day-to-day|doubtful)$/i.test(injStatus);
        const info = {
          espnPlayerId: aid,
          name,
          playerKey: cleanPlayerKey(name),
          team: teamTri,
          teamId: String(tid),
          position: posBucket(a?.position?.abbreviation || ''),
          verifiedPosition: verifiedPosBucket(a?.position?.abbreviation || ''),
          status: isOut ? 'Out' : isQ ? 'Q' : 'Active',
          questionable: isQ,
        };
        byId.set(aid, info);
        byKey.set(info.playerKey, info);
      }
    });

    if (cachedRosters && byId.size < 100 && cachedRosters.byId.size > byId.size) return cachedRosters; // keep the fuller lists
    cachedRosters = { byId, byKey };
    cachedRostersAt = nowMs;
    return cachedRosters;
  }

  function parseCompletedSummary(eventId, gameDate, summary) {
    const teamBoxes = Array.isArray(summary?.boxscore?.teams) ? summary.boxscore.teams : [];
    const playerGroups = Array.isArray(summary?.boxscore?.players) ? summary.boxscore.players : [];
    if (teamBoxes.length !== 2 || playerGroups.length !== 2) return null;

    const teamIdToTri = new Map();
    const teams = new Map();

    for (const tb of teamBoxes) {
      const tid = String(tb?.team?.id || '');
      const tri = normalizeTeamTri(tb?.team?.abbreviation || '');
      if (!tid || !tri) return null;
      teamIdToTri.set(tid, tri);
      const statMap = Object.fromEntries((tb.statistics || []).map(s => [s.name, s.displayValue]));
      const [, fga] = parseDashPair(statMap['fieldGoalsMade-fieldGoalsAttempted']);
      const [, fta] = parseDashPair(statMap['freeThrowsMade-freeThrowsAttempted']);
      const oreb = Number(statMap.offensiveRebounds) || 0;
      const tov = Number(statMap.totalTurnovers || statMap.turnovers) || 0;
      teams.set(tid, { teamId: tid, tri, min: 0, fga, fta, oreb, turnover: tov, players: [] });
    }

    const playerAppearances = [];
    for (const pg of playerGroups) {
      const tid = String(pg?.team?.id || '');
      const tri = normalizeTeamTri(pg?.team?.abbreviation || '') || teamIdToTri.get(tid) || '';
      const oppTri = [...teamIdToTri.values()].find(t => t !== tri) || '';
      const tEntry = teams.get(tid);
      if (!tEntry) continue;

      for (const statBlock of pg.statistics || []) {
        const keys = Array.isArray(statBlock.keys) ? statBlock.keys : [];
        const idxOf = k => keys.indexOf(k);
        for (const row of statBlock.athletes || []) {
          if (row?.didNotPlay) continue;
          const aid = String(row?.athlete?.id || '');
          const name = String(row?.athlete?.displayName || '').trim();
          const rawPosAbbr = row?.athlete?.position?.abbreviation || '';
          const pos = posBucket(rawPosAbbr);
          const verifiedPos = verifiedPosBucket(rawPosAbbr);
          const stats = Array.isArray(row?.stats) ? row.stats : [];
          const mins = parseMinutesNum(stats[idxOf('minutes')]);
          const pts = Number(stats[idxOf('points')]) || 0;
          const [fgm, fga] = parseDashPair(stats[idxOf('fieldGoalsMade-fieldGoalsAttempted')]);
          const [fg3m, fg3a] = parseDashPair(stats[idxOf('threePointFieldGoalsMade-threePointFieldGoalsAttempted')]);
          const reb = Number(stats[idxOf('rebounds')]) || 0;
          const ast = Number(stats[idxOf('assists')]) || 0;
          const stl = Number(stats[idxOf('steals')]) || 0;
          const blk = Number(stats[idxOf('blocks')]) || 0;

          if (mins <= 0 && pts + fga + reb + ast + stl + blk === 0) continue;
          tEntry.min += mins;
          const box = { pts, reb, ast, fg3m, fg3a, fgm, fga, stl, blk };
          tEntry.players.push({ pos, verifiedPos, row: box, mins });

          if (aid && name) {
            playerAppearances.push({
              espnPlayerId: aid,
              playerKey: cleanPlayerKey(name),
              name,
              team: tri,
              opp: oppTri,
              position: pos,
              verifiedPosition: verifiedPos,
              date: String(gameDate || '').slice(5).replace('-', '/'),
              isoDate: String(gameDate || ''),
              gameId: String(eventId),
              minutes: mins,
              box,
            });
          }
        }
      }
    }

    const comp = summary?.header?.competitions?.[0];
    const periods = Number(comp?.status?.period) || 4;
    const gameMinutes = 48 + Math.max(0, periods - 4) * 5;

    // Parse half-court shot zones from play-by-play
    const playerShots = []; // { espnPlayerId, playerKey, zone, made }
    const defShots = []; // { defTri, zone, made }
    for (const play of Array.isArray(summary?.plays) ? summary.plays : []) {
      if (!play?.shootingPlay || (play.pointsAttempted !== 2 && play.pointsAttempted !== 3)) continue;
      const zone = classifyHalfCourtZone(play.coordinate?.x, play.coordinate?.y, play.pointsAttempted);
      if (!zone) continue;
      const made = Boolean(play.scoringPlay);
      const offTid = String(play?.team?.id || '');
      const offTri = teamIdToTri.get(offTid);
      const defTri = offTri ? [...teamIdToTri.values()].find(t => t !== offTri) : null;
      if (defTri) defShots.push({ defTri, zone, made });
      const shooterId = String(play?.participants?.[0]?.athlete?.id || '');
      if (shooterId) playerShots.push({ espnPlayerId: shooterId, zone, made });
    }

    return {
      id: String(eventId),
      date: String(gameDate || ''),
      gameMinutes,
      teams,
      playerAppearances,
      playerShots,
      defShots,
    };
  }

  // Finished games never change, so they are saved. A restart, or a spell when ESPN doesn't answer, then keeps every
  // stat instead of starting from nothing and asking ESPN for about 230 games at once.
  let savedGamesLoaded = false;
  const RETRY_WEAK_MS = 60 * 1000;
  async function restoreSavedGames() {
    if (savedGamesLoaded) return;
    savedGamesLoaded = true;
    try {
      for (const g of (await loadGames()) || []) {
        if (g?.id && !completedGameCache.has(g.id)) completedGameCache.set(g.id, { ...g, teams: new Map(g.teams) });
      }
    } catch { /* start empty, as before */ }
  }

  async function refreshCompletedAnalytics(apiKey, nowMs) {
    if (cachedAnalytics && nowMs - cachedAnalyticsAt < analyticsTtlMs) return cachedAnalytics;

    await restoreSavedGames();

    // 1. Discover completed NBA games across the last 28 days via ESPN scoreboards
    const lookbackDays = Array.from({ length: 28 }, (_, idx) => formatEtDate(nowMs, -(idx + 1)));
    const scoreboards = await mapBatched(lookbackDays, 14, async d => {
      const ymd = d.replace(/-/g, '');
      const json = await fetchJsonSafe(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${ymd}`, undefined, 5500);
      return { date: d, failed: !json, events: Array.isArray(json?.events) ? json.events : [] };
    });

    const finalEvents = [];
    const seenEventIds = new Set();
    for (const sb of scoreboards) {
      if (!sb) continue;
      for (const ev of sb.events) {
        const eid = String(ev?.id || '');
        if (!eid || seenEventIds.has(eid) || ev?.status?.type?.state !== 'post') continue;
        seenEventIds.add(eid);
        finalEvents.push({ id: eid, date: sb.date });
      }
    }

    // Saved games in the window count even when a day's scoreboard didn't load.
    for (const g of completedGameCache.values()) {
      if (!seenEventIds.has(g.id) && lookbackDays.includes(g.date)) {
        seenEventIds.add(g.id);
        finalEvents.push({ id: g.id, date: g.date });
      }
    }
    finalEvents.sort((a, b) => b.date.localeCompare(a.date));

    // Cap to 230 most recent final games (~15 games per NBA team -> full 30-team, >=10 opp-game coverage)
    const targetFinals = finalEvents.slice(0, 230);
    const missingFinals = targetFinals.filter(e => !completedGameCache.has(e.id));
    let added = 0;
    await mapBatched(missingFinals, 12, async ev => {
      const summary = await fetchJsonSafe(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event=${ev.id}`, undefined, 6500);
      const parsed = summary ? parseCompletedSummary(ev.id, ev.date, summary) : null;
      if (parsed) { completedGameCache.set(ev.id, parsed); added += 1; }
    });
    // Bound cache size
    if (completedGameCache.size > 310) {
      const keys = [...completedGameCache.keys()];
      for (const oldKey of keys.slice(0, keys.length - 260)) completedGameCache.delete(oldKey);
    }

    const parsedGames = targetFinals.map(e => completedGameCache.get(e.id)).filter(Boolean);
    if (added) void Promise.resolve(saveGames(parsedGames.map(g => ({ ...g, teams: [...g.teams] })))).catch(() => {});
    // A thin answer is tried again in a minute, not kept for 45, and never replaces a fuller one.
    const weak = scoreboards.filter(s => !s || s.failed).length > 4 || parsedGames.length < targetFinals.length * 0.8 || !parsedGames.length;
    const analyticsStamp = weak ? nowMs - analyticsTtlMs + RETRY_WEAK_MS : nowMs;
    if (weak && cachedAnalytics && cachedAnalytics.gameCount > parsedGames.length) {
      cachedAnalyticsAt = analyticsStamp;
      return cachedAnalytics;
    }

    if (parsedGames.length) {
      const zoneDefenseTotals = new Map(); // tri -> { rim: {fgm, fga}, ... }
      const playerZoneTotals = new Map(); // espnPlayerId -> { rim: {fgm, fga}, ... }
      const playerLogsById = new Map();
      const playerLogsByKey = new Map();
      const playerMeta = new Map();

      // Sort newest first so player logs slice cleanly to L10
      parsedGames.sort((a, b) => b.date.localeCompare(a.date));

      for (const g of parsedGames) {
        for (const ds of g.defShots) {
          let rec = zoneDefenseTotals.get(ds.defTri);
          if (!rec) {
            rec = Object.fromEntries(CK_ZONES.map(z => [z.id, { fgm: 0, fga: 0 }]));
            zoneDefenseTotals.set(ds.defTri, rec);
          }
          rec[ds.zone].fga += 1;
          if (ds.made) rec[ds.zone].fgm += 1;
        }
        for (const ps of g.playerShots) {
          let rec = playerZoneTotals.get(ps.espnPlayerId);
          if (!rec) {
            rec = Object.fromEntries(CK_ZONES.map(z => [z.id, { fgm: 0, fga: 0 }]));
            playerZoneTotals.set(ps.espnPlayerId, rec);
          }
          rec[ps.zone].fga += 1;
          if (ps.made) rec[ps.zone].fgm += 1;
        }
        for (const app of g.playerAppearances) {
          if (!playerMeta.has(app.playerKey)) {
            playerMeta.set(app.playerKey, {
              espnPlayerId: app.espnPlayerId,
              name: app.name,
              team: app.team,
              position: app.position,
              verifiedPosition: app.verifiedPosition ?? null,
            });
          }
          const listId = playerLogsById.get(app.espnPlayerId) || [];
          if (listId.length < 10 && !listId.some(x => x.gameId === app.gameId)) {
            listId.push(app);
            playerLogsById.set(app.espnPlayerId, listId);
          }
          const listKey = playerLogsByKey.get(app.playerKey) || [];
          if (listKey.length < 10 && !listKey.some(x => x.gameId === app.gameId)) {
            listKey.push(app);
            playerLogsByKey.set(app.playerKey, listKey);
          }
        }
      }

      const activeSeasonTag = inferRegularSeasonTag(nowMs);
      const { teamPace, dvpRanks, zoneDefenseRanks } = finalizeAnalyticsFromGames(parsedGames, zoneDefenseTotals, activeSeasonTag);
      cachedAnalytics = {
        gameCount: parsedGames.length,
        weak,
        teamPace,
        dvpRanks,
        zoneDefenseRanks,
        playerZoneTotals,
        playerLogsById,
        playerLogsByKey,
        playerMeta,
      };
      cachedAnalyticsAt = analyticsStamp;
      return cachedAnalytics;
    }

    // Fallback to BALLDONTLIE /v1/stats when ESPN summaries are absent (e.g. unit test mocks)
    if (apiKey) {
      const endDay = formatEtDate(nowMs, 0);
      const startDay = formatEtDate(nowMs, -21);
      const json = await bdlGet('/v1/stats', [['start_date', startDay], ['end_date', endDay], ['per_page', '100'], ['postseason', 'false']], apiKey);
      const statRows = Array.isArray(json?.data) ? json.data : [];
      const { teamPace, dvpRanks } = buildTeamAnalyticsFromStats(statRows);
      const playerLogsByKey = new Map();
      const playerMeta = new Map();
      for (const r of [...statRows].sort((a, b) => String(b?.game?.date || '').localeCompare(String(a?.game?.date || '')))) {
        const g = r?.game;
        if (!g || (g.status_state !== 'final' && g.status !== 'Final') || g.postponed === true) continue;
        const mins = parseMinutesNum(r.min);
        const fullName = `${r?.player?.first_name || ''} ${r?.player?.last_name || ''}`.trim();
        const pKey = cleanPlayerKey(fullName);
        if (!pKey || mins <= 0) continue;
        const teamTri = normalizeTeamTri(r?.team?.abbreviation || '');
        if (!playerMeta.has(pKey)) {
          playerMeta.set(pKey, { bdlPlayerId: r.player.id, name: fullName, team: teamTri, position: posBucket(r?.player?.position || '') });
        }
        const list = playerLogsByKey.get(pKey) || [];
        if (list.length < 10 && !list.some(x => x.gameId === g.id)) {
          list.push({ gameId: g.id, date: String(g.date || '').slice(5).replace('-', '/'), opp: '', minutes: mins, box: r });
          playerLogsByKey.set(pKey, list);
        }
      }
      cachedAnalytics = {
        teamPace,
        dvpRanks,
        gameCount: 0,
        weak: true,
        zoneDefenseRanks: new Map(),
        playerZoneTotals: new Map(),
        playerLogsById: new Map(),
        playerLogsByKey,
        playerMeta,
      };
      cachedAnalyticsAt = analyticsStamp;
      return cachedAnalytics;
    }

    return {
      teamPace: new Map(),
      dvpRanks: new Map(),
      zoneDefenseRanks: new Map(),
      playerZoneTotals: new Map(),
      playerLogsById: new Map(),
      playerLogsByKey: new Map(),
      playerMeta: new Map(),
    };
  }

  async function fetchEspnGameProps(game, rosters) {
    const props = [];
    const items = [];
    for (let page = 1; page <= 3; page++) {
      const url = `https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/events/${game.espnGameId}/competitions/${game.espnGameId}/odds/100/propBets?lang=en&region=us&limit=500&page=${page}`;
      const json = await fetchJsonSafe(url, undefined, 6500);
      if (!Array.isArray(json?.items) || !json.items.length) break;
      items.push(...json.items);
      if (!json.pageCount || page >= json.pageCount) break;
    }
    if (!items.length) return props;

    // Group into exact pairs by (athleteId, market, targetValue) and collect verified priced DraftKings milestones
    const grouped = new Map();
    const milestonesByAidMkt = new Map();
    for (const item of items) {
      const typeName = item?.type?.name;
      const aid = String(item?.athlete?.$ref || '').match(/athletes\/(\d+)/)?.[1];
      if (!aid) continue;

      const mileMkt = ESPN_MILESTONE_TYPE_MAP[typeName];
      if (mileMkt) {
        const rawTarget = Number(
          item?.current?.target?.value ?? String(item?.odds?.total?.value || '').replace(/\+$/, '')
        );
        if (Number.isFinite(rawTarget) && rawTarget > 0) {
          const overLine = Number.isInteger(rawTarget)
            ? Math.round((rawTarget - 0.5) * 10) / 10
            : Math.round(rawTarget * 10) / 10;
          const parsedMile = parseOddsPair(item?.odds?.american?.value, item?.odds?.decimal?.value);
          if (overLine > 0 && parsedMile.decimalOdds) {
            const mKey = `${aid}|${mileMkt}`;
            const mList = milestonesByAidMkt.get(mKey) || [];
            mList.push({
              line: overLine,
              side: 'over',
              decimalOdds: parsedMile.decimalOdds,
              americanOdds: parsedMile.americanOdds,
              bookmaker: 'DraftKings',
              vendor: 'DraftKings',
              source: 'DraftKings Live Slate',
              quoteId: item?.id != null ? String(item.id) : null,
              quotedAt: item?.lastUpdated || null,
              eventId: String(game.espnGameId),
              playerId: String(aid),
              market: mileMkt,
              marketType: 'milestone',
            });
            milestonesByAidMkt.set(mKey, mList);
          }
        }
        continue;
      }

      const mkt = ESPN_PROP_TYPE_MAP[typeName];
      if (!mkt) continue;
      const lineVal = Number(item?.current?.target?.value ?? item?.odds?.total?.value);
      if (!Number.isFinite(lineVal) || lineVal < 0) continue;
      const key = `${aid}|${mkt}|${lineVal}`;
      const list = grouped.get(key) || [];
      list.push(item);
      grouped.set(key, list);
    }

    for (const [key, pair] of grouped) {
      if (pair.length !== 2) continue;
      const [aid, mkt, lineStr] = key.split('|');
      const line = Math.round(Number(lineStr) * 10) / 10;
      const pInfo = rosters.byId.get(aid);
      if (!pInfo?.name || pInfo.status === 'Out') continue;
      if (pInfo.team && ![game.away, game.home].includes(pInfo.team)) continue;

      const mileAlts = milestonesByAidMkt.get(`${aid}|${mkt}`) || null;
      for (const [idx, side] of [[0, 'over'], [1, 'under']]) {
        const raw = pair[idx];
        const parsedOdds = parseOddsPair(raw?.odds?.american?.value, raw?.odds?.decimal?.value);
        if (!parsedOdds.decimalOdds) continue;
        props.push({
          id: `espn-${game.espnGameId}-${aid}-${mkt}-${side}-${line}`,
          player: pInfo.name,
          playerKey: pInfo.playerKey,
          team: pInfo.team || '',
          position: pInfo.position || 'G',
          availability: pInfo.status === 'Q' ? 'Q' : '',
          questionable: Boolean(pInfo.questionable),
          game: game.label,
          gameKey: game.gameKey,
          away: game.away,
          home: game.home,
          tipISO: game.tipISO,
          espnGameId: game.espnGameId,
          espnPlayerId: aid,
          market: mkt,
          side,
          line,
          decimalOdds: parsedOdds.decimalOdds,
          americanOdds: parsedOdds.americanOdds,
          bookmaker: 'DraftKings',
          source: 'DraftKings Live Slate',
          coinEligible: false,
          ...(side === 'over' && mileAlts?.length ? { altLines: mileAlts } : {}),
        });
      }
    }
    return props;
  }

  async function refreshExternalSlate(nowMs) {
    const apiKey = getBdlKey();
    const isTestEnv = process.env.NODE_ENV === 'test' && fetchImpl === globalThis.fetch;
    if (isTestEnv) {
      return {
        games: [],
        externalProps: [],
        analytics: {
          teamPace: new Map(),
          dvpRanks: new Map(),
          zoneDefenseRanks: new Map(),
          playerZoneTotals: new Map(),
          playerLogsById: new Map(),
          playerLogsByKey: new Map(),
          playerMeta: new Map(),
        },
        rosters: { byId: new Map(), byKey: new Map() },
        fetchedAt: new Date(nowMs).toISOString(),
        liveSource: 'local-research-only',
      };
    }

    // Check today, tomorrow, and day+2 ET so off-days or finished slates automatically advance to the next NBA slate!
    const candidateDates = [formatEtDate(nowMs, 0), formatEtDate(nowMs, 1), formatEtDate(nowMs, 2)];
    const sbByDay = await Promise.all(
      candidateDates.map(async d => {
        const ymd = d.replace(/-/g, '');
        const json = await fetchJsonSafe(`https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard?dates=${ymd}`, undefined, 5500);
        const events = [];
        for (const ev of Array.isArray(json?.events) ? json.events : []) {
          const comp = ev?.competitions?.[0];
          const awayC = comp?.competitors?.find(c => c.homeAway === 'away');
          const homeC = comp?.competitors?.find(c => c.homeAway === 'home');
          const away = normalizeTeamTri(awayC?.team?.abbreviation || '');
          const home = normalizeTeamTri(homeC?.team?.abbreviation || '');
          const state = ev?.status?.type?.state;
          if (!away || !home || state === 'post') continue;
          events.push({
            espnGameId: String(ev.id || ''),
            away,
            home,
            awayTeamId: String(awayC?.team?.id || ''),
            homeTeamId: String(homeC?.team?.id || ''),
            gameKey: `${away}-${home}`,
            label: `${away} @ ${home}`,
            tipISO: ev.date ? new Date(ev.date).toISOString() : null,
            state: state || 'pre',
            etDate: d,
          });
        }
        return { date: d, events };
      })
    );

    // Pick the active/upcoming slate: prefer the earliest day with active/pregame events, plus next day if today is already underway
    const activeEvents = [];
    const seenGameKeys = new Set();
    for (const dayEntry of sbByDay) {
      if (!dayEntry.events.length) continue;
      for (const ev of dayEntry.events) {
        if (!seenGameKeys.has(ev.gameKey)) {
          seenGameKeys.add(ev.gameKey);
          activeEvents.push(ev);
        }
      }
      // Once we have a full pre-game slate (>= 2 pregame games), don't mix 2 days ahead
      if (activeEvents.filter(e => e.state === 'pre').length >= 2) break;
    }

    const slateTeamIds = [...new Set(activeEvents.flatMap(e => [e.awayTeamId, e.homeTeamId]).filter(Boolean))];
    const [rosters, analytics] = await Promise.all([
      refreshRosters(slateTeamIds, nowMs),
      refreshCompletedAnalytics(apiKey, nowMs),
    ]);

    // Prune snapshots for games no longer on the active slate
    const activeSet = new Set(activeEvents.map(e => e.gameKey));
    for (const k of propSnapshotByGame.keys()) {
      if (!activeSet.has(k)) propSnapshotByGame.delete(k);
    }

    // Fetch live props across all active slate games concurrently, retaining pre-lock props while in play
    const propBatches = await mapBatched(activeEvents, 8, async g => {
      const fresh = await fetchEspnGameProps(g, rosters);
      if (fresh.length) {
        propSnapshotByGame.set(g.gameKey, fresh);
        return fresh;
      }
      return propSnapshotByGame.get(g.gameKey) || [];
    });
    const externalProps = propBatches.filter(Boolean).flat();

    const hadEspnGameKeys = new Set(externalProps.map(p => p.gameKey).filter(Boolean));
    const bdlAltOverMap = new Map();
    const bdlRegularMap = new Map();
    const recordAltOver = (playerKey, gameKey, market, candidate) => {
      if (!playerKey || !gameKey || !market || !candidate) return;
      const k = `${playerKey}|${gameKey}|${market}`;
      const arr = bdlAltOverMap.get(k) || [];
      arr.push(candidate);
      bdlAltOverMap.set(k, arr);
    };

    // Helper to parse BALLDONTLIE /v2/odds/player_props items into per-game alt Over lines (& exact regular provenance)
    const parseBdlGamePropsInto = ({
      bg,
      away,
      home,
      gameKey,
      eg,
      propsData,
      playerLookup,
      outAltMap = null,
      outRegularMap = null,
      outExternalProps = null,
      hadEspnSet = hadEspnGameKeys,
      observedAtMs = nowMs,
    }) => {
      const perGameAlt = new Map();
      const perGameRegular = new Map();
      const primaryByPlayerMkt = new Map();
      for (const item of Array.isArray(propsData) ? propsData : []) {
        if (item?.game_id != null && bg?.id != null && Number(item.game_id) !== Number(bg.id)) continue;
        const mkt = BDL_PROP_MARKET_MAP[String(item?.prop_type || '').toLowerCase()];
        const rawLineVal = Number(item?.line_value);
        const pInfo = playerLookup.get(item?.player_id);
        if (!mkt || !Number.isFinite(rawLineVal) || rawLineVal <= 0 || !pInfo?.name) continue;
        const pKey = cleanPlayerKey(pInfo.name);
        const mType = String(item?.market?.type || '').toLowerCase();
        const vendor = String(item.vendor || 'Sportsbook');
        const providerFields = (line, side, decimalOdds) => readOnlyQuoteFields(
          bdlQuoteProvenance(item, bg.id, { line, side, market: mkt, decimalOdds, nowMs: observedAtMs }), observedAtMs
        );
        const fullKey = `${pKey}|${gameKey}|${mkt}`;
        const pushCandidate = cand => {
          const gArr = perGameAlt.get(fullKey) || [];
          gArr.push(cand);
          perGameAlt.set(fullKey, gArr);
          if (outAltMap) {
            const mArr = outAltMap.get(fullKey) || [];
            mArr.push(cand);
            outAltMap.set(fullKey, mArr);
          }
        };
        const pushRegularQuote = (line, side, parsed) => {
          if (!parsed?.decimalOdds) return;
          const prov = bdlQuoteProvenance(item, bg.id, {
            line,
            side,
            market: mkt,
            decimalOdds: parsed.decimalOdds,
            nowMs: observedAtMs,
          });
          if (!prov) return;
          const regKey = `${pKey}|${gameKey}|${mkt}|${side}|${line}`;
          const rec = {
            line,
            side,
            decimalOdds: parsed.decimalOdds,
            americanOdds: parsed.americanOdds,
            vendor,
            team: normalizeTeamTri(pInfo.team || ''),
            providerTipISO: bg.datetime,
            providerQuote: prov,
          };
          const gArr = perGameRegular.get(regKey) || [];
          gArr.push(rec);
          perGameRegular.set(regKey, gArr);
          if (outRegularMap) {
            const mArr = outRegularMap.get(regKey) || [];
            mArr.push(rec);
            outRegularMap.set(regKey, mArr);
          }
        };

        if (mType === 'over_under') {
          const line = Math.round(rawLineVal * 10) / 10;
          const overParsed = parseOddsPair(item?.market?.over_odds);
          const underParsed = parseOddsPair(item?.market?.under_odds);
          pushRegularQuote(line, 'over', overParsed);
          pushRegularQuote(line, 'under', underParsed);
          if (overParsed.decimalOdds) {
            pushCandidate({
              line,
              side: 'over',
              decimalOdds: overParsed.decimalOdds,
              americanOdds: overParsed.americanOdds,
              bookmaker: vendor,
              vendor,
              source: 'BALLDONTLIE',
              ...providerFields(line, 'over', overParsed.decimalOdds),
              eventId: String(bg.id),
              playerId: String(item.player_id),
              market: mkt,
              marketType: 'over_under',
            });
          }
          if (outExternalProps && !hadEspnSet.has(gameKey)) {
            const pmKey = `${item.player_id}|${mkt}`;
            const dist = overParsed.decimalOdds ? Math.abs(overParsed.decimalOdds - 1.91) : 99;
            const prev = primaryByPlayerMkt.get(pmKey);
            if (!prev || dist < prev.dist) {
              primaryByPlayerMkt.set(pmKey, { item, pInfo, pKey, mkt, line, vendor, overParsed, underParsed, dist });
            }
          }
        } else if (mType === 'milestone') {
          // Milestone N (e.g. 15+ points) equals Over (N - 0.5) when integer, or Over N.5 when half-point
          const overLine = Number.isInteger(rawLineVal)
            ? Math.round((rawLineVal - 0.5) * 10) / 10
            : Math.round(rawLineVal * 10) / 10;
          const mileParsed = parseOddsPair(item?.market?.odds ?? item?.market?.over_odds);
          if (overLine > 0 && mileParsed.decimalOdds) {
            pushCandidate({
              line: overLine,
              side: 'over',
              decimalOdds: mileParsed.decimalOdds,
              americanOdds: mileParsed.americanOdds,
              bookmaker: vendor,
              vendor,
              source: 'BALLDONTLIE',
              ...providerFields(overLine, 'over', mileParsed.decimalOdds),
              eventId: String(bg.id),
              playerId: String(item.player_id),
              market: mkt,
              marketType: 'milestone',
            });
          }
        }
      }

      if (perGameAlt.size > 0) {
        bdlAltOverByGameKey.set(gameKey, perGameAlt);
        bdlAltOverGameAt.set(gameKey, observedAtMs);
      }
      if (perGameRegular.size > 0) {
        bdlRegularByGameKey.set(gameKey, perGameRegular);
      }

      if (outExternalProps && !hadEspnSet.has(gameKey)) {
        for (const entry of primaryByPlayerMkt.values()) {
          const { item, pInfo, pKey, mkt, line, vendor, overParsed, underParsed } = entry;
          for (const [side, parsed] of [['over', overParsed], ['under', underParsed]]) {
            if (!parsed?.decimalOdds) continue;
            outExternalProps.push({
              id: `bdl-${bg.id}-${item.player_id}-${mkt}-${side}-${line}`,
              player: pInfo.name,
              playerKey: pKey,
              team: pInfo.team,
              position: pInfo.position,
              game: `${away} @ ${home}`,
              gameKey,
              away,
              home,
              tipISO: eg?.tipISO || null,
              espnGameId: eg?.espnGameId || null,
              market: mkt,
              side,
              line,
              decimalOdds: parsed.decimalOdds,
              americanOdds: parsed.americanOdds,
              bookmaker: vendor,
              source: `Live Slate · ${vendor}`,
              ...readOnlyQuoteFields(bdlQuoteProvenance(item, bg.id, { line, side, market: mkt, decimalOdds: parsed.decimalOdds, nowMs: observedAtMs }), observedAtMs),
              coinEligible: false,
            });
          }
        }
      }
      return perGameAlt.size + perGameRegular.size;
    };

    const ensureBdlPlayersLookup = async (key, paceMs) => {
      for (const meta of analytics?.playerMeta?.values?.() || []) {
        if (meta?.bdlPlayerId && meta?.name && !bdlPlayersByIdCache.has(meta.bdlPlayerId)) {
          bdlPlayersByIdCache.set(meta.bdlPlayerId, {
            name: meta.name,
            team: meta.team || '',
            position: meta.position || 'G',
          });
        }
      }
      if (bdlPlayersByIdCache.size >= 250 && nowMs - bdlPlayersCachedAt < 6 * 60 * 60 * 1000) {
        return bdlPlayersByIdCache;
      }
      let cursor = null;
      const rawPlayerPages=[];
      for (let pageIdx = 0; pageIdx < 8; pageIdx++) {
        const params = [['per_page', '100']];
        if (cursor) params.push(['cursor', String(cursor)]);
        const res = await bdlGetStepped('/v1/players/active', params, key, { paceMs, maxRetries: 2 });
        rawPlayerPages.push({requestedCursor:cursor==null?null:String(cursor),response:res,capturedAt:now().getTime()});
        const list = Array.isArray(res.json?.data) ? res.json.data : [];
        for (const p of list) {
          if (p?.id) {
            bdlPlayersByIdCache.set(p.id, {
              name: `${p.first_name || ''} ${p.last_name || ''}`.trim(),
              team: normalizeTeamTri(p?.team?.abbreviation || ''),
              position: posBucket(p.position || ''),
            });
          }
        }
        const nextCursor = res.json?.meta?.next_cursor;
        if (!nextCursor || !list.length) break;
        cursor = nextCursor;
      }
      rawBdlEvidence.observePlayerPages(rawPlayerPages);
      if (bdlPlayersByIdCache.size > 0) bdlPlayersCachedAt = Date.now();
      return bdlPlayersByIdCache;
    };

    // Prune alt-line caches for games no longer on the active slate
    for (const gk of bdlAltOverByGameKey.keys()) {
      if (activeSet.size && !activeSet.has(gk)) bdlAltOverByGameKey.delete(gk);
    }

    // Seed bdlAltOverMap with any already-hydrated fresh & authorized game alt lines
    if (lastBdlOddsStatus !== 401 && lastBdlOddsStatus !== 403) {
      for (const [gk, perGameMap] of bdlAltOverByGameKey.entries()) {
        const hydratedAt = bdlAltOverGameAt.get(gk) || 0;
        if (nowMs - hydratedAt > BDL_ALT_MAX_AGE_MS) {
          bdlAltOverByGameKey.delete(gk);
          bdlAltOverGameAt.delete(gk);
          continue;
        }
        for (const [k, list] of perGameMap.entries()) {
          bdlAltOverMap.set(k, [...list]);
        }
      }
    }

    // BALLDONTLIE /v2/odds/player_props ingestion:
    // - Mock/test fetchImpl or empty-ESPN fallback runs inline immediately.
    // - Live production with ESPN main slate runs rate-gated background autopilot so zero HTTP 429 bursts occur
    //   and pushes live SSE refreshes automatically as each game's ~30% alt lines & odds arrive!
    const isLiveFetch = fetchImpl === globalThis.fetch;
    if (apiKey) {
      if (!isLiveFetch || externalProps.length === 0) {
        const stepPace = isLiveFetch ? 2200 : 0;
        const gamesRes = await bdlGetStepped(
          '/v1/games',
          [['dates[]', candidateDates[0]], ['dates[]', candidateDates[1]], ['per_page', '50']],
          apiKey,
          { paceMs: stepPace, maxRetries: isLiveFetch ? 2 : 0 }
        );
        rawBdlEvidence.observeGames(gamesRes);
        if (gamesRes.status === 401 || gamesRes.status === 403) {
          lastBdlOddsStatus = gamesRes.status;
          bdlAltOverByGameKey.clear();
          bdlRegularByGameKey.clear();
          bdlAltOverGameAt.clear();
          bdlAltOverMap.clear();
          bdlRegularMap.clear();
        } else {
          const playerLookup = await ensureBdlPlayersLookup(apiKey, stepPace);
          const bdlCandidates = [];
          for (const bg of Array.isArray(gamesRes.json?.data) ? gamesRes.json.data.slice(0, 16) : []) {
            const away = normalizeTeamTri(bg?.visitor_team?.abbreviation || '');
            const home = normalizeTeamTri(bg?.home_team?.abbreviation || '');
            if (!away || !home || bg.postponed === true || bg.status_state === 'final') continue;
            const gameKey = `${away}-${home}`;
            if (!seenGameKeys.has(gameKey)) {
              seenGameKeys.add(gameKey);
              activeEvents.push({
                espnGameId: null,
                away,
                home,
                gameKey,
                label: `${away} @ ${home}`,
                tipISO: bg.datetime ? new Date(bg.datetime).toISOString() : null,
                state: 'pre',
              });
            }
            bdlCandidates.push({ bg, away, home, gameKey, eg: activeEvents.find(x => x.gameKey === gameKey) });
          }
          for (const entry of bdlCandidates) {
            const pRes = await bdlGetStepped('/v2/odds/player_props', [['game_id', String(entry.bg.id)]], apiKey, {
              paceMs: stepPace,
              maxRetries: isLiveFetch ? 2 : 0,
            });
            rawBdlEvidence.observeOdds(entry.bg.id,pRes);
            lastBdlOddsStatus = pRes.status;
            if (pRes.status === 401 || pRes.status === 403) {
              bdlAltOverByGameKey.clear();
              bdlRegularByGameKey.clear();
              bdlAltOverGameAt.clear();
              bdlAltOverMap.clear();
              bdlRegularMap.clear();
              break;
            }
            if (pRes.ok) {
              const observedAtMs = Math.max(nowMs, now().getTime());
              bdlGameHydratedAt.set(entry.bg.id, observedAtMs);
              parseBdlGamePropsInto({
                ...entry,
                propsData: pRes.json?.data,
                playerLookup,
                outAltMap: bdlAltOverMap,
                outRegularMap: bdlRegularMap,
                outExternalProps: externalProps,
                observedAtMs,
              });
            }
          }
        }
      } else if (!bdlAutopilotInflight) {
        bdlAutopilotInflight = (async () => {
          try {
            // Brief startup quiet window on first run so probeBdl finishes cleanly without rate-limit collision
            if (bdlPlayersCachedAt === 0) await sleepUnref(5500);
            const gamesRes = await bdlGetStepped(
              '/v1/games',
              [['dates[]', candidateDates[0]], ['dates[]', candidateDates[1]], ['per_page', '50']],
              apiKey,
              { paceMs: 2400, maxRetries: 2 }
            );
            rawBdlEvidence.observeGames(gamesRes);
            if (gamesRes.status === 401 || gamesRes.status === 403) {
              lastBdlOddsStatus = gamesRes.status;
              bdlAltOverByGameKey.clear();
              bdlRegularByGameKey.clear();
              bdlAltOverGameAt.clear();
              return;
            }
            const bdlGames = (Array.isArray(gamesRes.json?.data) ? gamesRes.json.data : []).filter(bg => {
              const away = normalizeTeamTri(bg?.visitor_team?.abbreviation || '');
              const home = normalizeTeamTri(bg?.home_team?.abbreviation || '');
              return away && home && bg.postponed !== true && bg.status_state !== 'final';
            });
            if (!bdlGames.length) return;
            const playerLookup = await ensureBdlPlayersLookup(apiKey, 2600);
            let updatedAny = false;
            for (const bg of bdlGames.slice(0, 16)) {
              const lastAt = bdlGameHydratedAt.get(bg.id) || 0;
              if (now().getTime() - lastAt < 18 * 60 * 1000) continue;
              const away = normalizeTeamTri(bg?.visitor_team?.abbreviation || '');
              const home = normalizeTeamTri(bg?.home_team?.abbreviation || '');
              const gameKey = `${away}-${home}`;
              const pRes = await bdlGetStepped('/v2/odds/player_props', [['game_id', String(bg.id)]], apiKey, {
                paceMs: 2800,
                maxRetries: 2,
              });
              rawBdlEvidence.observeOdds(bg.id,pRes);
              lastBdlOddsStatus = pRes.status;
              if (pRes.status === 401 || pRes.status === 403) {
                bdlAltOverByGameKey.clear();
                bdlRegularByGameKey.clear();
                bdlAltOverGameAt.clear();
                break;
              }
              if (pRes.ok) {
                const observedAtMs = now().getTime();
                bdlGameHydratedAt.set(bg.id, observedAtMs);
                const added = parseBdlGamePropsInto({
                  bg,
                  away,
                  home,
                  gameKey,
                  eg: null,
                  propsData: pRes.json?.data,
                  playerLookup,
                  observedAtMs,
                });
                if (added > 0) {
                  updatedAny = true;
                  onAltLinesUpdated();
                }
              }
            }
            if (updatedAny) onAltLinesUpdated();
          } catch {
            // Keep serving verified slate safely
          } finally {
            bdlAutopilotInflight = null;
          }
        })();
      }
    }

    return {
      games: activeEvents,
      externalProps,
      bdlAltOverMap,
      bdlRegularMap,
      analytics,
      rosters,
      fetchedAt: new Date(nowMs).toISOString(),
      liveSource: externalProps.length ? 'live-nba-slate' : apiKey ? 'balldontlie+espn' : 'espn+research',
    };
  }

  async function getExternalSlate(nowMs, force = false) {
    if (!force && cachedExternal && nowMs - cachedExternalAt < ttlMs) return cachedExternal;
    if (!inflightExternal) {
      inflightExternal = refreshExternalSlate(nowMs)
        .then(res => {
          // No ESPN games or thin stats means ESPN didn't answer: look again in a minute, and keep the last full slate.
          const linked = r => (r?.games || []).filter(g => g.espnGameId).length;
          const thin = res.analytics?.weak === true || ((res.games || []).length > 0 && !linked(res));
          const stamp = thin ? nowMs - ttlMs + RETRY_WEAK_MS : nowMs;
          if (thin && linked(cachedExternal) && !linked(res)) {
            cachedExternalAt = stamp;
            inflightExternal = null;
            return cachedExternal;
          }
          cachedExternal = res;
          cachedExternalAt = stamp;
          inflightExternal = null;
          return res;
        })
        .catch(() => {
          inflightExternal = null;
          return cachedExternal || {
            games: [],
            externalProps: [],
            bdlAltOverMap: new Map(),
            bdlRegularMap: new Map(),
            analytics: {
              teamPace: new Map(),
              dvpRanks: new Map(),
              zoneDefenseRanks: new Map(),
              playerZoneTotals: new Map(),
              playerLogsById: new Map(),
              playerLogsByKey: new Map(),
              playerMeta: new Map(),
            },
            rosters: { byId: new Map(), byKey: new Map() },
            fetchedAt: new Date(nowMs).toISOString(),
            liveSource: 'fallback',
          };
        });
    }
    // Stale-while-revalidate: serve last verified slate immediately while background refresh runs
    if (!force && cachedExternal) return cachedExternal;
    return inflightExternal;
  }

  async function buildSlate({ kv, testerCards = [], forceRefresh = false } = {}) {
    const startMs = now().getTime();
    const [researchDoc, tiffanyMarkets, ext] = await Promise.all([
      kv ? kv.get('research/latest') : null,
      kv ? kv.get('blt/markets') : [],
      getExternalSlate(startMs, forceRefresh),
    ]);
    const nowDate = now();
    const nowMs = Math.max(startMs, nowDate.getTime());

    const siteCandidates = extractSitePropCandidates({
      researchDoc,
      testerCards,
      tiffanyMarkets: Array.isArray(tiffanyMarkets) ? tiffanyMarkets : [],
      nowMs,
    });

    const mergedMap = new Map();
    const overAltPool = new Map();
    const regularQuotePool = new Map();
    if (ext.bdlAltOverMap instanceof Map) {
      for (const [k, list] of ext.bdlAltOverMap.entries()) {
        overAltPool.set(k, [...list]);
      }
    }
    if (ext.bdlRegularMap instanceof Map) {
      for (const [k, list] of ext.bdlRegularMap.entries()) {
        regularQuotePool.set(k, [...list]);
      }
    }
    // Overlay live background-hydrated BALLDONTLIE quotes only when fresh and authorized (fail closed on stale/401)
    if (lastBdlOddsStatus !== 401 && lastBdlOddsStatus !== 403) {
      for (const [gKey, perGameMap] of bdlAltOverByGameKey.entries()) {
        const hydratedAt = bdlAltOverGameAt.get(gKey) || 0;
        if (nowMs - hydratedAt > BDL_ALT_MAX_AGE_MS) {
          bdlAltOverByGameKey.delete(gKey);
          bdlRegularByGameKey.delete(gKey);
          bdlAltOverGameAt.delete(gKey);
          continue;
        }
        for (const [k, list] of perGameMap.entries()) {
          overAltPool.set(k, [...list]);
        }
      }
      for (const [gKey, perGameRegMap] of bdlRegularByGameKey.entries()) {
        const hydratedAt = bdlAltOverGameAt.get(gKey) || 0;
        if (nowMs - hydratedAt > BDL_ALT_MAX_AGE_MS) {
          bdlRegularByGameKey.delete(gKey);
          continue;
        }
        for (const [k, list] of perGameRegMap.entries()) {
          regularQuotePool.set(k, [...list]);
        }
      }
    }
    const pushAltPool = prop => {
      if (!prop || prop.side !== 'over' || !Number.isFinite(prop.line) || !prop.decimalOdds) return;
      const gKey = prop.gameKey || parseMatchupCode(prop.game || '')?.gameKey || prop.game || '';
      if (!prop.playerKey || !gKey || !prop.market) return;
      const k = `${prop.playerKey}|${gKey}|${prop.market}`;
      const list = overAltPool.get(k) || [];
      list.push({
        line: prop.line,
        side: 'over',
        decimalOdds: prop.decimalOdds,
        americanOdds: prop.americanOdds || null,
        bookmaker: prop.bookmaker || null,
        source: prop.source || 'Live Slate',
        ...(prop.providerQuote ? readOnlyQuoteFields(prop.providerQuote, nowMs) : {}),
      });
      overAltPool.set(k, list);
    };

    for (const c of siteCandidates) {
      const key = `${c.playerKey}|${c.gameKey || c.game}|${c.market}|${c.side}|${c.line}`;
      mergedMap.set(key, { ...c });
      pushAltPool(c);
    }
    for (const ep of ext.externalProps || []) {
      pushAltPool(ep);
      const key = `${ep.playerKey}|${ep.gameKey || ep.game}|${ep.market}|${ep.side}|${ep.line}`;
      if (mergedMap.has(key)) {
        const cur = mergedMap.get(key);
        if (!cur.decimalOdds || (ep.decimalOdds && ep.decimalOdds > cur.decimalOdds)) {
          cur.decimalOdds = ep.decimalOdds;
          cur.americanOdds = ep.americanOdds;
          cur.bookmaker = ep.bookmaker || cur.bookmaker;
          Object.assign(cur, readOnlyQuoteFields(ep.providerQuote, nowMs));
        }
        if (!cur.espnGameId && ep.espnGameId) cur.espnGameId = ep.espnGameId;
        if (!cur.espnPlayerId && ep.espnPlayerId) cur.espnPlayerId = ep.espnPlayerId;
        if (!cur.team && ep.team) cur.team = ep.team;
        if (!cur.position && ep.position) cur.position = ep.position;
        if (ep.questionable) { cur.questionable = true; cur.availability = 'Q'; }
      } else {
        mergedMap.set(key, { ...ep });
      }
    }

    const gamesMap = new Map();
    for (const g of ext.games || []) {
      const awayPace = ext.analytics.teamPace.get(g.away) || null;
      const homePace = ext.analytics.teamPace.get(g.home) || null;
      gamesMap.set(g.gameKey, {
        gameKey: g.gameKey,
        label: g.label,
        away: g.away,
        home: g.home,
        tipISO: g.tipISO,
        espnGameId: g.espnGameId || null,
        state: g.state || 'pre',
        paceL10: {
          away: awayPace?.l10 ?? null,
          home: homePace?.l10 ?? null,
          game: awayPace?.l10 && homePace?.l10 ? Math.round(((awayPace.l10 + homePace.l10) / 2) * 10) / 10 : null,
        },
        paceL5: {
          away: awayPace?.l5 ?? null,
          home: homePace?.l5 ?? null,
          game: awayPace?.l5 && homePace?.l5 ? Math.round(((awayPace.l5 + homePace.l5) / 2) * 10) / 10 : null,
        },
      });
    }

    const enrichedProps = [];
    for (const row of mergedMap.values()) {
      const rMeta = ext.rosters?.byKey?.get(row.playerKey);
      if (rMeta?.status === 'Out') continue;
      const pMeta = ext.analytics.playerMeta.get(row.playerKey);

      const espnPlayerId = row.espnPlayerId || rMeta?.espnPlayerId || pMeta?.espnPlayerId || null;
      const team = row.team || rMeta?.team || pMeta?.team || '';
      const position = row.position || rMeta?.position || pMeta?.position || 'G';
      const verifiedPosition =
        row.verifiedPosition !== undefined
          ? row.verifiedPosition
          : (verifiedPosBucket(row.position) || rMeta?.verifiedPosition || pMeta?.verifiedPosition || null);
      const questionable = Boolean(row.questionable || rMeta?.questionable);

      const parsed = parseMatchupCode(row.game);
      const away = row.away || parsed?.away || '';
      const home = row.home || parsed?.home || '';
      const gameKey = row.gameKey || parsed?.gameKey || (away && home ? `${away}-${home}` : row.game);

      if (away && home && !gamesMap.has(gameKey)) {
        const awayPace = ext.analytics.teamPace.get(away) || null;
        const homePace = ext.analytics.teamPace.get(home) || null;
        gamesMap.set(gameKey, {
          gameKey,
          label: `${away} @ ${home}`,
          away,
          home,
          tipISO: row.tipISO || null,
          espnGameId: row.espnGameId || null,
          state: 'pre',
          paceL10: {
            away: awayPace?.l10 ?? null,
            home: homePace?.l10 ?? null,
            game: awayPace?.l10 && homePace?.l10 ? Math.round(((awayPace.l10 + homePace.l10) / 2) * 10) / 10 : null,
          },
          paceL5: {
            away: awayPace?.l5 ?? null,
            home: homePace?.l5 ?? null,
            game: awayPace?.l5 && homePace?.l5 ? Math.round(((awayPace.l5 + homePace.l5) / 2) * 10) / 10 : null,
          },
        });
      }

      const resolvedTeam = team && [away, home].includes(team) ? team : away || team;
      const opp = resolvedTeam && away && home ? (resolvedTeam === away ? home : away) : row.opp || '';
      const gInfo = gamesMap.get(gameKey);

      const teamPaceObj = resolvedTeam ? ext.analytics.teamPace.get(resolvedTeam) : null;
      const oppPaceObj = opp ? ext.analytics.teamPace.get(opp) : null;
      const paceL10 = row.paceL10 || (teamPaceObj?.l10 && oppPaceObj?.l10 ? { team: teamPaceObj.l10, opp: oppPaceObj.l10 } : null);
      const paceL5 = row.paceL5 || (teamPaceObj?.l5 && oppPaceObj?.l5 ? { team: teamPaceObj.l5, opp: oppPaceObj.l5 } : null);

      const broadPos = position === 'PG' || position === 'SG' ? 'G' : position === 'SF' || position === 'PF' ? 'F' : position;
      const dvp = opp
        ? (ext.analytics.dvpRanks.get(`${opp}|${position}|${row.market}`) ||
           ext.analytics.dvpRanks.get(`${opp}|${broadPos}|${row.market}`) ||
           null)
        : null;

      // Strict non-substituted, unscaled 30-team DvP coverage for Tough Matchup verification
      const exactDvp = opp && verifiedPosition
        ? (ext.analytics.dvpRanks.get(`${opp}|${verifiedPosition}|${row.market}`) || null)
        : null;
      const dvpVerified = row.dvpVerified !== undefined
        ? row.dvpVerified
        : (exactDvp
            ? {
                opp,
                position: verifiedPosition,
                market: row.market,
                season: exactDvp.season || inferRegularSeasonTag(nowDate.getTime()),
                oppGames: exactDvp.oppGames ?? null,
                teamsRanked: exactDvp.teamsRanked ?? null,
                unscaledRank: exactDvp.unscaledRank ?? null,
                scaled: Boolean(exactDvp.scaled),
              }
            : null);

      // Build 6-zone player attempt profile + opponent zone FG% allowed rank
      let zones = row.zones || null;
      if (!zones && espnPlayerId && opp && ext.analytics.playerZoneTotals.has(espnPlayerId)) {
        const pZones = ext.analytics.playerZoneTotals.get(espnPlayerId);
        const built = {};
        for (const z of CK_ZONES) {
          const att = pZones[z.id]?.fga || 0;
          const made = pZones[z.id]?.fgm || 0;
          const defZ = ext.analytics.zoneDefenseRanks.get(`${opp}|${z.id}`);
          if (att > 0 || defZ) {
            built[z.id] = {
              fga: att,
              fgm: made,
              oppFgPct: defZ?.oppFgPct ?? null,
              oppRank: defZ?.rank ?? null,
            };
          }
        }
        if (Object.keys(built).length) zones = built;
      }

      let logs = Array.isArray(row.logs) && row.logs.length ? row.logs : [];
      const rawLogs = (espnPlayerId && ext.analytics.playerLogsById.get(espnPlayerId)) || ext.analytics.playerLogsByKey.get(row.playerKey);
      if (!logs.length && Array.isArray(rawLogs) && rawLogs.length) {
        logs = rawLogs.map(item => ({
          date: item.date,
          opp: item.opp || '',
          minutes: Math.round(item.minutes * 10) / 10,
          stat: statForMarket(row.market, item.box),
          pts: typeof item.box?.pts === 'number' ? item.box.pts : null,
          ra:
            typeof item.box?.reb === 'number' && typeof item.box?.ast === 'number'
              ? item.box.reb + item.box.ast
              : null,
        }));
      }

      const altPoolKey = `${row.playerKey}|${gameKey}|${row.market}`;
      const altCandidates = [
        ...(overAltPool.get(altPoolKey) || []),
        ...(Array.isArray(row.altLines) ? row.altLines : []),
      ];
      for (const candidate of altCandidates) {
        if (candidate.source === 'BALLDONTLIE' || candidate.providerQuote) {
          // Candidate objects may be cached; don't turn cache hydration into a new provider timestamp.
          Object.assign(candidate, readOnlyQuoteFields(lastBdlOddsStatus === 401 || lastBdlOddsStatus === 403 ? null : candidate.providerQuote, nowMs));
        }
      }
      if (row.providerQuote) {
        Object.assign(row, readOnlyQuoteFields(lastBdlOddsStatus === 401 || lastBdlOddsStatus === 403 ? null : row.providerQuote, nowMs));
      }
      if (!row.providerQuote) {
        const regKey = `${row.playerKey}|${gameKey}|${row.market}|${row.side}|${row.line}`;
        const vendor = String(row.bookmaker || '').trim().toLowerCase();
        const tipMs = Date.parse(row.tipISO || gamesMap.get(gameKey)?.tipISO || '');
        const regCands = vendor && team && Number.isFinite(tipMs) &&
          lastBdlOddsStatus !== 401 && lastBdlOddsStatus !== 403
          ? (regularQuotePool.get(regKey) || [])
              .map(c => ({ ...c, active: readOnlyQuoteFields(c.providerQuote, nowMs).providerQuote }))
              .filter(c => c.active && c.team === team && Date.parse(c.providerTipISO) === tipMs &&
                String(c.vendor || '').trim().toLowerCase() === vendor &&
                c.decimalOdds === row.decimalOdds && c.americanOdds === row.americanOdds)
          : [];
        const identities = new Set(regCands.map(c => [c.active.providerEventId,c.active.providerPlayerId].join('|')));
        // The display line, price and bookmaker remain EXACTLY unchanged.
        // Source identity is still provider-specific; not settlement authority.
        if (identities.size === 1) {
          regCands.sort((a,b)=>Date.parse(b.active.quotedAt)-Date.parse(a.active.quotedAt));
          Object.assign(row, readOnlyQuoteFields(regCands[0].active, nowMs));
        }
      }
      const regularL10 = computeExactLineLastTen(logs, row.line, row.side);
      const queenAltLine =
        row.side === 'over'
          ? (row.queenAltLine ||
             findClosestQueenAltLine(row.line, altCandidates, {
               preferredVendor: row.bookmaker || null,
               market: row.market,
               logs,
             }) ||
             null)
          : null;

      const preScored = scorePropRow(
        {
          ...row,
          team: resolvedTeam,
          opp,
          position,
          verifiedPosition,
          questionable,
          availability: questionable ? 'Q' : '',
          away,
          home,
          gameKey,
          espnGameId: row.espnGameId || gInfo?.espnGameId || null,
          espnPlayerId,
          tipISO: row.tipISO || gInfo?.tipISO || null,
          dvpRank: row.dvpRank ?? dvp?.rank ?? null,
          dvpAllowed: row.dvpAllowed ?? dvp?.allowedPerGame ?? null,
          dvpVerified,
          zones,
          paceL10,
          paceL5,
          logs,
          regularL10,
          queenAltLine,
        },
        { paceWindow: 10, includePace: true }
      );
      if (queenAltLine && !preScored.queenAltLine) preScored.queenAltLine = queenAltLine;
      if (regularL10 && !preScored.regularL10) preScored.regularL10 = regularL10;
      enrichedProps.push(preScored);
    }

    const propCountByGame = new Map();
    for (const p of enrichedProps) {
      if (p.gameKey) propCountByGame.set(p.gameKey, (propCountByGame.get(p.gameKey) || 0) + 1);
    }
    const games = [...gamesMap.values()]
      .map(g => ({ ...g, propCount: propCountByGame.get(g.gameKey) || 0 }))
      .sort((a, b) =>
        ((b.propCount > 0 ? 1 : 0) - (a.propCount > 0 ? 1 : 0)) ||
        String(a.tipISO || '9999').localeCompare(String(b.tipISO || '9999')) ||
        a.label.localeCompare(b.label)
      );

    const rosterPositions = {};
    const espnPlayerIds = {};
    if (ext.rosters?.byKey instanceof Map) {
      for (const info of ext.rosters.byKey.values()) {
        const normName = String(info.name || '')
          .normalize('NFKD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '');
        if (!normName) continue;
        if (info.verifiedPosition) rosterPositions[normName] = info.verifiedPosition;
        if (info.espnPlayerId) espnPlayerIds[normName] = info.espnPlayerId;
      }
    }

    return {
      generatedAt: nowDate.toISOString(),
      fetchedAt: ext.fetchedAt,
      autoRefreshMinutes: Math.round(ttlMs / 60000),
      liveSource: ext.liveSource,
      games,
      props: enrichedProps,
      rosterPositions,
      espnPlayerIds,
      counts: {
        games: games.length,
        totalProps: enrichedProps.length,
        overProps: enrichedProps.filter(p => p.side === 'over').length,
        underProps: enrichedProps.filter(p => p.side === 'under').length,
        coinEligibleProps: enrichedProps.filter(p => p.coinEligible).length,
        altLineProps: enrichedProps.filter(p => p.queenAltLine).length,
        bdlAltGamesHydrated: bdlAltOverByGameKey.size,
        bdlOddsStatus: lastBdlOddsStatus,
      },
    };
  }

  // The last verified roster already in memory, or nothing. Never fetches.
  const cachedRosterRows = () => (cachedRosters?.byId instanceof Map ? [...cachedRosters.byId.values()] : []);

  // Internal evidence only, never serialised by buildSlate or the public API.
  const readExistingRawBdlEvidence=()=>getBdlKey()?rawBdlEvidence.read():null;
  return { buildSlate, getExternalSlate, cachedRosterRows, readExistingRawBdlEvidence };
}
