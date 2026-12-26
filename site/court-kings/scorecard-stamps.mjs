// Presentation for the BLOWOUT and FOURTH-QUARTER GHOSTED stamps on Top Prop Results / Signal Results.
// The rules live in blowout-analytics.mjs; this file only feeds them verified facts and draws the outcome.
import { summarizeWithBlowoutExclusion } from './blowout-analytics.mjs';

const DECIDED = ['hit', 'miss', 'push'];
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pct = v => (v == null ? '—' : `${v.toFixed(1)}%`);

// Text labels are never parsed for a score: only the server's verified score and quarter record count.
function verifiedInput(row) {
  const decided = DECIDED.includes(row?.grade);
  const score = decided ? row.verifiedScore : null;
  const quarter = decided ? row.quarterRecord : null;
  return {
    grade: row?.grade || 'pending',
    finalMargin: score?.finalMargin ?? null,
    gameId: row?.espnGameId ?? null,
    playerId: row?.espnPlayerId ?? null,
    quarterRecords: quarter ? [quarter] : [],
  };
}

export function analyzeStamps(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const result = summarizeWithBlowoutExclusion(list.map(verifiedInput));
  const byRow = new Map(list.map((row, i) => [row.snapshotKey, result.annotated[i]]));
  const games = new Set(list.filter((_, i) => result.annotated[i].blowoutAnalytics.isBlowout).map(r => String(r.espnGameId || r.gameKey)));
  const decidedRows = result.annotated.filter(a => DECIDED.includes(a.grade));
  // Separate analytics count: also leaves out verified fourth-quarter ghosted rows, hits and misses alike.
  const left = (hit, a) => a.grade === hit && (a.blowoutAnalytics.isBlowout || a.ghostedAnalytics.isGhosted);
  const alsoGhosted = { excludedHits: decidedRows.filter(a => left('hit', a)).length, excludedMisses: decidedRows.filter(a => left('miss', a)).length };
  const hits = result.raw.hits - alsoGhosted.excludedHits;
  const decided = result.raw.decided - alsoGhosted.excludedHits - alsoGhosted.excludedMisses;
  Object.assign(alsoGhosted, { hits, decided, hitRatePct: decided > 0 ? Math.round((hits / decided) * 1000) / 10 : null });
  return {
    ...result,
    alsoGhosted,
    blowoutGames: games.size,
    q4Unknown: decidedRows.filter(a => a.ghostedAnalytics.analyticsClass === 'unknown_unclassified').length,
    flags(row) {
      const hit = byRow.get(row?.snapshotKey);
      return {
        blowout: hit?.blowoutAnalytics.isBlowout && hit?.grade === 'miss' ? hit.blowoutAnalytics.finalMargin : null,
        ghosted: hit?.ghostedAnalytics.isGhosted === true && hit?.grade === 'miss',
      };
    },
  };
}

export function renderStampArt({ blowout, ghosted }) {
  if (blowout === null && !ghosted) return '';
  return `<div class="cks-stamps${blowout !== null && ghosted ? ' is-both' : ''}" aria-hidden="true">${
    blowout !== null ? '<img src="/court-kings/scorecard-art/stamp-blowout.webp" alt="" width="640" height="294" loading="lazy" data-stamp="blowout">' : ''
  }${ghosted ? '<img src="/court-kings/scorecard-art/stamp-q4-ghosted.webp" alt="" width="640" height="297" loading="lazy" data-stamp="q4-ghosted">' : ''}</div>`;
}

// Every hit gets the HIT stamp in the top right corner, blowout or not. Loss stamps only ever go on misses.
export function renderHitStamp(row) {
  if (row?.grade !== 'hit') return '';
  return `<div class="cks-stamps is-hit" aria-hidden="true"><img class="cks-neon-hit" src="/court-kings/scorecard-art/stamp-hit.webp" alt="" width="480" height="377" loading="lazy" data-stamp="hit"></div>`;
}

export function renderStampNotes({ blowout, ghosted }) {
  if (blowout === null && !ghosted) return '';
  return `<div class="cks-stamp-notes">${
    blowout !== null ? `<span data-testid="ck-stamp-blowout">Blowout: won by ${blowout}</span>` : ''
  }${ghosted ? '<span data-testid="ck-stamp-q4-ghosted">Played earlier, 0:00 in the 4th quarter</span>' : ''}</div>`;
}

// The live record for the day on screen (owner, 27 Dec 2026). Pending picks are counted in their own box and never in the rate.
// No title: just the three numbers.
export function renderLiveRecord(summary) {
  if (!summary?.total) return '';
  const { hits, misses, pending, hitRatePct } = summary;
  return `
      <section class="cks-adjusted cks-live" aria-label="${pending ? 'Live hit rate' : 'Hit rate'}" data-testid="ck-live-record">
        <dl>
          <div><dt>${pending ? '<i class="cks-live-dot" aria-hidden="true"></i>Live hit rate' : 'Hit rate'}</dt><dd data-testid="ck-live-rate">${pct(hitRatePct)}</dd><dd>${pending ? 'so far' : 'final'}</dd></div>
          <div><dt>Results</dt><dd class="cks-live-hit" data-testid="ck-live-hits">${plural(hits, 'hit')}</dd><dd class="cks-live-miss" data-testid="ck-live-misses">${plural(misses, 'miss', 'misses')}</dd></div>
          <div><dt>Pending</dt><dd data-testid="ck-live-pending">${pending}</dd><dd>${pending ? 'not counted yet' : 'all settled'}</dd></div>
        </dl>
      </section>`;
}
