// COURT KINGZ — Separate Postgame Prop Scorecard Page (Reachable from Court Kings without adding a main nav tab)
// Displays pre-tip frozen qualifying props graded after the official final.
// Supports exclusive single-select dual filtering: Elite Props + ONE Signal at a time
// (King Signal, Queen Alt Lines, Rebound Signal, Steal Signal, Block Signal).

import { beginnerMarketLabel } from '../foundations/experience-mode.js';
import { summarizeScorecard } from './top-group.mjs';
import { analyzeStamps, renderAdjustedPanel, renderHitStamp, renderStampArt, renderStampNotes } from './scorecard-stamps.mjs?v=3';

const esc = val =>
  String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// Market drop-downs a member opened stay open when the results refresh.
const openMarkets = new Set();
if (typeof document !== 'undefined') document.addEventListener('toggle', e => {
  const d = e.target;
  if (d?.classList?.contains('cks-sc-market') && d.isConnected) openMarkets[d.open ? 'add' : 'delete'](d.dataset.market);
}, true);
const SIGNAL_CODES = Object.freeze(['King', 'Queen', 'Rebound', 'Steal', 'Block']);
const SIGNAL_DISPLAY_NAMES = Object.freeze({
  King: 'King Signal',
  Queen: 'Queen Alt Lines',
  Rebound: 'Rebound Signal',
  Steal: 'Steal Signal',
  Block: 'Block Signal',
});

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

const dayText = (d, options) => new Intl.DateTimeFormat('en-AU', { timeZone: 'UTC', ...options }).format(new Date(d + 'T00:00:00Z'));
const weekStart = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7)); return t.toISOString().slice(0, 10); };
/** Saved days stacked as months, then weeks (Monday first), then days. The chosen day's month and week start open. */
export function renderDatePicker(dates, selected) {
  const list = [...new Set(dates)].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().reverse();
  const by = (items, key) => items.reduce((m, d) => m.set(key(d), [...(m.get(key(d)) || []), d]), new Map());
  const group = (cls, items, title, body) => `<details class="${cls}" ${items.includes(selected) ? 'open' : ''}><summary>${title}<small>${items.length} day${items.length === 1 ? '' : 's'}</small></summary>${body}</details>`;
  return `<details class="cks-dates" data-testid="ck-scorecard-date">
    <summary aria-label="Choose a results day">${list.includes(selected) ? dayText(selected, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Choose a day'}</summary>
    <div class="cks-dates-panel">${[...by(list, d => d.slice(0, 7))].map(([, month]) => group('cks-dates-month', month, dayText(month[0], { month: 'long', year: 'numeric' }),
      [...by(month, weekStart)].map(([start, week]) => group('cks-dates-week', week, `Week of ${dayText(start, { day: 'numeric', month: 'short' })}`,
        `<div class="cks-dates-days">${week.map(d => `<button type="button" data-act="scorecard-step-date" data-date="${esc(d)}" ${d === selected ? 'aria-current="date"' : ''}>${dayText(d, { weekday: 'short', day: 'numeric', month: 'short' })}</button>`).join('')}</div>`)).join(''))).join('')}</div>
  </details>`;
}

