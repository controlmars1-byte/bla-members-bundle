// Private read-only export of today's and upcoming unplayed King and Queen picks.
// Reuses the same King rows, Queen selection, and saved pending results the signed-in dashboard uses.
// Does not change selection rules, grading, or any existing route.

import { createPublicKey, verify } from 'node:crypto';
import { kingPropRows } from './king-props.mjs';
import { queenPicks, queenLeaders } from './queen-signal.mjs';
import {
  DEFAULT_PLAYER_STATS_FILTERS,
  buildPlayerStatsFilterContext,
} from './player-stats.mjs';
import { rankCourtKingsBoard, scorePropRow } from './scoring.mjs';
import { formatEtSlateDate } from './top-group.mjs';
import { keepKingResult } from '../../king-followup.mjs';

export const KING_SIGNAL_LABELS = Object.freeze({
  original: 'Original King Signal',
  'court-v1': "King's Court",
  'court-v2': "King's Court v2",
});

export const EXPORT_PICKS_PATH = '/api/export/picks';
export const EXPORT_SIGNATURE_SKEW_MS = 5 * 60 * 1000;
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export function exportSignaturePayload(timestamp) {
  return `${timestamp}\nGET\n${EXPORT_PICKS_PATH}`;
}

export function parseExportVerifyKey(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  try {
    if (text.includes('BEGIN PUBLIC KEY')) return createPublicKey(text);
    const der = Buffer.from(text.replace(/\s+/g, ''), 'base64');
    if (!der.length) return null;
    if (der.length === 32) {
      return createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, der]), format: 'der', type: 'spki' });
    }
    return createPublicKey({ key: der, format: 'der', type: 'spki' });
  } catch {
    return null;
  }
}

export function verifyExportSignature({ timestamp, signature, verifyKey, nowMs = Date.now() } = {}) {
  const stamp = String(timestamp || '').trim();
  if (!/^[0-9]{10,16}$/.test(stamp)) return false;
  const ts = Number(stamp);
  if (!Number.isSafeInteger(ts) || Math.abs(Number(nowMs) - ts) > EXPORT_SIGNATURE_SKEW_MS) return false;
  const key = parseExportVerifyKey(verifyKey);
  if (!key) return false;
  let sig;
  try {
    sig = Buffer.from(String(signature || '').trim(), 'base64');
  } catch {
    return false;
  }
  if (sig.length !== 64) return false;
  try {
    return verify(null, Buffer.from(exportSignaturePayload(stamp), 'utf8'), key, sig);
  } catch {
    return false;
  }
}

const FINAL_GRADES = new Set(['hit', 'miss', 'push', 'void', 'final']);

const str = value => (typeof value === 'string' ? value : value == null ? '' : String(value));
const num = value => (typeof value === 'number' && Number.isFinite(value) ? value : null);

function quotePrice(quote) {
  if (!quote || typeof quote !== 'object') return null;
  const price = num(quote.decimalOdds);
  return price;
}

function queenAltExport(alt) {
  if (!alt || typeof alt !== 'object') return null;
  const line = num(alt.line);
  if (line == null || line <= 0) return null;
  const price = quotePrice(alt);
  return price == null ? { line } : { line, price };
}

function storedOdds(row, alt) {
  const src = alt && typeof alt === 'object' ? alt : row;
  const out = {};
  const decimalOdds = num(src?.decimalOdds) ?? num(row?.decimalOdds);
  const americanOdds = str(src?.americanOdds || row?.americanOdds).trim();
  const bookmaker = str(src?.bookmaker || row?.bookmaker).trim();
  if (decimalOdds != null) out.decimalOdds = decimalOdds;
  if (americanOdds) out.americanOdds = americanOdds;
  if (bookmaker) out.bookmaker = bookmaker;
  return out;
}

function matchDateOf(row) {
  const tip = Date.parse(row?.tipISO);
  if (Number.isFinite(tip)) return formatEtSlateDate(tip);
  const date = str(row?.date).trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : '';
}

function isFinalPick(row) {
  const grade = str(row?.grade || row?.result || '').trim().toLowerCase();
  if (FINAL_GRADES.has(grade)) return true;
  if (row?.officialFinal === true) return true;
  return false;
}

function isUnplayed(row, nowMs) {
  if (!row || isFinalPick(row)) return false;
  if (row.gameState && row.gameState !== 'pre') return false;
  const tip = Date.parse(row.tipISO);
  if (Number.isFinite(tip) && tip <= nowMs) return false;
  return true;
}

function pickId(row, section) {
  return str(row?.id || row?.snapshotKey || [section, row?.player, row?.market, row?.side, row?.line, row?.tipISO].join(':'));
}

function kingBadge(rule) {
  return KING_SIGNAL_LABELS[rule] || KING_SIGNAL_LABELS['court-v2'];
}

