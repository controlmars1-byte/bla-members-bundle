// COURT KINGZ — Symmetric Game-Level BLOWOUT Analytics Classifier (Top Prop Results & Signal Results ONLY)
// Isolated module (not activated in production until Admin approves final threshold & Dot hands over the real PNG).
// NEVER alters official results, HIT/MISS/VOID grades, Ladder progression, balances, Pro slips, or refunds.

export const BLOWOUT_MARGIN_THRESHOLD = 20;
export const BLOWOUT_ANALYTICS_CODE = 'blowout_excluded';
export const BLOWOUT_RULE_ID = 'official_final_margin_gte_20';

export const GHOSTED_ANALYTICS_CODE = 'fourth_quarter_ghosted';
export const GHOSTED_RULE_ID = 'q1_q3_appeared_and_verified_q4_zero_minutes';
export const GHOSTED_ALLOWED_SOURCES = new Set([
  'balldontlie_pbp',
  'balldontlie_box_quarter',
  'nba_official_box_quarter',
  'verified_crosswalk',
]);

/**
 * Parses an exact playing-time value in seconds (numeric seconds, numeric minutes via isMinutes, or "MM:SS").
 * Returns null if missing, negative, non-finite, or unparseable (never guesses).
 */
export function parseExactDurationSeconds(value, { isMinutes = false } = {}) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    const mmss = trimmed.match(/^(\d{1,2}):(\d{2})$/);
    if (mmss) {
      const mins = Number(mmss[1]);
      const secs = Number(mmss[2]);
      if (Number.isFinite(mins) && Number.isFinite(secs) && mins >= 0 && secs >= 0 && secs < 60) {
        return mins * 60 + secs;
      }
      return null;
    }
    const asNum = Number(trimmed);
    if (!Number.isFinite(asNum) || asNum < 0) return null;
    return isMinutes ? Math.round(asNum * 60) : Math.round(asNum);
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value < 0) return null;
    return isMinutes ? Math.round(value * 60) : Math.round(value);
  }
  return null;
}

function normId(value) {
  if (value === null || value === undefined) return null;
  const s = String(value).trim();
  return s.length > 0 ? s : null;
}

