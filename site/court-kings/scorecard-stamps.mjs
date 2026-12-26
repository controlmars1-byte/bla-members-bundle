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

// `withGhosted` is Top Prop Results only: Signal Results keeps the blowout view alone.
export function renderAdjustedPanel(a, scope, { withGhosted = false } = {}) {
  if (!a.raw.decided) return '';
  const { raw, analyticNonBlowout: adj, excluded, alsoGhosted: g } = a;
  const showGhosted = withGhosted && a.ghostedSummary.ghostedCount > 0;
  return `
      <section class="cks-adjusted" aria-label="Blowout-adjusted view" data-testid="ck-blowout-adjusted">
        <h3>Blowout-adjusted view</h3>
        <p class="cks-adjusted-scope">${scope} · for research only</p>
        <dl>
          <div><dt>Full record</dt><dd data-testid="ck-adj-raw">${pct(raw.hitRatePct)}</dd><dd>${raw.hits} of ${raw.decided} hit</dd></div>
          <div><dt>Without blowouts</dt><dd data-testid="ck-adj-rate">${pct(adj.hitRatePct)}</dd><dd>${adj.hits} of ${adj.decided} hit</dd></div>
          <div><dt>Left out</dt><dd data-testid="ck-adj-excluded">${excluded.decided}</dd><dd>${plural(excluded.hits, 'hit')}, ${plural(excluded.misses, 'miss', 'misses')}</dd></div>${showGhosted ? `
          <div><dt>Without blowouts or ghosted</dt><dd data-testid="ck-adj-ghosted-rate">${pct(g.hitRatePct)}</dd><dd>${g.hits} of ${g.decided} hit</dd></div>` : ''}
        </dl>
        <details>
          <summary>How this works</summary>
          <p>A blowout is a game with an official final margin of ${a.threshold} points or more (${plural(a.blowoutGames, 'game')} here). Every hit and every miss from that game is left out of this view only. The full record above never changes.</p>
          <p>${a.missingMarginCount ? `${plural(a.missingMarginCount, 'decided prop')} had no verified final margin, so ${a.missingMarginCount === 1 ? 'it stays' : 'they stay'} in and ${a.missingMarginCount === 1 ? 'is' : 'are'} not stamped.` : 'Every decided prop here has a verified final margin.'}</p>
          <p>Fourth-Quarter Ghosted means the player appeared earlier and official quarter minutes show 0:00 in the 4th. ${showGhosted ? `It says nothing about why. Only the "Without blowouts or ghosted" number leaves these out: ${plural(g.excludedHits, 'hit')} and ${plural(g.excludedMisses, 'miss', 'misses')} in total with blowouts. Players who sit the 4th often miss, so that number can look better than the full record.` : 'It is context only, removes nothing from any rate and says nothing about why.'} Stamped: ${a.ghostedSummary.ghostedCount}. Not known: ${a.q4Unknown}.</p>
          <p>Neither stamp changes a result, Coins, the Ladder or any slip.</p>
        </details>
      </section>`;
}