function projectPick(row, { section, signal, nowMs, queenAlt = null }) {
  if (!isUnplayed(row, nowMs)) return null;
  const alt = queenAltExport(queenAlt || row.queenAltLine);
  const line = num(row.line);
  const pick = {
    id: pickId(row, section),
    section,
    signal,
    player: str(row.player),
    team: str(row.team),
    opponent: str(row.opp || row.opponent),
    game: str(row.game || row.gameKey),
    matchDate: matchDateOf(row),
    tipTime: str(row.tipISO) || null,
    market: str(row.market),
    side: str(row.side || 'over'),
    line,
    status: 'pending',
    ...storedOdds(row, section === 'queen' ? (queenAlt || row.queenAltLine) : null),
  };
  if (alt) pick.queenAltLine = alt;
  return pick;
}

function liveQueenRows(slate, statsData, nowMs) {
  const props = Array.isArray(slate?.props) ? slate.props : [];
  if (!props.length || slate?.stale) return [];
  const now = new Date(nowMs);
  const psContext = buildPlayerStatsFilterContext({
    statsData,
    slate,
    filters: { ...DEFAULT_PLAYER_STATS_FILTERS },
    now,
  });
  const preScored = props
    .filter(r => r && r.status !== 'Out')
    .filter(r => {
      if (!r.tipISO) return true;
      const tip = Date.parse(r.tipISO);
      return !Number.isFinite(tip) || tip > nowMs;
    })
    .map(r => psContext.enrichRow(scorePropRow(r, { paceWindow: 10, includePace: true })));
  const ranked = rankCourtKingsBoard(preScored, {
    includePace: true,
    paceWindow: 10,
    side: 'Over',
    market: 'all',
  }).map(r => {
    const rich = preScored.find(p => p.id === r.id);
    return rich
      ? { ...r, nbaStats: rich.nbaStats, toughEval: rich.toughEval, queenAltLine: r.queenAltLine || rich.queenAltLine || null }
      : r;
  });
  return queenPicks(ranked, {
    postedRows: props,
    includePace: true,
    slateStale: Boolean(slate?.stale),
    nowMs,
    leaders: statsData?.status === 'fresh' ? queenLeaders(statsData) : null,
  });
}

function savedIndex(entries) {
  const byKey = new Map();
  for (const row of Array.isArray(entries) ? entries : []) {
    if (row?.snapshotKey) byKey.set(row.snapshotKey, row);
    if (row?.id) byKey.set(row.id, row);
  }
  return byKey;
}

function mergeSaved(pending, saved) {
  const extra = saved.get(pending?.snapshotKey) || saved.get(pending?.id) || null;
  return extra ? { ...extra, ...pending, queenAltLine: pending.queenAltLine || extra.queenAltLine || null } : pending;
}

/**
 * Builds the export payload from the member slate, season stats, and saved week results.
 * Live King rows come from kingPropRows (same IDs as the signed-in King view, including the v2 follow-up filter).
 * Live Queen rows come from queenPicks. Saved pending King/Queen rows fill picks whose live offer moved.
 */
export function collectExportPicks({
  slate = null,
  statsData = null,
  week = null,
  savedEntries = [],
  nowMs = Date.now(),
} = {}) {
  const picks = [];
  const seen = new Set();
  const add = pick => {
    if (!pick?.id || seen.has(pick.section + ':' + pick.id)) return;
    seen.add(pick.section + ':' + pick.id);
    picks.push(pick);
  };

  const rules = slate?.kingProps?.rules && typeof slate.kingProps.rules === 'object' ? slate.kingProps.rules : {};
  for (const row of kingPropRows(slate, nowMs)) {
    add(projectPick(row, { section: 'king', signal: kingBadge(rules[row.id] || 'original'), nowMs }));
  }

  for (const row of liveQueenRows(slate, statsData, nowMs)) {
    add(projectPick(row, { section: 'queen', signal: 'Queen Alt', nowMs, queenAlt: row.queenAltLine }));
  }

  const saved = savedIndex(savedEntries);
  const pendingKing = (week?.kingHistory || []).filter(r => r?.grade === 'pending' && keepKingResult(r));
  const pendingQueen = (week?.queenHistory || []).filter(r => r?.grade === 'pending');

  for (const pending of pendingKing) {
    const row = mergeSaved(pending, saved);
    add(projectPick(row, {
      section: 'king',
      signal: kingBadge(row.kingRule || 'original'),
      nowMs,
    }));
  }
  for (const pending of pendingQueen) {
    const row = mergeSaved(pending, saved);
    add(projectPick(row, {
      section: 'queen',
      signal: 'Queen Alt',
      nowMs,
      queenAlt: row.queenAltLine,
    }));
  }

  picks.sort((a, b) => String(a.tipTime || '').localeCompare(String(b.tipTime || '')) || a.section.localeCompare(b.section) || a.player.localeCompare(b.player));
  return {
    ok: true,
    generatedAt: new Date(nowMs).toISOString(),
    picks,
  };
}