// Says plainly what the 27+ minutes rule took out after the games, and keeps the original record one tap away.
export function renderMinutesNote(rule) {
  if (!rule?.rows?.length) return '';
  const n = g => rule.rows.filter(r => r.grade === g).length, o = rule.original;
  return `<details class="cks-min-note" data-testid="ck-minutes-note">
    <summary>${rule.older ? "Today's rules" : '27+ minutes rule'}: ${rule.rows.length} props taken out after the games (${n('hit')} hits, ${n('miss')} misses)</summary>
    <p>${rule.older ? "This day was saved under earlier rules. These props do not meet today's Elite rules, mostly players averaging under 27 minutes." : 'These players averaged under 27 minutes. The rule was added on 26 December, after these games were played.'} Original record: ${o.hits} of ${o.decided} hit (${o.hitRatePct.toFixed(1)}%).</p>
    <ul>${rule.rows.map(r => `<li>${esc(r.player)}: Over ${esc(r.line)} ${esc(r.marketLabel)}, final ${r.finalStat ?? '—'} · ${esc(String(r.grade || '').toUpperCase())}</li>`).join('')}</ul>
  </details>`;
}
const MIN_SIGNAL_RESULTS = 5;
// Six boxes in place of My Progress. Nothing is guessed: a box with no finished results shows a dash.
export function renderWeekBoxes(week) {
  const rate = t => (t && t.hits + t.misses ? `${Math.round((100 * t.hits) / (t.hits + t.misses))}%` : '—');
  const of = t => (t && t.hits + t.misses ? `${t.hits} of ${t.hits + t.misses} hit` : 'No results yet');
  const best = Object.entries(week?.signals || {})
    .filter(([, t]) => t.hits + t.misses >= MIN_SIGNAL_RESULTS)
    .sort(([, a], [, b]) => b.hits / (b.hits + b.misses) - a.hits / (a.hits + a.misses) || b.hits - a.hits)[0];
  const boxes = [
    ['over70', 'Score 70 and over', rate(week?.over70), of(week?.over70)],
    ['under70', 'Score under 70', rate(week?.under70), of(week?.under70)],
    ['total', 'Hits and misses', week ? `<i class="cks-pos">${Number(week.all?.hits) || 0}</i> / <i class="cks-neg">${Number(week.all?.misses) || 0}</i>` : '—', 'Hits / misses'],
    ['lines', 'Alt line vs regular', `${rate(week?.alt)} / ${rate(week?.regular)}`, 'Same Queen props'],
    ['best', 'Best signal', best ? esc(SIGNAL_DISPLAY_NAMES[best[0]] || best[0]) : '—', best ? `${rate(best[1])} · ${of(best[1])}` : 'Needs 5 results'],
    ['pending', 'Pending today', week ? String(Number(week.pendingToday) || 0) : '—', 'Waiting for finals'],
  ];
  return `<section class="cks-week" data-testid="ck-week-results" aria-label="Results, last 7 days">
    <h3>RESULTS · LAST 7 DAYS</h3>
    <div class="cks-week-grid">${boxes.map(([id, label, value, note]) => `<div class="cks-week-box" data-week="${id}"><span>${label}</span><b>${value}</b><small>${note}</small></div>`).join('')}</div>
    ${week?.leftOut && week.leftOut.hits + week.leftOut.misses ? `<p class="cks-week-note">Today's Elite rules on every day. ${week.leftOut.hits + week.leftOut.misses} earlier results (${week.leftOut.hits} hits, ${week.leftOut.misses} misses) were taken out after the games.</p>` : ''}
  </section>`;
}

export function renderPropScorecardHtml({
  scorecardData,
  loading = false,
  error = '',
  tab = 'all', // 'hits' | 'all'
  gradeFilter = 'all', // 'all' | 'hit' | 'miss' | 'push' | 'void' | 'pending'
  selectedDate = '',
  selectedSignal = '', // '' | 'King' | 'Queen' | 'Rebound' | 'Steal' | 'Block'
  isBeginner = false,
  week = null,
} = {}) {
  const data = scorecardData || {
    slateDate: selectedDate || '',
    availableDates: [],
    hits: [],
    allResults: [],
    missingSnapshotGames: [],
    signalsAvailable: false,
    signalsBreakdown: {},
    summary: { total: 0, hits: 0, misses: 0, pushes: 0, voids: 0, pending: 0, decided: 0, hitRatePct: null },
  };

  const overallAllEntries = (Array.isArray(data.allResults) ? data.allResults : []).filter(
    e => String(e?.side || '').toLowerCase() !== 'under'
  );
  const overallHitEntries = (Array.isArray(data.hits) ? data.hits : overallAllEntries.filter(e => e.grade === 'hit')).filter(
    e => String(e?.side || '').toLowerCase() !== 'under'
  );
  const overallSummary = summarizeScorecard(overallAllEntries);

  const activeSignal =
    SIGNAL_CODES.includes(selectedSignal) && data.signalsBreakdown?.[selectedSignal]?.available
      ? selectedSignal
      : '';
  const activeSignalLabel = activeSignal ? SIGNAL_DISPLAY_NAMES[activeSignal] : '';
  const activeBucket = activeSignal ? data.signalsBreakdown[activeSignal] : null;

  const allEntries = activeBucket
    ? (Array.isArray(activeBucket.allResults) ? activeBucket.allResults : []).filter(
        e => String(e?.side || '').toLowerCase() !== 'under'
      )
    : overallAllEntries;
  const hitEntries = activeBucket
    ? (Array.isArray(activeBucket.hits) ? activeBucket.hits : allEntries.filter(e => e.grade === 'hit')).filter(
        e => String(e?.side || '').toLowerCase() !== 'under'
      )
    : overallHitEntries;

  const summary = summarizeScorecard(allEntries);
  const stamps = analyzeStamps(allEntries);
  const groups = new Map();
  for (const row of allEntries) {
    const label = row.marketLabel || row.market || 'Other';
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(row);
  }
  const markets = Array.from(groups, ([label, rows]) => ({ label, ...summarizeScorecard(rows) }))
    .sort((a, b) => b.hits - a.hits || b.decided - a.decided);
  const dates = Array.isArray(data.availableDates) && data.availableDates.length
    ? data.availableDates
    : data.slateDate
      ? [data.slateDate]
      : [];

  const selectedDateKey = selectedDate || data.slateDate;
  const chron = [...new Set(dates)].sort();
  const index = chron.indexOf(selectedDateKey);
  const previous = index > 0 ? chron[index - 1] : '';
  const next = index >= 0 && index + 1 < chron.length ? chron[index + 1] : '';

  const visibleRows =
    tab === 'hits'
      ? hitEntries
      : gradeFilter === 'all'
        ? allEntries
        : allEntries.filter(e => e.grade === gradeFilter);

  const hitRateText =
    summary.hitRatePct !== null
      ? `${summary.hitRatePct.toFixed(1)}% (${summary.hits} Hit${summary.hits === 1 ? '' : 's'} / ${summary.decided} Decided)`
      : summary.pending > 0
        ? `Awaiting official finals (0 Decided · ${summary.pending} Pending)`
        : summary.total ? 'No decisions (pushes or voids only)' : activeSignal ? `No frozen Elite + ${activeSignalLabel} props on this slate` : 'No pre-tip frozen props yet';

  const renderRow = (row, idx) => {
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
              const rowSignals = Array.isArray(row.signals) ? row.signals : [];

              return `
                <article
                  class="cks-sc-card is-grade-${esc(row.grade || 'pending')}"
                  data-testid="ck-scorecard-row"
                  data-grade="${esc(row.grade || 'pending')}"
                  data-snapshot-key="${esc(row.snapshotKey)}"
                >
                  ${renderHitStamp(row)}${renderStampArt(stamps.flags(row))}
                  <div class="cks-sc-card-main">
                    <div class="cks-sc-rank">#${idx + 1}</div>
                    <div class="cks-sc-info">
                      <div class="cks-sc-player">
                        <strong>${esc(row.player)}</strong>
                        ${row.team ? `<small class="cks-neu">${esc(row.team)}</small>` : ''}
                        <span class="cks-neu">· ${esc(row.game)}</span>
                        ${row.finalScoreLabel ? `<span class="cks-sc-final-game">${esc(row.finalScoreLabel)}</span>` : ''}
                      </div>
                      <div class="cks-sc-line-compare" data-testid="ck-scorecard-line-final">
                        <span class="cks-sc-saved-line">
                          ${row.isQueenAltLine ? 'Saved Alt Line' : 'Saved Line'}: <b class="${row.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${sideText} ${row.line}</b> ${esc(marketText)}${row.isQueenAltLine && Number.isFinite(row.openingLine) ? ` <small class="cks-neu">(Opening ${row.openingLine}${row.americanOdds ? ' · ' + esc(row.americanOdds) : row.queenRule && Number.isFinite(row.decimalOdds) ? ' · ' + row.decimalOdds.toFixed(2) : ''})</small>` : ''}
                        </span>
                        <span class="cks-sc-final-stat ${row.grade === 'hit' ? 'cks-pos' : row.grade === 'miss' ? 'cks-neg' : 'cks-neu'}">
                          <b>${esc(finalText)}</b>
                        </span>
                        <span class="cks-sc-grade ${badge.cls}" data-testid="ck-scorecard-grade"><span>${esc(badge.label)}</span></span>
                      </div>
                      <div class="cks-sc-checks">
                        ${rowSignals.map(sig => `<span class="cks-sc-check-pill is-sig">♛ ${esc(SIGNAL_DISPLAY_NAMES[sig] || sig)}</span>`).join('')}
                        ${checks.map(chk => `<span class="cks-sc-check-pill">✓ ${esc(chk)}</span>`).join('')}
                        ${activeSignal === 'Queen' && !row.queenRule ? '<span class="cks-neu" style="font-size:0.76rem;">Earlier Queen rule</span>' : ''}
                      </div>
                      ${renderStampNotes(stamps.flags(row))}
                    </div>
                  </div>
                </article>
              `;
  };

  return `
    <section class="cks-scorecard cks-neon-scorecard" data-testid="prop-scorecard-page" aria-labelledby="cks-sc-heading">
      ${renderWeekBoxes(week)}
      <header class="cks-sc-top">
        <div class="cks-sc-top-left">
          <button type="button" class="cks-btn cks-btn-sm" data-act="close-scorecard" data-testid="ck-back-to-board">
            ← Back to Court Kings
          </button>
        </div>
        <div class="cks-top-prop-results-heading cks-neon-mast">
          <h2 id="cks-sc-heading" class="cks-neon-sr">top-prop results</h2>
          <img src="/court-kings/scorecard-art/Top-Prop-Results-Masthead.webp?v=signal-results-2" alt="" width="1344" height="756" fetchpriority="high">
        </div>
        <div class="cks-sc-top-right">
          ${dates.length ? `
            <button type="button" class="cks-btn cks-btn-sm" data-act="scorecard-step-date" data-date="${esc(previous)}" aria-label="Previous slate" ${previous ? "" : "disabled"}>‹</button>
            ${renderDatePicker(dates, selectedDate || data.slateDate)}
            <button type="button" class="cks-btn cks-btn-sm" data-act="scorecard-step-date" data-date="${esc(next)}" aria-label="Next slate" ${next ? "" : "disabled"}>›</button>
          ` : ''}
          <button type="button" class="cks-btn cks-btn-sm" data-act="refresh-scorecard" data-testid="ck-refresh-scorecard">
            Refresh Finals
          </button>
        </div>
      </header>

      <!-- Hits vs All Results View Switcher -->
      <div class="cks-sc-bar">
        <div class="cks-seg" role="tablist" aria-label="top-prop results views" data-testid="ck-scorecard-tabs">
          <button
            type="button"
            role="tab"
            aria-selected="${tab === 'hits'}"
            class="${tab === 'hits' ? 'is-active' : ''}"
            data-act="scorecard-tab"
            data-tab="hits"
            data-testid="ck-scorecard-tab-hits"
          >
            Hits (${summary.hits})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected="${tab === 'all'}"
            class="${tab === 'all' ? 'is-active' : ''}"
            data-act="scorecard-tab"
            data-tab="all"
            data-testid="ck-scorecard-tab-all"
          >
            All Results (${summary.total})
          </button>
        </div>

        ${tab === 'all' ? `
          <div class="cks-sc-filters" role="group" aria-label="Filter scorecard grades">
            ${[
              ['all', `All (${summary.total})`],
              ['hit', `Hits (${summary.hits})`],
              ['miss', `Misses (${summary.misses})`],
              ['push', `Pushes (${summary.pushes})`],
              ['void', `Voids (${summary.voids})`],
              ['pending', `Pending (${summary.pending})`],
            ]
              .map(
                ([g, lbl]) => `
                <button
                  type="button"
                  class="cks-btn cks-btn-sm ${gradeFilter === g ? 'is-active' : ''}"
                  data-act="scorecard-grade"
                  data-grade="${g}"
                >${esc(lbl)}</button>
              `
              )
              .join('')}
          </div>
        ` : ''}
      </div>

      <!-- Actual Hit Rate & Complete Grade Counts Summary -->
      <section class="cks-neon-summary" aria-label="All Results Summary">
        <h3 class="cks-results-ink">RESULTS</h3>
        <p class="cks-neon-summary-sub">
          <span>${activeSignal ? `Elite Props + ${esc(activeSignalLabel)} (${summary.total} of ${overallSummary.total} Elite)` : 'All Elite · Overall Record'}</span>
          ${activeSignal ? `<button type="button" class="cks-btn cks-btn-sm cks-sc-clear-signal" data-act="scorecard-signal" data-signal="" data-testid="ck-scorecard-clear-signal">Show All Elite (${overallSummary.total}) ✕</button>` : ''}
        </p>
        <div class="cks-sc-kpis" data-testid="ck-scorecard-summary">
          <div class="cks-sc-kpi"><small>Total Props</small><strong data-testid="ck-sc-count-total">${summary.total}</strong></div>
          <div class="cks-sc-kpi is-green"><small>Wins</small><strong data-testid="ck-sc-count-hits">${summary.hits}</strong></div>
          <div class="cks-sc-kpi is-red"><small>Losses</small><strong data-testid="ck-sc-count-misses">${summary.misses}</strong></div>
          <div class="cks-sc-kpi is-gold"><small>Hit Rate</small><strong data-testid="ck-scorecard-hitrate" aria-label="${esc(hitRateText)}">${summary.hitRatePct == null ? '—' : summary.hitRatePct.toFixed(1) + '%'}</strong></div>
        </div>
        <p class="cks-results-info"><span>Frozen Pre-Tip</span> · <a href="/info?slate=${encodeURIComponent(selectedDateKey || '')}&amp;signal=${encodeURIComponent(activeSignal)}#signal-results-info" aria-label="How Signal Results work: Actual Hit Rate (Hits / Decided) and grading details">How Signal Results work</a></p>
      </section>

      ${loading || error ? '' : renderMinutesNote(data.minutesRule)}
      ${loading || error ? '' : renderAdjustedPanel(stamps, activeSignal ? `Elite Props + ${activeSignalLabel}` : 'All Elite Props', { withGhosted: !activeSignal })}
      <section class="cks-neon-signals" aria-label="Individual signal results" data-testid="ck-scorecard-signals">
        ${SIGNAL_CODES.map(signal => {
          const dispName = SIGNAL_DISPLAY_NAMES[signal];
          const bucket = data.signalsBreakdown?.[signal];
          const isAvail = Boolean(bucket?.available);
          const s = bucket?.summary || { total: 0, hits: 0, misses: 0, pending: 0, decided: 0, hitRatePct: null };
          const isOn = activeSignal === signal;
          if (!isAvail) {
            return `
              <div class="cks-neon-signal is-unavailable" data-signal="${esc(signal)}" data-testid="ck-scorecard-signal-${esc(signal.toLowerCase())}">
                <div class="cks-neon-signal-row">
                  <img src="/court-kings/scorecard-art/${signal}-Signal-Scorecard.webp" alt="" width="1728" height="576" loading="lazy">
                  <span><strong>${esc(dispName)}</strong><small>Wins: — · Losses: — · Hit rate: —</small><small>No saved breakdown</small></span>
                </div>
              </div>
            `;
          }
          const rateTxt = s.hitRatePct != null ? `${s.hitRatePct.toFixed(1)}%` : s.pending > 0 ? `${s.pending} pending` : '—';
          const subLine =
            signal === 'Queen'
              ? `Elite Props + ~30% Alt Lines (${s.total} frozen)${isOn ? ' · Active filter' : ' · Tap to view'}`
              : `Elite Props + ${dispName} (${s.total} frozen)${isOn ? ' · Active filter' : ' · Tap to view'}`;
          const lineRate = x => (x && x.decided > 0 ? `${x.hits}-${x.misses} (${x.hitRatePct.toFixed(1)}%)` : x && x.pending > 0 ? `${x.pending} pending` : '—');
          const bothLines =
            signal === 'Queen'
              ? `Alt line: ${lineRate(s)} · Regular line: ${lineRate(bucket.regularSummary)}`
              : `Regular line: ${lineRate(s)} · Alt line: ${bucket.altSummary && bucket.altSummary.total ? lineRate(bucket.altSummary) : 'unavailable'}${bucket.altSummary && bucket.altSummary.total && bucket.altSummary.unavailable ? ` (${bucket.altSummary.unavailable} with no alt)` : ''}`;
          return `
            <button
              type="button"
              class="cks-neon-signal cks-neon-signal-btn ${isOn ? 'is-active' : ''}"
              data-act="scorecard-signal"
              data-signal="${esc(signal)}"
              data-testid="ck-scorecard-signal-${esc(signal.toLowerCase())}"
              aria-pressed="${isOn}"
            >
              <img src="/court-kings/scorecard-art/${signal}-Signal-Scorecard.webp" alt="" width="1728" height="576" loading="lazy">
              <span>
                <strong>${esc(dispName)}</strong>
                <small>Props: ${s.total} · Wins: ${s.hits} · Losses: ${s.misses} · Hit rate: ${esc(rateTxt)}</small>
                <small data-testid="ck-scorecard-lines-${esc(signal.toLowerCase())}">${esc(bothLines)}</small>
                <small>${esc(subLine)}</small>
              </span>
            </button>
          `;
        }).join('')}
      </section>

      ${Array.isArray(data.missingSnapshotGames) && data.missingSnapshotGames.length ? `
        <div class="cks-nba-alert" data-testid="ck-missing-snapshot-note" role="status">
          <span>No pre-tip snapshot was recorded before tip-off for <b>${esc(data.missingSnapshotGames.join(', '))}</b>. Post-tip backfilling is disabled so historical audits stay unmanipulated.</span>
          <span class="cks-status-pill cks-status-stale">No Backfill</span>
        </div>
      ` : ''}

      ${loading ? `
        <div class="cks-card-box"><p role="status" style="margin:0;">Loading frozen pregame snapshots &amp; official finals…</p></div>
      ` : error ? `
        <div class="cks-card-box"><p role="alert" style="margin:0;color:var(--cks-red);">${esc(error)}</p></div>
      ` : !visibleRows.length ? `
        <div class="cks-card-box" data-testid="ck-scorecard-empty">
          <p style="margin:0 0 6px;font-weight:700;">
            ${
              activeSignal && summary.total === 0
                ? `No frozen props matched Elite Props + ${esc(activeSignalLabel)} on this slate.`
                : tab === 'hits' && summary.total > 0
                  ? 'No official final Hits recorded yet for this frozen pregame group.'
                  : 'No pre-tip frozen qualifying props for this date.'
            }
          </p>
          <p class="cks-sub" style="margin:0;">
            ${
              activeSignal && summary.total === 0
                ? `Tap "Show All Elite (${overallSummary.total})" above or choose another Signal tab.`
                : tab === 'hits' && summary.total > 0
                  ? `Switch to All Results (${summary.total}) to inspect pending games, misses, pushes, and voids with their preserved pregame scores.`
                  : 'Qualifying Top-Group props are frozen automatically before tip-off as upcoming NBA slates post. Past games without a pre-tip snapshot are never backfilled.'
            }
          </p>
        </div>
      ` : `
        <section class="cks-card-box cks-sc-markets" data-testid="ck-scorecard-rows">
          <p class="cks-sc-markets-head"><strong><span data-gfx-label="overs-by-market">Overs by market</span> · ${activeSignal ? esc(activeSignalLabel) : 'full slate'}</strong></p>
          <p>Tap a market to see its players.</p>
          <div class="cks-sc-market-list">
            ${markets.map(m => ({ ...m, rows: visibleRows.map((row, idx) => ({ row, idx })).filter(x => (x.row.marketLabel || x.row.market || 'Other') === m.label) })).filter(m => m.rows.length).map(m => `<details class="cks-sc-market" data-market="${esc(m.label)}" data-testid="ck-scorecard-market" ${openMarkets.has(m.label) ? 'open' : ''}>
              <summary>
                <span><small>${esc(m.label)}</small>
                <strong>${m.hits} / ${m.decided} decided · ${m.hitRatePct == null ? '—' : m.hitRatePct.toFixed(1) + '%'}</strong>
                <small>${tab === 'hits' ? 'Showing hits only' : `${m.misses} missed · ${m.pending} pending`}</small></span>
                <b class="cks-sc-market-more" aria-hidden="true">${m.rows.length} ▾</b>
              </summary>
              <div class="cks-sc-list">${m.rows.map(({ row, idx }) => renderRow(row, idx)).join('')}</div>
            </details>`).join('')}
          </div>
        </section>
      `}
    </section>
  `;
}
