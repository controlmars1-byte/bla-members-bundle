// COURT KINGZ — Separate Postgame Prop Scorecard Page (Reachable from Court Kings without adding a main nav tab)
// Displays pre-tip frozen qualifying props graded after the official final.
// Signal views use only explicit pre-tip membership. Official grades, saved lines and original scores are unmodified.

import { beginnerMarketLabel } from '../foundations/experience-mode.js';
import { summarizeScorecard } from './top-group.mjs';

const esc = val =>
  String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

function gradeBadgeMeta(grade, isBeginner) {
  switch (grade) {
    case 'hit':
      return { cls: 'is-hit', label: 'HIT' };
    case 'miss':
      return { cls: 'is-miss', label: 'MISS' };
    case 'push':
      return { cls: 'is-push', label: 'PUSH' };
    case 'void':
      return { cls: 'is-void', label: 'VOID' };
    default:
      return { cls: 'is-pending', label: isBeginner ? 'WAITING FOR FINAL' : 'PENDING' };
  }
}

export function renderPropScorecardHtml({
  scorecardData,
  loading = false,
  error = '',
  signalFilter = '',
  selectedDate = '',
  isBeginner = false,
  renderAvatar = () => '',
} = {}) {
  const data = scorecardData || {
    slateDate: selectedDate || '',
    availableDates: [],
    hits: [],
    allResults: [],
    missingSnapshotGames: [],
    summary: { total: 0, hits: 0, misses: 0, pushes: 0, voids: 0, pending: 0, decided: 0, hitRatePct: null },
  };

  const allEntries = (Array.isArray(data.allResults) ? data.allResults : []).filter(
    e => String(e?.side || '').toLowerCase() !== 'under'
  );
  const summary = summarizeScorecard(allEntries);
  const groups = new Map();
  for (const row of allEntries) {
    const label = row.marketLabel || row.market || 'Other';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(row);
  }
  const markets = Array.from(groups, ([label, rows]) => ({ label, market: rows[0]?.market, ...summarizeScorecard(rows) }))
    .sort((a, b) => b.hits - a.hits || b.decided - a.decided);
  const dates = Array.isArray(data.availableDates) && data.availableDates.length
    ? data.availableDates
    : data.slateDate
      ? [data.slateDate]
      : [];

  const signals = [['rebound','Rebound Signal'], ['steal','Steal Signal'], ['block','Block Signal'], ['king','King Signal'], ['queen','Queen Signal + Alt Lines']];
  const activeSignal = signals.some(([id]) => id === signalFilter) ? signalFilter : '';
  const counts = Object.fromEntries(signals.map(([id]) => [id, {known:0, matched:0}]));
  const visibleRows = activeSignal ? [] : allEntries.slice();
  for (const row of allEntries) {
    const evidence = row.frozenSignalEvidence;
    // Older archives lack this field. Neither current rankings nor final outcomes prove pre-tip membership.
    const captured = Date.parse(evidence?.capturedAt);
    const tip = Date.parse(row.tipISO);
    if (!evidence?.version || evidence.source !== 'pre-tip-snapshot' ||
        !Number.isFinite(captured) || !Number.isFinite(tip) || captured >= tip) continue;
    for (const [id] of signals) {
      const value = evidence.membership?.[id];
      if (typeof value !== 'boolean') continue;
      counts[id].known++;
      if (value) {
        counts[id].matched++;
        if (id === activeSignal) visibleRows.push(row);
      }
    }
  }
  const marketIcons = { pts: 'basket', ast: 'pass', reb: 'rebound', fg3m: 'basket', blk: 'defense', stl: 'defense', pa: 'pass', pr: 'rebound', ra: 'pass', pra: 'combo' };
  const glyphs = {
    basket: '<rect x="3" y="3" width="18" height="11" rx="2"/><path d="M7 12h10l-2 7H9zM10 13l1 5m3-5-1 5"/>',
    pass: '<circle cx="17" cy="7" r="4"/><path d="M13 7h8m-4-4v8M3 15l5-4m-5 4 2-5m3 1-1 5M4 19h11l4-4"/>',
    rebound: '<circle cx="12" cy="14" r="6"/><path d="M6 14h12M12 8v12M5 8l5-5 5 5M10 3v5"/>',
    defense: '<path d="M7 21v-7L4 9l2-2 3 4V4h2v5V3h2v6V4h2v7l2-3 2 1-1 6-3 6z"/>',
    combo: '<path d="M3 20h18M5 16v-4m5 4V8m5 8V5"/><circle cx="19" cy="7" r="3"/>',
  };
  const icon = market => {
    const shape = glyphs[marketIcons[market]] || glyphs.combo;
    return `<svg class="cks-sc-icon" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${shape}</svg>`;
  };

  const hitRateText =
    summary.hitRatePct !== null
      ? `${summary.hitRatePct.toFixed(1)}% (${summary.hits} Hit${summary.hits === 1 ? '' : 's'} / ${summary.decided} Decided)`
      : summary.pending > 0
        ? `Awaiting official finals (0 Decided · ${summary.pending} Pending)`
        : summary.total ? 'No decisions (pushes or voids only)' : 'No pre-tip frozen props yet';

  return `
    <section class="cks-scorecard" data-testid="prop-scorecard-page" aria-labelledby="cks-sc-heading">
      <header class="cks-sc-top">
        <div class="cks-sc-top-left">
          <button type="button" class="cks-btn cks-btn-sm" data-act="close-scorecard" data-testid="ck-back-to-board">
            ← Back to Court Kings
          </button>

        </div>
        <div class="cks-sc-top-right">
          ${dates.length ? `
            <label class="cks-sc-date-label">
              <span>Slate date</span>
              <select class="cks-select" data-act="scorecard-date" data-testid="ck-scorecard-date" aria-label="top-prop results slate date">
                ${dates.map(d => `<option value="${esc(d)}" ${d === (selectedDate || data.slateDate) ? 'selected' : ''}>${esc(d)}</option>`).join('')}
              </select>
            </label>
          ` : ''}
          <button type="button" class="cks-btn cks-btn-sm" data-act="refresh-scorecard" data-testid="ck-refresh-scorecard">
            Refresh Finals
          </button>
        </div>
      </header>

      <div class="cks-sc-title">
        <p>COURT KINGZ • POSTGAME AUDIT</p>
        <h2 id="cks-sc-heading" class="cks-top-prop-results-heading" aria-label="Top-Prop Results">
          <svg class="cks-sc-title-crown" viewBox="0 0 40 28" aria-hidden="true"><path d="M4 6l8 8L20 2l8 12 8-8-4 19H8z" fill="currentColor" stroke="#655018" stroke-width="2"/><path d="M10 21h20" fill="none" stroke="#fff2b7" stroke-width="2"/></svg>
          <span>TOP-PROP</span>
          <span>RESULTS</span>
        </h2>
      </div>
      ${Array.isArray(data.missingSnapshotGames) && data.missingSnapshotGames.length ? `
        <div class="cks-nba-alert" data-testid="ck-missing-snapshot-note" role="status">
          <span>No pre-tip snapshot was recorded before tip-off for <b>${esc(data.missingSnapshotGames.join(', '))}</b>. Post-tip backfilling is disabled so historical audits stay unmanipulated.</span>
          <span class="cks-status-pill cks-status-stale">No Backfill</span>
        </div>
      ` : ''}

      ${!loading && !error && markets.length ? `
        <details class="cks-card-box cks-sc-market-box" open>
          <summary><strong>Overs by market · full slate</strong></summary>
          <div class="cks-sc-market-grid">
            ${markets.map(m => `<div class="cks-sc-market">
              ${icon(m.market)}
              <div>
                <strong>${esc(m.label)}</strong>
                <span>${m.hits} / ${m.decided} decided${m.hitRatePct == null ? '' : ' · ' + m.hitRatePct.toFixed(1) + '%'}</span>
                <span><b>${m.pending} Pending</b> · ${m.misses} missed</span>
              </div>
            </div>`).join('')}
          </div>
        </details>` : ''}
      <div class="cks-sc-bar" data-testid="ck-scorecard-summary">
        <div class="cks-sc-signals" role="group" aria-label="Signal results for the selected slate" data-testid="ck-scorecard-tabs">
          ${signals.map(([id, label]) => {
            const count = counts[id];
            const availability = !count.known ? 'Unavailable' :
              count.known < allEntries.length ? `${count.matched} verified · partial` : `${count.matched} saved`;
            return `<button type="button" class="cks-btn cks-sc-signal" aria-pressed="${activeSignal === id}" data-act="scorecard-signal" data-signal="${id}">
              ${id === 'queen' || id === 'king' ? '<svg viewBox="0 0 24 18" aria-hidden="true"><path fill="currentColor" d="M2 4l6 5 4-7 4 7 6-5-2 11H4zM4 16h16v2H4z"/></svg>' : icon({rebound:'reb',steal:'ast',block:'blk'}[id])}
              <strong>${label}</strong><small>${availability}</small>
            </button>`;
          }).join('')}
        </div>
      </div>

      ${loading ? `
        <div class="cks-card-box"><p role="status" style="margin:0;">Loading frozen pregame snapshots &amp; official finals…</p></div>
      ` : error ? `
        <div class="cks-card-box"><p role="alert" style="margin:0;color:var(--cks-red);">${esc(error)}</p></div>
      ` : !visibleRows.length ? `
        <div class="cks-card-box" data-testid="ck-scorecard-empty">
          <p style="margin:0 0 6px;font-weight:700;">
            ${summary.total && activeSignal && !counts[activeSignal].known
              ? 'No pre-tip signal membership is available for this slate.'
              : summary.total ? 'No verified matches for this signal on the selected slate.' : 'No pre-tip frozen qualifying props for this date.'}
          </p>
          <p class="cks-sub" style="margin:0;">
            Archived lines are not assigned to signals after tip-off. Missing membership is not counted as a hit or miss.
          </p>
        </div>
      ` : `
        <div class="cks-sc-list" data-testid="ck-scorecard-rows">
          ${visibleRows
            .map((row, idx) => {
              const badge = gradeBadgeMeta(row.grade, isBeginner);
              const marketText = isBeginner
                ? beginnerMarketLabel(row.market, row.marketLabel)
                : row.marketLabel;
              const sideText = row.side === 'under' ? 'Under' : 'Over';
              const finalText =
                typeof row.finalStat === 'number'
                  ? `Final: ${row.finalStat}`
                  : row.grade === 'void'
                    ? 'Final: Void / DNP'
                    : 'Final: Pending';
              const checks = Array.isArray(row.passedChecks) ? row.passedChecks : [];
              const scoreText =
                typeof row.originalScore === 'number'
                  ? row.originalScore.toFixed(1)
                  : String(row.originalScore ?? '—');

              return `
                <article
                  class="cks-sc-card is-grade-${esc(row.grade || 'pending')}"
                  data-testid="ck-scorecard-row"
                  data-grade="${esc(row.grade || 'pending')}"
                  data-snapshot-key="${esc(row.snapshotKey)}"
                >
                  <div class="cks-sc-card-main">
                    <div class="cks-sc-rank">#${idx + 1}</div>
                    ${renderAvatar(row)}
                    <div class="cks-sc-info">
                      <div class="cks-sc-player">
                        <strong>${esc(row.player)}</strong>
                        ${row.team ? `<small class="cks-neu">${esc(row.team)}</small>` : ''}
                        <span class="cks-neu">· ${esc(row.game)}</span>
                        ${row.finalScoreLabel ? `<span class="cks-sc-final-game">${esc(row.finalScoreLabel)}</span>` : ''}
                      </div>
                      <div class="cks-sc-line-compare" data-testid="ck-scorecard-line-final">
                        <span class="cks-sc-saved-line">
                          Saved Line: <b class="${row.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${sideText} ${esc(row.line)}</b> ${esc(marketText)}
                        </span>
                        <span class="cks-sc-final-stat ${row.grade === 'hit' ? 'cks-pos' : row.grade === 'miss' ? 'cks-neg' : 'cks-neu'}">
                          <b>${esc(finalText)}</b>
                        </span>
                      </div>
                      <div class="cks-sc-checks">
                        ${checks.map(chk => `<span class="cks-sc-check-pill">✓ ${esc(chk)}</span>`).join('')}
                        <span class="cks-neu" style="font-size:0.76rem;">Frozen pre-tip</span>
                      </div>
                    </div>
                  </div>

                  <div class="cks-sc-card-right">
                    <span class="cks-sc-grade ${badge.cls}" data-testid="ck-scorecard-grade">${esc(badge.label)}</span>
                    <div class="cks-sc-orig-score" data-testid="ck-scorecard-original-score">
                      <small>Pregame Score</small>
                      <strong>${esc(scoreText)}</strong>
                    </div>
                  </div>
                </article>
              `;
            })
            .join('')}
        </div>
      `}
      <details class="cks-sc-audit-note">
        <summary>How this audit works</summary>
        <p><strong>Actual Hit Rate (Hits / Decided):</strong> <span data-testid="ck-scorecard-hitrate">${esc(hitRateText)}</span> · <strong>Frozen Pre-Tip:</strong> <span data-testid="ck-sc-count-total">${summary.total}</span></p>
        <p>Hit rate uses hits and misses only. Small samples can be misleading.</p>
      <p class="cks-sub" style="margin:0 0 12px;">
        ${
          isBeginner
            ? 'Freezes qualifying Top-Group player targets before tip-off with their original pregame score, saved line, and green checks. Pregame scores are never recalculated after tip-off and missing snapshots are never backfilled.'
            : 'Pre-tip frozen qualifying group audit. Ordered highest original pregame Court Kings Score first. Scores are research indicators (never win probabilities), are never recalculated post-tip, and missing historical snapshots are never invented.'
        }
      </p>

      </details>
    </section>
  `;
}
