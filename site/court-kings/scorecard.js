// COURT KINGZ — Separate Postgame Prop Scorecard Page (Reachable from Court Kings without adding a main nav tab)
// Displays pre-tip frozen qualifying props graded after the official final.
// Supports exclusive single-select dual filtering: Elite Props + ONE Signal at a time
// (King Signal, Queen Alt Lines).

import { beginnerMarketLabel } from '../foundations/experience-mode.js';
import { summarizeScorecard } from './top-group.mjs';
import { ALL_DATES, ALL_DATES_MAX } from './all-dates.mjs';
import { analyzeStamps, renderHitStamp, renderLiveRecord, renderStampArt, renderStampNotes } from './scorecard-stamps.mjs?v=4';

const esc = val =>
  String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// Market drop-downs a member opened stay open when the results refresh.
const openMarkets = new Set();
const shutMarkets = new Set(); // boxes the member closed themselves while a filter was on
if (typeof document !== 'undefined') document.addEventListener('toggle', e => {
  const d = e.target;
  if (d?.classList?.contains('cks-sc-market') && d.isConnected) { if (d.dataset.auto) shutMarkets[d.open ? 'delete' : 'add'](d.dataset.auto); else openMarkets[d.open ? 'add' : 'delete'](d.dataset.market); }
}, true);
// Rebound, Steal, Block, 3PM and A+R Signals were taken off the site (owner, 28 Dec 2026). Saved results keep their old tags; only King and Queen are shown.
const SIGNAL_CODES = Object.freeze(['King', 'Queen']);
const SIGNAL_DISPLAY_NAMES = Object.freeze({
  King: 'King Props',
  Queen: 'Queen Alt',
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
/** An All dates button, then saved days by month and date (owner, 28 Dec 2026: no weeks). The chosen day's month starts open. */
export function renderDatePicker(dates, selected) {
  const list = [...new Set(dates)].filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().reverse();
  const months = list.reduce((m, d) => m.set(d.slice(0, 7), [...(m.get(d.slice(0, 7)) || []), d]), new Map());
  const all = selected === ALL_DATES, open = all ? list[0] : selected;
  return `<details class="cks-dates" data-testid="ck-scorecard-date">
    <summary aria-label="Choose a results day">${all ? 'All dates' : list.includes(selected) ? dayText(selected, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : 'Choose a day'}</summary>
    <div class="cks-dates-panel"><button type="button" class="cks-dates-all" data-act="scorecard-step-date" data-date="${ALL_DATES}" ${all ? 'aria-current="date"' : ''}>All dates<small>Latest ${ALL_DATES_MAX} results</small></button>
      ${[...months].map(([, month]) => `<details class="cks-dates-month" ${month.includes(open) ? 'open' : ''}><summary>${dayText(month[0], { month: 'long', year: 'numeric' })}<small>${month.length} day${month.length === 1 ? '' : 's'}</small></summary><div class="cks-dates-days">${month.map(d => `<button type="button" data-act="scorecard-step-date" data-date="${esc(d)}" ${d === selected ? 'aria-current="date"' : ''}>${dayText(d, { weekday: 'short', day: 'numeric', month: 'short' })}</button>`).join('')}</div></details>`).join('')}</div>
  </details>`;
}

// One plain line, so the record stays honest without describing the filters.
export function renderRemovedNote(r) {
  return r?.count > 0 && r.decided > 0 ? `<p class="cks-removed-note" data-testid="ck-removed-note">${Number(r.count)} picks were taken out after the games. Before that: ${Number(r.hits)} of ${Number(r.decided)} hit.</p>` : '';
}
const MIN_SIGNAL_RESULTS = 5;
// All-time boxes in place of My Progress: one for each signal with King Signal on top, then best signal and pending. Score, hits/misses and alt-line boxes were taken out (owner, 28 Dec 2026). A box with no finished results shows a dash.
export function renderWeekBoxes(week) {
  const rate = t => (t && t.hits + t.misses ? `${Math.round((100 * t.hits) / (t.hits + t.misses))}%` : '—');
  const of = t => (t && t.hits + t.misses ? `${t.hits} of ${t.hits + t.misses} hit` : 'No results yet');
  const best = Object.entries(week?.signals || {})
    .filter(([k, t]) => SIGNAL_CODES.includes(k) && t.hits + t.misses >= MIN_SIGNAL_RESULTS)
    .sort(([, a], [, b]) => b.hits / (b.hits + b.misses) - a.hits / (a.hits + a.misses) || b.hits - a.hits)[0];
  const boxes = [
    ...SIGNAL_CODES.map(k => [`signal-${k.toLowerCase()}`, esc(k === 'King' ? 'Court-Kingz Props' : SIGNAL_DISPLAY_NAMES[k]),
      k === 'King' && week?.kingReplay ? summarizeScorecard(week.kingHistory).hitRatePct.toFixed(1) + '%' : rate(week?.signals?.[k]),
      k === 'King' && week?.kingReplay ? `${week.signals.King.hits} hits · ${week.signals.King.misses} misses · Includes Dec 20–26 replay` : of(week?.signals?.[k])]),
    ['best', 'Best signal', best ? esc(SIGNAL_DISPLAY_NAMES[best[0]] || best[0]) : '—', best ? `${rate(best[1])} · ${of(best[1])}` : 'Needs 5 results'],
    ['pending', 'Pending today', week ? String(Number(week.pendingToday) || 0) : '—', 'Waiting for finals'],
  ];
  return `<section class="cks-week" data-testid="ck-week-results" aria-label="All time results">
    <h3>ALL TIME RESULTS${/^\d{4}-\d{2}-\d{2}$/.test(week?.from || '') ? `<small>Since ${dayText(week.from, { day: 'numeric', month: 'long', year: 'numeric' })}</small>` : ''}</h3>
    <div class="cks-week-grid">${boxes.map(([id, label, value, note]) => `<div class="cks-week-box" data-week="${id}"><span>${label}</span><b>${value}</b><small>${note}</small></div>`).join('')}</div>
  </section>`;
}

// This uses the public aggregate, never the member dashboard or the capped result list.
function renderGuestRecord(record) {
  return `
    <section class="cks-week cks-guest-history" data-testid="ck-guest-settled-record" aria-label="All-time settled results">
      <h3>All-time results</h3>
      <div class="cks-week-grid">
        ${SIGNAL_CODES.map(signal => {
          const stats = record?.[signal.toLowerCase()];
          const rate = stats?.hitRatePct == null ? '—' : `${stats.hitRatePct}%`;
          return `<div class="cks-week-box" data-week="signal-${signal.toLowerCase()}">
            <span>${SIGNAL_DISPLAY_NAMES[signal]}</span><b>${rate}</b>
            <small>${stats ? `${stats.hits} hits · ${stats.misses} misses` : 'No settled results'}</small>
          </div>`;
        }).join('')}
      </div>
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
  guest = false,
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

  const isGuest = guest || data.guest === true;
  // The King card opens the same all-time pool counted in the King box.
  // Guest filters use the selected date or the latest results across dates.
  const allDates = (selectedDate || data.slateDate) === ALL_DATES;
  const everyKing = !isGuest && Array.isArray(week?.kingHistory) ? week.kingHistory : null;
  const kingHistory = everyKing && allDates ? everyKing.filter(r => r.grade === 'hit' || r.grade === 'miss').slice(0, ALL_DATES_MAX) : everyKing;
  const buckets = { ...data.signalsBreakdown };
  if (kingHistory) {
    buckets.King = { available: true, summary: summarizeScorecard(kingHistory),
      allResults: kingHistory, hits: kingHistory.filter(r => r.grade === 'hit') };
  }
  const visibleSignalCodes = SIGNAL_CODES;
  const isAllowedRow = e => {
    if (isGuest) return e?.grade === 'hit' || e?.grade === 'miss';
    return String(e?.side || '').toLowerCase() !== 'under';
  };

  const overallAllEntries = (Array.isArray(data.allResults) ? data.allResults : []).filter(isAllowedRow);
  const overallHitEntries = (Array.isArray(data.hits) ? data.hits : overallAllEntries.filter(e => e.grade === 'hit')).filter(isAllowedRow);
  const overallSummary = summarizeScorecard(overallAllEntries);

  const activeSignal =
    visibleSignalCodes.includes(selectedSignal) && (isGuest || buckets?.[selectedSignal]?.available)
      ? selectedSignal
      : '';
  const activeSignalLabel = activeSignal ? SIGNAL_DISPLAY_NAMES[activeSignal] : '';
  const activeBucket = activeSignal ? buckets[activeSignal] || {} : null;

  const keepInBucket = e => activeSignal === 'King' && !isGuest
    ? ['hit', 'miss', 'pending'].includes(e?.grade) : isAllowedRow(e);
  const allEntries = activeBucket
    ? (Array.isArray(activeBucket.allResults) ? activeBucket.allResults : []).filter(keepInBucket)
    : overallAllEntries;
  const hitEntries = activeBucket
    ? (Array.isArray(activeBucket.hits) ? activeBucket.hits : allEntries.filter(e => e.grade === 'hit')).filter(keepInBucket)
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
    : data.slateDate && data.slateDate !== ALL_DATES
      ? [data.slateDate]
      : [];

  const selectedDateKey = selectedDate || data.slateDate;
  const chron = [...new Set(dates)].sort();
  const index = chron.indexOf(selectedDateKey);
  const previous = allDates ? chron.at(-1) || '' : index > 0 ? chron[index - 1] : '';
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
              const rowSignals = (Array.isArray(row.signals) ? row.signals : []).filter(sig => SIGNAL_CODES.includes(sig));

              return `
                <article
                  class="cks-sc-card is-grade-${esc(row.grade || 'pending')}" ${activeSignal === 'King' ? 'data-king-result' : ''}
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
                        <span class="cks-neu">· ${row.date ? dayText(row.date, { month: 'short', day: 'numeric', year: 'numeric' }) : ''} ${esc(row.game || '')}</span>
                        ${row.finalScoreLabel ? `<span class="cks-sc-final-game">${esc(row.finalScoreLabel)}</span>` : ''}
                      </div>
                      <div class="cks-sc-line-compare" data-testid="ck-scorecard-line-final">
                        <span class="cks-sc-saved-line">
                          ${row.replay ? 'Replay opening line' : row.isQueenAltLine ? 'Saved Alt Line' : 'Saved Line'}: <b class="${row.side === 'under' ? 'cks-side-u' : 'cks-side-o'}">${sideText} ${row.line}</b> ${esc(marketText)}${row.isQueenAltLine && Number.isFinite(row.openingLine) ? ` <small class="cks-neu">(Opening ${row.openingLine}${row.americanOdds ? ' · ' + esc(row.americanOdds) : row.queenRule && Number.isFinite(row.decimalOdds) ? ' · ' + row.decimalOdds.toFixed(2) : ''})</small>` : ''}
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

  // Tapping Hits, Misses, a signal or any other filter shows those cards straight under the counts, already open (owner, 27 Dec 2026).
  // With no filter on, the signal cards come first, as before.
  const filtered = tab === 'hits' || gradeFilter !== 'all' || Boolean(activeSignal);
  const view = `${tab}|${gradeFilter}|${activeSignal}|`;
  const signalCards = codes => `
      <section class="cks-neon-signals" aria-label="King and Queen results" data-testid="ck-scorecard-signals">
        ${codes.map(signal => {
          const dispName = SIGNAL_DISPLAY_NAMES[signal];
          const bucket = buckets?.[signal];
          const isAvail = Boolean(bucket?.available);
          const s = bucket?.summary || { total: 0, hits: 0, misses: 0, pending: 0, decided: 0, hitRatePct: null };
          const isOn = activeSignal === signal;
          if (isGuest) {
            return `<button type="button" class="cks-btn cks-btn-sm cks-guest-signal ${isOn ? 'is-active' : ''}"
              data-act="scorecard-signal" data-signal="${signal}" aria-pressed="${isOn}"
              data-testid="ck-scorecard-signal-${signal.toLowerCase()}">
              <strong>${dispName}</strong>
              <small>${s.hits} hits · ${s.misses} misses</small>
            </button>`;
          }
          if (!isAvail) {
            return `
              <div class="cks-neon-signal is-unavailable" data-signal="${esc(signal)}" data-testid="ck-scorecard-signal-${esc(signal.toLowerCase())}">
                <div class="cks-neon-signal-row">
                  <img src="/court-kings/scorecard-art/${signal}-Signal-Scorecard.webp${signal === 'King' ? '?v=king-props-1' : ''}" alt="" width="1728" height="576" loading="lazy">
                  <span><strong>${esc(dispName)}</strong><small>Wins: — · Losses: — · Hit rate: —</small><small>No saved breakdown</small></span>
                </div>
              </div>
            `;
          }
          const rateTxt = s.hitRatePct != null ? `${s.hitRatePct.toFixed(1)}%` : s.pending > 0 ? `${s.pending} pending` : '—';
          const subLine = signal === 'King'
            ? `King Props${kingHistory ? (allDates ? ` · Latest ${ALL_DATES_MAX}` : ' · All time') : ''}${isGuest ? '' : ' · ' + s.pending + ' pending'} · ${isOn ? 'Active filter' : 'Tap to view'}`
            : signal === 'Queen'
              ? `Elite Props + ~30% Alt Lines (${s.total} frozen)${isOn ? ' · Active filter' : ' · Tap to view'}`
              : `Elite Props + ${dispName} (${s.total} frozen)${isOn ? ' · Active filter' : ' · Tap to view'}`;
          const lineRate = x => (x && x.decided > 0 ? `${x.hits}-${x.misses} (${x.hitRatePct.toFixed(1)}%)` : x && x.pending > 0 ? `${x.pending} pending` : '—');
          const bothLines = signal === 'King' ? 'Full points lines' :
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
              <img src="/court-kings/scorecard-art/${signal}-Signal-Scorecard.webp${signal === 'King' ? '?v=king-props-1' : ''}" alt="" width="1728" height="576" loading="lazy">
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

`;
  const resultRows = `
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
                ? `No ${isGuest ? 'settled ' : ''}props matched ${esc(activeSignalLabel)} ${isGuest ? 'for these dates' : 'on this slate'}.`
                : tab === 'hits' && summary.total > 0
                  ? 'No official final Hits recorded yet for this frozen pregame group.'
                  : summary.total > 0
                    ? `None of these ${summary.total} props is a ${esc({ miss: 'miss', hit: 'hit', push: 'push', void: 'void', pending: 'pending result' }[gradeFilter] || 'match')}.`
                  : 'No pre-tip frozen qualifying props for this date.'
            }
          </p>
          <p class="cks-sub" style="margin:0;">
            ${
              activeSignal && summary.total === 0
                ? `Tap "${isGuest ? 'Show all signals' : 'Show All Elite'} (${overallSummary.total})" above or choose another Signal tab.`
                : tab === 'hits' && summary.total > 0
                  ? isGuest ? `Switch to All Results (${summary.total}) to see settled misses.`
                    : `Switch to All Results (${summary.total}) to inspect pending games, misses, pushes, and voids with their preserved pregame scores.`
                  : isGuest ? 'Results appear here once the slate is verified as complete.'
                    : 'Qualifying Top-Group props are frozen automatically before tip-off as upcoming NBA slates post. Past games without a pre-tip snapshot are never backfilled.'
            }
          </p>
        </div>
      ` : `
        <section class="cks-card-box cks-sc-markets" data-testid="ck-scorecard-rows">
          <p class="cks-sc-markets-head">${activeSignal ? `<strong>${isGuest ? 'Props by market' : '<span data-gfx-label="overs-by-market">Overs by market</span>'} · ${esc(activeSignalLabel)}</strong>` : `<strong class="cks-sc-slate-head">${allDates ? `Latest ${overallSummary.total} results` : isGuest ? 'Full slate' : 'Full slate / 60+'}</strong>`}</p>
          <p>Tap a market to see its players.</p>
          <div class="cks-sc-market-list">
            ${markets.map(m => ({ ...m, rows: visibleRows.map((row, idx) => ({ row, idx })).filter(x => (x.row.marketLabel || x.row.market || 'Other') === m.label) })).filter(m => m.rows.length).map(m => `<details class="cks-sc-market" data-market="${esc(m.label)}" data-testid="ck-scorecard-market" ${filtered ? `data-auto="${esc(view + m.label)}" ${shutMarkets.has(view + m.label) ? '' : 'open'}` : openMarkets.has(m.label) ? 'open' : ''}>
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
`;
  return `
    <section class="cks-scorecard cks-neon-scorecard" data-testid="prop-scorecard-page" aria-labelledby="cks-sc-heading">
      ${isGuest ? `<h2 id="cks-sc-heading" class="cks-guest-results-heading">Top Prop Results</h2>
      ${renderGuestRecord(data.settledRecord)}` : `<div class="cks-top-prop-results-heading cks-neon-mast">
        <h2 id="cks-sc-heading" class="cks-neon-sr">top-prop results</h2>
        <img src="/court-kings/scorecard-art/Top-Prop-Results-Masthead.webp?v=signal-results-2" alt="" width="1344" height="756" fetchpriority="high">
      </div>
      ${renderWeekBoxes(week)}`}
      <header class="cks-sc-top">
        <div class="cks-sc-top-left">
          <button type="button" class="cks-btn cks-btn-sm" data-act="close-scorecard" data-testid="ck-back-to-board">
            ← Back to Court Kings
          </button>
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
            All Results (${isGuest ? summary.total : overallSummary.total})
          </button>
        </div>

        ${tab === 'all' ? `
          <div class="cks-sc-filters" role="group" aria-label="Filter scorecard grades">
            ${(isGuest
              ? [
                  ['all', `All (${summary.total})`],
                  ['hit', `Hits (${summary.hits})`],
                  ['miss', `Misses (${summary.misses})`],
                ]
              : [
                  ['all', `All (${summary.total})`],
                  ['hit', `Hits (${summary.hits})`],
                  ['miss', `Misses (${summary.misses})`],
                  ['push', `Pushes (${summary.pushes})`],
                  ['void', `Voids (${summary.voids})`],
                  ['pending', `Pending (${summary.pending})`],
                ])
              .filter(([g]) => activeSignal !== 'King' || !['push', 'void'].includes(g))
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

      ${signalCards(SIGNAL_CODES)}
      <!-- Actual Hit Rate & Complete Grade Counts Summary -->
      <section class="cks-neon-summary" style="padding-top:14px" aria-label="${activeSignal ? `Results: ${esc(activeSignalLabel)}` : 'All Results Summary'}">
        ${activeSignal ? `<p class="cks-neon-summary-sub"><button type="button" class="cks-btn cks-btn-sm cks-sc-clear-signal" data-act="scorecard-signal" data-signal="" data-testid="ck-scorecard-clear-signal">${isGuest ? 'Show all signals' : 'Show All Elite'} (${overallSummary.total}) ✕</button></p>` : ''}
        <div class="cks-sc-kpis" data-testid="ck-scorecard-summary">
          <div class="cks-sc-kpi"><small>Total Props</small><strong data-testid="ck-sc-count-total">${summary.total}</strong></div>
          <div class="cks-sc-kpi is-green"><small>Wins</small><strong data-testid="ck-sc-count-hits">${summary.hits}</strong></div>
          <div class="cks-sc-kpi is-red"><small>Losses</small><strong data-testid="ck-sc-count-misses">${summary.misses}</strong></div>
          <div class="cks-sc-kpi is-gold"><small>Hit Rate</small><strong data-testid="ck-scorecard-hitrate" aria-label="${esc(hitRateText)}">${summary.hitRatePct == null ? '—' : summary.hitRatePct.toFixed(1) + '%'}</strong></div>
        </div>
        <p class="cks-results-info"><span>${activeSignal === 'King' && kingHistory ? 'All time · Includes historical opening-line replay' : 'Frozen Pre-Tip'}</span>${isGuest ? '' : ` · <a href="/info?slate=${encodeURIComponent(selectedDateKey || '')}&amp;signal=${encodeURIComponent(activeSignal)}#signal-results-info" aria-label="How Signal Results work: Actual Hit Rate (Hits / Decided) and grading details">How Signal Results work</a>`}</p>
        ${loading || error ? '' : renderRemovedNote(data.removedAfter)}
      </section>

      ${loading || error ? '' : renderLiveRecord(summary)}
      ${resultRows}
    </section>
  `;
}