function formatSecondsMMSS(totalSeconds) {
  const s = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Normalizes and deduplicates quarter playing-time records for a single (gameId, playerId).
 * Fails closed on missing/mismatched exact IDs, unverified sources, or conflicting duplicate records.
 */
function resolveVerifiedQuarterRecord(entry) {
  const gameId = normId(entry?.gameId ?? entry?.bdlGameId ?? entry?.nbaGameId);
  const playerId = normId(entry?.playerId ?? entry?.bdlPlayerId ?? entry?.nbaPlayerId);
  if (!gameId || !playerId) {
    return { ok: false, reason: 'missing_exact_identity' };
  }

  const rawRecords = Array.isArray(entry?.quarterRecords)
    ? entry.quarterRecords
    : (entry?.quarterMinutes && typeof entry.quarterMinutes === 'object' ? [entry.quarterMinutes] : []);

  if (rawRecords.length === 0) {
    return { ok: false, reason: 'missing_quarter_level_data' };
  }

  const deduped = [];
  const seenKeys = new Set();

  for (const rec of rawRecords) {
    if (!rec || typeof rec !== 'object') {
      return { ok: false, reason: 'invalid_quarter_record' };
    }
    const recGameId = normId(rec.gameId ?? rec.bdlGameId ?? rec.nbaGameId);
    const recPlayerId = normId(rec.playerId ?? rec.bdlPlayerId ?? rec.nbaPlayerId);
    if (!recGameId || !recPlayerId) {
      return { ok: false, reason: 'missing_record_identity' };
    }
    if (recGameId !== gameId || recPlayerId !== playerId) {
      return { ok: false, reason: 'identity_mismatch' };
    }

    const source = typeof rec.source === 'string' ? rec.source.trim().toLowerCase() : '';
    const sourceAllowed = GHOSTED_ALLOWED_SOURCES.has(source) || rec.nbaOfficialVerified === true;
    if (!sourceAllowed) {
      return { ok: false, reason: 'unverified_source' };
    }

    // Parse Q1-Q3 and Q4 exact seconds (prefer explicit seconds, fall back to exact quarter list or minutes).
    let q1ToQ3Seconds = parseExactDurationSeconds(rec.q1ToQ3Seconds);
    if (q1ToQ3Seconds === null) {
      q1ToQ3Seconds = parseExactDurationSeconds(rec.q1ToQ3Minutes, { isMinutes: true });
    }
    let q4Seconds = parseExactDurationSeconds(rec.q4Seconds);
    if (q4Seconds === null) {
      q4Seconds = parseExactDurationSeconds(rec.q4Minutes, { isMinutes: true });
    }

    if ((q1ToQ3Seconds === null || q4Seconds === null) && Array.isArray(rec.quarters)) {
      let sum13 = 0;
      let has13 = false;
      let q4FromArr = null;
      const seenPeriods = new Set();
      for (const q of rec.quarters) {
        const period = Number(q?.period ?? q?.quarter);
        const sec = q?.seconds !== undefined
          ? parseExactDurationSeconds(q.seconds)
          : parseExactDurationSeconds(q?.minutes, { isMinutes: true });
        if (!Number.isInteger(period) || period < 1 || sec === null) continue;
        const pKey = `${period}:${sec}`;
        if (seenPeriods.has(pKey)) continue; // exact duplicate period entry
        if ([...seenPeriods].some(k => k.startsWith(`${period}:`))) {
          return { ok: false, reason: 'conflicting_duplicate_quarter_records' };
        }
        seenPeriods.add(pKey);
        if (period >= 1 && period <= 3) {
          sum13 += sec;
          has13 = true;
        } else if (period === 4) {
          q4FromArr = sec;
        }
      }
      if (q1ToQ3Seconds === null && has13) q1ToQ3Seconds = sum13;
      if (q4Seconds === null && q4FromArr !== null) q4Seconds = q4FromArr;
    }

    if (q1ToQ3Seconds === null && rec.q1Seconds !== undefined && rec.q2Seconds !== undefined && rec.q3Seconds !== undefined) {
      const s1 = parseExactDurationSeconds(rec.q1Seconds);
      const s2 = parseExactDurationSeconds(rec.q2Seconds);
      const s3 = parseExactDurationSeconds(rec.q3Seconds);
      if (s1 !== null && s2 !== null && s3 !== null) q1ToQ3Seconds = s1 + s2 + s3;
    }

    if (q1ToQ3Seconds === null || q4Seconds === null) {
      return { ok: false, reason: 'incomplete_quarter_minutes' };
    }

    const dedupeKey = `${recGameId}|${recPlayerId}|${q1ToQ3Seconds}|${q4Seconds}|${source}|${rec.nbaOfficialVerified ? '1' : '0'}`;
    if (!seenKeys.has(dedupeKey)) {
      seenKeys.add(dedupeKey);
      deduped.push({
        gameId: recGameId,
        playerId: recPlayerId,
        q1ToQ3Seconds,
        q4Seconds,
        source: source || 'nba_official_box_quarter',
        nbaOfficialVerified: rec.nbaOfficialVerified === true,
      });
    }
  }

  // Exact duplicates collapse cleanly; conflicting Q1-Q3 or Q4 playing-time totals fail closed.
  const first = deduped[0];
  for (let i = 1; i < deduped.length; i += 1) {
    if (deduped[i].q1ToQ3Seconds !== first.q1ToQ3Seconds || deduped[i].q4Seconds !== first.q4Seconds) {
      return { ok: false, reason: 'conflicting_duplicate_quarter_records' };
    }
  }

  return {
    ok: true,
    record: {
      ...first,
      nbaOfficialVerified: deduped.some(r => r.nbaOfficialVerified),
      dedupedCount: rawRecords.length - deduped.length,
    },
  };
}

/**
 * Classifies a single scorecard row for the contextual FOURTH-QUARTER GHOSTED companion stamp.
 * Requires verified actual quarter-level playing time with exact game/player IDs:
 * - Appeared in Q1-Q3 (q1ToQ3Seconds > 0) AND played EXACTLY 0 Q4 seconds (q4Seconds === 0).
 * - Never infers from aggregate minutes or missing rows.
 * - Distinguishes DNP/injury/zero Q1-Q3 appearance and partial Q4 minutes.
 * - Contextual ONLY: never excludes rows from hit-rate calculations and never asserts cause.
 */
export function classifyFourthQuarterGhosted(entry) {
  if (!entry || typeof entry !== 'object') {
    return {
      isGhosted: false,
      verified: false,
      analyticsClass: 'unknown_unclassified',
      reason: 'invalid_entry',
      q1ToQ3Seconds: null,
      q4Seconds: null,
      source: null,
      nbaOfficialVerified: false,
      label: null,
      contextualOnly: true,
      excludesFromHitRate: false,
      rule: GHOSTED_RULE_ID,
    };
  }

  const grade = String(entry.grade || '').toLowerCase();
  if (grade === 'pending') {
    return {
      isGhosted: false,
      verified: false,
      analyticsClass: 'unknown_unclassified',
      reason: 'game_pending',
      q1ToQ3Seconds: null,
      q4Seconds: null,
      source: null,
      nbaOfficialVerified: false,
      label: null,
      contextualOnly: true,
      excludesFromHitRate: false,
      rule: GHOSTED_RULE_ID,
    };
  }

  if (entry.dnp === true || String(entry.status || '').toLowerCase() === 'dnp' || grade === 'void') {
    return {
      isGhosted: false,
      verified: false,
      analyticsClass: 'dnp_or_no_q1_q3_appearance',
      reason: grade === 'void' ? 'void_status' : 'dnp_or_injury',
      q1ToQ3Seconds: 0,
      q4Seconds: 0,
      source: null,
      nbaOfficialVerified: false,
      label: null,
      contextualOnly: true,
      excludesFromHitRate: false,
      rule: GHOSTED_RULE_ID,
    };
  }

  const resolved = resolveVerifiedQuarterRecord(entry);
  if (!resolved.ok) {
    return {
      isGhosted: false,
      verified: false,
      analyticsClass: 'unknown_unclassified',
      reason: resolved.reason,
      q1ToQ3Seconds: null,
      q4Seconds: null,
      source: null,
      nbaOfficialVerified: false,
      label: null,
      contextualOnly: true,
      excludesFromHitRate: false,
      rule: GHOSTED_RULE_ID,
    };
  }

  const { q1ToQ3Seconds, q4Seconds, source, nbaOfficialVerified, dedupedCount } = resolved.record;

  if (q1ToQ3Seconds === 0) {
    return {
      isGhosted: false,
      verified: true,
      analyticsClass: 'dnp_or_no_q1_q3_appearance',
      reason: 'no_q1_q3_appearance',
      q1ToQ3Seconds,
      q4Seconds,
      source,
      nbaOfficialVerified,
      dedupedCount,
      label: null,
      contextualOnly: true,
      excludesFromHitRate: false,
      rule: GHOSTED_RULE_ID,
    };
  }

  if (q4Seconds === 0) {
    return {
      isGhosted: true,
      verified: true,
      analyticsClass: GHOSTED_ANALYTICS_CODE,
      reason: 'appeared_q1_q3_zero_q4',
      q1ToQ3Seconds,
      q4Seconds: 0,
      source,
      nbaOfficialVerified,
      dedupedCount,
      label: `Fourth-quarter ghosted — appeared in Q1–Q3 (${formatSecondsMMSS(q1ToQ3Seconds)}), played 0:00 in Q4`,
      contextualOnly: true,
      excludesFromHitRate: false,
      rule: GHOSTED_RULE_ID,
    };
  }

  return {
    isGhosted: false,
    verified: true,
    analyticsClass: 'played_q4',
    reason: 'positive_q4_minutes',
    q1ToQ3Seconds,
    q4Seconds,
    partialQ4: q4Seconds < 180,
    source,
    nbaOfficialVerified,
    dedupedCount,
    label: null,
    contextualOnly: true,
    excludesFromHitRate: false,
    rule: GHOSTED_RULE_ID,
  };
}

function finiteNonNegScore(v) {
  if (v === null || v === undefined || typeof v === 'boolean') return null;
  if (typeof v === 'string' && v.trim() === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/**
 * Extracts verified absolute final score margin from a completed scorecard entry.
 * Returns null when final score is missing, pending, or unparseable (never guesses, never coerces null to 0).
 */
export function parseOfficialFinalMargin(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (entry.grade === 'pending') return null;

  const explicit = finiteNonNegScore(entry.finalMargin);
  if (explicit !== null) {
    return Math.round(explicit);
  }

  const away = finiteNonNegScore(entry.awayScore);
  const home = finiteNonNegScore(entry.homeScore);
  if (away !== null && home !== null) {
    return Math.abs(Math.round(home - away));
  }

  const label = typeof entry.finalScoreLabel === 'string' ? entry.finalScoreLabel.trim() : '';
  if (label) {
    // Matches e.g. "Final: DEN 98 – LAL 121", "DEN 98 - LAL 121", "98-121", "98–121"
    const m = label.match(/(\d{2,3})\s*(?:[-–—]|@|\s+[A-Z]{2,4}\s+)\s*(?:[A-Z]{2,4}\s+)?(\d{2,3})/);
    if (m) {
      const s1 = finiteNonNegScore(m[1]);
      const s2 = finiteNonNegScore(m[2]);
      if (s1 !== null && s2 !== null) {
        return Math.abs(s1 - s2);
      }
    }
  }
  return null;
}

/**
 * Classifies a single scorecard row using a predeclared, outcome-independent game-level rule.
 * Applied SYMMETRICALLY to ALL completed results in a blowout game (hits, misses, and pushes).
 * Never returns 'push', 'void', or any settlement code as analyticsClass.
 */
export function classifyBlowoutAnalytics(entry, { threshold = BLOWOUT_MARGIN_THRESHOLD } = {}) {
  const minMargin = Number.isFinite(Number(threshold)) && Number(threshold) > 0
    ? Number(threshold)
    : BLOWOUT_MARGIN_THRESHOLD;
  const finalMargin = parseOfficialFinalMargin(entry);

  if (finalMargin === null) {
    return {
      isBlowout: false,
      marginAvailable: false,
      finalMargin: null,
      analyticsClass: 'included_margin_unavailable',
      label: null,
      rule: `official_final_margin_gte_${minMargin}`,
    };
  }

  if (finalMargin >= minMargin) {
    return {
      isBlowout: true,
      marginAvailable: true,
      finalMargin,
      analyticsClass: BLOWOUT_ANALYTICS_CODE,
      label: `Blowout game — final margin ${finalMargin} points`,
      rule: `official_final_margin_gte_${minMargin}`,
    };
  }

  return {
    isBlowout: false,
    marginAvailable: true,
    finalMargin,
    analyticsClass: 'included_non_blowout',
    label: null,
    rule: `official_final_margin_gte_${minMargin}`,
  };
}

function summarizeBucket(rows) {
  let hits = 0;
  let misses = 0;
  let pushes = 0;
  let voids = 0;
  let pending = 0;
  for (const r of rows) {
    const g = String(r?.grade || '').toLowerCase();
    if (g === 'hit') hits += 1;
    else if (g === 'miss') misses += 1;
    else if (g === 'push') pushes += 1;
    else if (g === 'void') voids += 1;
    else pending += 1;
  }
  const decided = hits + misses;
  return {
    total: rows.length,
    hits,
    misses,
    pushes,
    voids,
    pending,
    decided,
    hitRatePct: decided > 0 ? Math.round((hits / decided) * 1000) / 10 : null,
  };
}

/**
 * Produces both the raw unfiltered all-props summary and the separate analytic
 * non-blowout summary with explicit denominators, excluded counts, contextual
 * Fourth-Quarter Ghosted counts (non-excluding), and methodology disclosure.
 */
export function summarizeWithBlowoutExclusion(entries = [], { threshold = BLOWOUT_MARGIN_THRESHOLD } = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const minMargin = Number.isFinite(Number(threshold)) && Number(threshold) > 0
    ? Number(threshold)
    : BLOWOUT_MARGIN_THRESHOLD;

  const keptRows = [];
  const excludedRows = [];
  let missingMarginCount = 0;

  const ghostedSummary = {
    ghostedCount: 0,
    playedQ4Count: 0,
    dnpOrNoQ1Q3Count: 0,
    unknownCount: 0,
    bothBlowoutAndGhostedCount: 0,
    duplicateConflictCount: 0,
    excludesFromHitRate: false,
  };

  const annotated = list.map(entry => {
    const blowout = classifyBlowoutAnalytics(entry, { threshold: minMargin });
    const ghosted = classifyFourthQuarterGhosted(entry);
    const isDecided = entry?.grade === 'hit' || entry?.grade === 'miss';

    if (blowout.isBlowout) {
      excludedRows.push(entry);
    } else {
      keptRows.push(entry);
      if (isDecided && !blowout.marginAvailable) missingMarginCount += 1;
    }

    if (ghosted.isGhosted) {
      ghostedSummary.ghostedCount += 1;
      if (blowout.isBlowout) ghostedSummary.bothBlowoutAndGhostedCount += 1;
    } else if (ghosted.analyticsClass === 'played_q4') {
      ghostedSummary.playedQ4Count += 1;
    } else if (ghosted.analyticsClass === 'dnp_or_no_q1_q3_appearance') {
      ghostedSummary.dnpOrNoQ1Q3Count += 1;
    } else {
      ghostedSummary.unknownCount += 1;
      if (ghosted.reason === 'conflicting_duplicate_quarter_records') {
        ghostedSummary.duplicateConflictCount += 1;
      }
    }

    return {
      ...entry,
      blowoutAnalytics: blowout,
      ghostedAnalytics: ghosted,
    };
  });

  const raw = summarizeBucket(list);
  const analyticNonBlowout = summarizeBucket(keptRows);
  const excluded = summarizeBucket(excludedRows);

  return {
    threshold: minMargin,
    rule: `official_final_margin_gte_${minMargin}`,
    raw,
    analyticNonBlowout,
    excluded,
    missingMarginCount,
    ghostedSummary,
    annotated,
    methodology: `Symmetric game-level analytics view excluding all completed rows (both hits and misses) from games with official final margin >= ${minMargin} points. Fourth-quarter ghosted (Q1–Q3 appearance with verified 0:00 Q4 minutes) is contextual only and does not exclude rows from hit rates. Raw HIT/MISS/VOID records, Ladder progression, Pro slips, and balances remain unchanged.`,
  };
}

