// COURT KINGZ — Symmetric Game-Level BLOWOUT Analytics Classifier (Top Prop Results & Signal Results ONLY)
// Isolated module (not activated in production until Admin approves final threshold & Dot hands over the real PNG).
// NEVER alters official results, HIT/MISS/VOID grades, Ladder progression, balances, Pro slips, or refunds.

export const BLOWOUT_MARGIN_THRESHOLD = 20;
export const BLOWOUT_ANALYTICS_CODE = 'blowout_excluded';
export const BLOWOUT_RULE_ID = 'official_final_margin_gte_20';

/**
 * Extracts verified absolute final score margin from a completed scorecard entry.
 * Returns null when final score is missing, pending, or unparseable (never guesses).
 */
export function parseOfficialFinalMargin(entry) {
  if (!entry || typeof entry !== 'object') return null;
  if (entry.grade === 'pending') return null;

  const explicit = Number(entry.finalMargin);
  if (Number.isFinite(explicit) && explicit >= 0) {
    return Math.round(explicit);
  }

  const away = Number(entry.awayScore);
  const home = Number(entry.homeScore);
  if (Number.isFinite(away) && Number.isFinite(home) && away >= 0 && home >= 0) {
    return Math.abs(Math.round(home - away));
  }

  const label = typeof entry.finalScoreLabel === 'string' ? entry.finalScoreLabel.trim() : '';
  if (label) {
    // Matches e.g. "Final: DEN 98 – LAL 121", "DEN 98 - LAL 121", "98-121"
    const m = label.match(/(\d{2,3})\s*(?:[-–—]|@|\s+[A-Z]{2,4}\s+)\s*(?:[A-Z]{2,4}\s+)?(\d{2,3})/);
    if (m) {
      const s1 = Number(m[1]);
      const s2 = Number(m[2]);
      if (Number.isFinite(s1) && Number.isFinite(s2)) {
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
 * non-blowout summary with explicit denominators, excluded counts, and methodology.
 */
export function summarizeWithBlowoutExclusion(entries = [], { threshold = BLOWOUT_MARGIN_THRESHOLD } = {}) {
  const list = Array.isArray(entries) ? entries : [];
  const minMargin = Number.isFinite(Number(threshold)) && Number(threshold) > 0
    ? Number(threshold)
    : BLOWOUT_MARGIN_THRESHOLD;

  const keptRows = [];
  const excludedRows = [];
  let missingMarginCount = 0;

  const annotated = list.map(entry => {
    const blowout = classifyBlowoutAnalytics(entry, { threshold: minMargin });
    const isDecided = entry?.grade === 'hit' || entry?.grade === 'miss';
    if (blowout.isBlowout) {
      excludedRows.push(entry);
    } else {
      keptRows.push(entry);
      if (isDecided && !blowout.marginAvailable) missingMarginCount += 1;
    }
    return { ...entry, blowoutAnalytics: blowout };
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
    annotated,
    methodology: `Symmetric game-level analytics view excluding all completed rows (both hits and misses) from games with official final margin >= ${minMargin} points. Raw HIT/MISS/VOID records, Ladder progression, Pro slips, and balances remain unchanged.`,
  };
}
