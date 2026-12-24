// COURT KINGZ — Fable 5.2 Addendum D & Question #33 UI Enhancer
// Zero-conflict companion module loaded by slip-drawer.js (no edits to board.js or board.css):
// 1. Taps /api/court-kings/slate responses read-only so exact server provenance (quoteId, vendor,
//    quotedAt, reductionPct, per-line L10 counts) is available to Prop Breakdown and Slip Drawer.
// 2. Prop Breakdown Last Ten chart: thicker GREEN alternate line vs BLUE regular line, keyboard
//    threshold toggle (ArrowUp / ArrowDown / T + Enter / Space), keeps regular Add Opening Over
//    button AND adds a distinct compact Add Alt Line button (disabled with explanation when unavailable).
// 3. Question #33: Compact "Follow Tiffany_AI" ladder control beside Props search (NOT alert bell),
//    preserving the original funded Opt Out flow (/leaderboard#lb-unfollow & /challenge-center).

const esc = val =>
  String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const slatePropsById = new Map();
let slateStaleFlag = false;

export function registerSlatePropsPayload(payload) {
  if (!payload || typeof payload !== 'object') return;
  slateStaleFlag = Boolean(payload.stale === true);
  if (!Array.isArray(payload.props)) return;
  for (const p of payload.props) {
    if (p && p.id) {
      slatePropsById.set(String(p.id), p);
    }
  }
}

export function getRegisteredSlateProp(propId) {
  if (!propId) return null;
  const rawId = String(propId);
  if (slatePropsById.has(rawId)) return slatePropsById.get(rawId);
  const baseId = rawId.includes('::alt-') ? rawId.split('::alt-')[0] : rawId;
  return slatePropsById.get(baseId) || null;
}

export function isRegisteredSlateStale() {
  return slateStaleFlag;
}

function formatVisibleOdds(americanOdds, decimalOdds) {
  const dec = Number(decimalOdds);
  const hasDec = Number.isFinite(dec) && dec > 1.001;
  if (americanOdds && String(americanOdds).trim()) {
    return `${String(americanOdds).trim()}${hasDec ? ` (${dec.toFixed(2)})` : ''}`;
  }
  return hasDec ? dec.toFixed(2) : 'No listed price';
}

function injectFableStyles(doc) {
  if (doc.getElementById('ck-fable-addendum-d-styles')) return;
  const style = doc.createElement('style');
  style.id = 'ck-fable-addendum-d-styles';
  style.textContent = `
    /* Fable 5.2 Addendum D: Blue regular line (2px) vs visibly thicker Green alternate line (3.5px / 4.5px selected) */
    html body :is(.cks-root, .cks-filters-portal) .cks-drawer.cks-breakdown-royal .cks-l10-line.is-main::before {
      border-top-width: 2px !important;
      border-top-style: solid !important;
      border-top-color: #38bdf8 !important;
    }
    html body :is(.cks-root, .cks-filters-portal) .cks-drawer.cks-breakdown-royal .cks-l10-line.is-main.is-selected::before,
    html body :is(.cks-root, .cks-filters-portal) .cks-drawer.cks-breakdown-royal .cks-l10-line.is-main[aria-pressed="true"]::before {
      border-top-width: 2.5px !important;
      border-top-color: #60a5fa !important;
    }
    html body :is(.cks-root, .cks-filters-portal) .cks-drawer.cks-breakdown-royal .cks-l10-line.is-alt::before {
      border-top-width: 3.5px !important;
      border-top-style: solid !important;
      border-top-color: #22c55e !important;
      box-shadow: 0 0 6px rgba(34, 197, 94, 0.68) !important;
    }
    html body :is(.cks-root, .cks-filters-portal) .cks-drawer.cks-breakdown-royal .cks-l10-line.is-alt.is-selected::before,
    html body :is(.cks-root, .cks-filters-portal) .cks-drawer.cks-breakdown-royal .cks-l10-line.is-alt[aria-pressed="true"]::before {
      border-top-width: 4.5px !important;
      border-top-color: #4ade80 !important;
      box-shadow: 0 0 10px rgba(74, 222, 128, 0.96) !important;
    }

    /* Dual regular Add Opening Over + distinct compact Add Alt Line row */
    .cks-breakdown-chart-slip-row.is-dual-fable {
      display: grid !important;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 6px;
      align-items: stretch;
    }
    @media (max-width: 460px) {
      .cks-breakdown-chart-slip-row.is-dual-fable {
        grid-template-columns: 1fr;
      }
    }
    .cks-breakdown-chart-slip-row.is-dual-fable > .cks-btn {
      min-width: 0;
      white-space: normal;
      line-height: 1.2;
      padding: 7px 8px;
      font-size: 0.76rem;
    }
    html body :is(.cks-root, .cks-filters-portal) .cks-drawer.cks-breakdown-royal .cks-btn-alt-compact:not(:disabled):not(.cks-btn-green) {
      background: linear-gradient(180deg, #134e35, #0b3322) !important;
      border-color: #34d399 !important;
      color: #ecfdf5 !important;
    }
    html body :is(.cks-root, .cks-filters-portal) .cks-drawer.cks-breakdown-royal .cks-btn-alt-compact:disabled {
      opacity: 0.58 !important;
      cursor: not-allowed !important;
      border-style: dashed !important;
    }
    .cks-alt-unavail-note {
      grid-column: 1 / -1;
      margin: 2px 0 0;
      font-size: 0.7rem;
      color: #cbd5e1;
      text-align: center;
    }

    /* Question #33: Compact Follow Tiffany_AI control beside Props search */
    .cks-topbar .cks-search-wrap.has-tiffany-follow {
      display: flex !important;
      align-items: center;
      gap: 6px;
    }
    .cks-topbar .cks-search-wrap.has-tiffany-follow > .cks-search {
      flex: 1 1 auto;
      min-width: 0;
    }
    .cks-tiffany-follow-host {
      position: relative;
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
    }
    .cks-tiffany-follow-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      min-height: 34px;
      padding: 4px 9px;
      border-radius: 999px;
      border: 1px solid rgba(245, 196, 81, 0.55);
      background: linear-gradient(180deg, rgba(20, 58, 47, 0.95), rgba(10, 33, 27, 0.96));
      color: #fde68a;
      font-size: 0.72rem;
      font-weight: 800;
      line-height: 1;
      white-space: nowrap;
      text-decoration: none;
      cursor: pointer;
    }
    .cks-tiffany-follow-btn:hover {
      border-color: #fbbf24;
      color: #fffbeb;
    }
    .cks-tiffany-follow-btn.is-following {
      border-color: rgba(52, 211, 153, 0.7);
      color: #a7f3d0;
    }
    .cks-tiffany-follow-pop {
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 9999;
      width: min(250px, calc(100vw - 24px));
      padding: 10px;
      border-radius: 12px;
      border: 1px solid rgba(52, 211, 153, 0.45);
      background: #0a231c;
      color: #ecfdf5;
      box-shadow: 0 14px 32px rgba(0, 0, 0, 0.65);
      font-size: 0.74rem;
    }
    .cks-tiffany-follow-pop[hidden] { display: none !important; }
    .cks-tiffany-stake-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 5px;
      margin: 7px 0;
    }
    .cks-tiffany-stake-opt {
      padding: 5px 4px;
      border-radius: 8px;
      border: 1px solid rgba(52, 211, 153, 0.35);
      background: #10352b;
      color: #ecfdf5;
      font-size: 0.72rem;
      font-weight: 800;
      text-align: center;
      cursor: pointer;
    }
    .cks-tiffany-stake-opt[aria-pressed="true"] {
      background: #10b981;
      color: #042f2e;
      border-color: #6ee7b7;
    }
    .cks-tiffany-stake-opt:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }
    .cks-tiffany-pop-actions {
      display: flex;
      gap: 6px;
      align-items: center;
      justify-content: space-between;
      margin-top: 6px;
    }
  `;
  doc.head.appendChild(style);
}

function parseMainBtnFallback(mainBtn, scope) {
  const id = mainBtn?.dataset?.id || '';
  const mainChartLine = scope?.querySelector('.cks-l10-line.is-main');
  const altChartLine = scope?.querySelector('.cks-l10-line.is-alt');
  let mainLine = null;
  let mainOdds = '';
  const mTitle = mainChartLine?.getAttribute('title') || '';
  const mm = mTitle.match(/(?:Over|Under)\s+([0-9.]+)\s*\((.+)\)$/i);
  if (mm) {
    mainLine = Number(mm[1]);
    mainOdds = mm[2];
  }
  let altObj = null;
  const aTitle = altChartLine?.getAttribute('title') || '';
  const am = aTitle.match(/~([0-9.]+)%\s+reduced\s+line\s+Over\s+([0-9.]+)\s*\((.+)\)$/i);
  if (am) {
    altObj = {
      line: Number(am[2]),
      reductionPct: Number(am[1]),
      americanOdds: am[3].split(' ')[0],
      decimalOdds: null,
      oddsLabel: am[3],
      vendor: null,
    };
  }
  return { id, mainLine, mainOdds, altObj };
}

export function syncPropBreakdownDualButtons(doc, slipCtrl) {
  const rows = doc.querySelectorAll('.cks-breakdown-chart-slip-row');
  rows.forEach(rowEl => {
    const mainBtn = rowEl.querySelector('[data-testid="ck-chart-add-slip"]');
    if (!mainBtn) return;
    const scope = rowEl.closest('.cks-drawer') || doc;
    const propId = mainBtn.dataset.id || '';
    if (!propId) return;

    const regProp = getRegisteredSlateProp(propId);
    const fb = parseMainBtnFallback(mainBtn, scope);
    const sideWord = regProp?.side === 'under' ? 'Under' : 'Over';
    const mainLine = regProp?.line ?? fb.mainLine;
    const mainOddsText = regProp
      ? formatVisibleOdds(regProp.americanOdds, regProp.decimalOdds)
      : (fb.mainOdds || 'Listed');

    const rawAlt = regProp?.queenAltLine;
    const hasVerifiedAlt =
      !slateStaleFlag &&
      regProp?.oddsStale !== true &&
      (regProp ? regProp.side === 'over' : Boolean(fb.altObj)) &&
      ((rawAlt &&
        Number.isFinite(Number(rawAlt.line)) &&
        Number.isFinite(Number(rawAlt.decimalOdds)) &&
        Number(rawAlt.decimalOdds) > 1.001 &&
        rawAlt.stale !== true) ||
        (!regProp && Boolean(fb.altObj)));

    const altLineVal = hasVerifiedAlt ? (rawAlt ? Number(rawAlt.line) : fb.altObj.line) : null;
    const altOddsText = hasVerifiedAlt
      ? rawAlt
        ? formatVisibleOdds(rawAlt.americanOdds, rawAlt.decimalOdds)
        : fb.altObj.oddsLabel
      : '';
    const altVendor = hasVerifiedAlt ? (rawAlt?.vendor || rawAlt?.bookmaker || regProp?.bookmaker || '') : '';

    // 1. Keep regular button ALWAYS pinned to Opening line (data-line-mode="main")
    if (mainBtn.dataset.lineMode !== 'main') mainBtn.dataset.lineMode = 'main';
    const mainInSlip = regProp
      ? slipCtrl.has(regProp)
      : slipCtrl.getState().items.some(i => i.id === propId && !i.isQueenAltLine);
    if (mainBtn.classList.contains('cks-btn-green') !== mainInSlip) {
      mainBtn.classList.toggle('cks-btn-green', mainInSlip);
    }
    if (mainBtn.classList.contains('cks-btn-gold') !== !mainInSlip) {
      mainBtn.classList.toggle('cks-btn-gold', !mainInSlip);
    }
    const nextMainText = mainInSlip
      ? `✓ Opening ${sideWord} ${mainLine ?? '—'} in Slip`
      : `+ Add Opening ${sideWord} ${mainLine ?? '—'} (${mainOddsText})`;
    if (mainBtn.textContent !== nextMainText) mainBtn.textContent = nextMainText;

    // 2. Distinct compact Add Alt Line button right beside it
    if (!rowEl.classList.contains('is-dual-fable')) rowEl.classList.add('is-dual-fable');
    let altBtn = rowEl.querySelector('[data-testid="ck-chart-add-alt-slip"]');
    if (!altBtn) {
      altBtn = doc.createElement('button');
      altBtn.type = 'button';
      altBtn.setAttribute('data-testid', 'ck-chart-add-alt-slip');
      mainBtn.after(altBtn);
    }

    let noteEl = rowEl.querySelector('[data-testid="ck-chart-alt-unavail-note"]');
    if (hasVerifiedAlt) {
      const altId = `${propId}::alt-${altLineVal}`;
      const altTarget = regProp
        ? {
            ...regProp,
            id: altId,
            line: altLineVal,
            decimalOdds: rawAlt.decimalOdds,
            americanOdds: rawAlt.americanOdds,
            bookmaker: altVendor || regProp.bookmaker,
            isQueenAltLine: true,
          }
        : altId;
      const altInSlip = slipCtrl.has(altTarget);
      if (altBtn.disabled) altBtn.disabled = false;
      if (altBtn.hasAttribute('aria-disabled')) altBtn.removeAttribute('aria-disabled');
      const nextAltClass = `cks-btn cks-btn-sm cks-btn-alt-compact${altInSlip ? ' cks-btn-green' : ''}`;
      if (altBtn.className !== nextAltClass) altBtn.className = nextAltClass;
      if (altBtn.dataset.act !== 'toggle-list') altBtn.dataset.act = 'toggle-list';
      if (altBtn.dataset.id !== propId) altBtn.dataset.id = propId;
      if (altBtn.dataset.lineMode !== 'alt') altBtn.dataset.lineMode = 'alt';
      const srcSuffix = altVendor ? ` · ${altVendor}` : '';
      const nextAltText = altInSlip
        ? `✓ Alt Over ${altLineVal}${srcSuffix} in Slip`
        : `+ Add Alt Over ${altLineVal} (${altOddsText}${srcSuffix})`;
      if (altBtn.textContent !== nextAltText) altBtn.textContent = nextAltText;
      const nextAltTitle = `Stage verified ~${rawAlt?.reductionPct ?? 30}% alternate Over ${altLineVal} (${altOddsText}${srcSuffix})`;
      if (altBtn.title !== nextAltTitle) altBtn.title = nextAltTitle;
      if (noteEl) noteEl.remove();
    } else {
      if (!altBtn.disabled) altBtn.disabled = true;
      if (altBtn.getAttribute('aria-disabled') !== 'true') altBtn.setAttribute('aria-disabled', 'true');
      if (altBtn.hasAttribute('data-act')) altBtn.removeAttribute('data-act');
      if (altBtn.hasAttribute('data-line-mode')) altBtn.removeAttribute('data-line-mode');
      const nextDisabledClass = 'cks-btn cks-btn-sm cks-btn-alt-compact';
      if (altBtn.className !== nextDisabledClass) altBtn.className = nextDisabledClass;
      if (altBtn.textContent !== 'Alt Line Unavailable') altBtn.textContent = 'Alt Line Unavailable';
      const unavailReason = slateStaleFlag
        ? 'Alternate line disabled: provider feed is stale.'
        : regProp?.side === 'under'
          ? 'Alternate ~30% reduction applies to Over props only.'
          : 'No verified ~30% alternate offer from provider — Opening line & chart stay active.';
      if (altBtn.title !== unavailReason) altBtn.title = unavailReason;
      if (!noteEl) {
        noteEl = doc.createElement('p');
        noteEl.className = 'cks-alt-unavail-note';
        noteEl.setAttribute('data-testid', 'ck-chart-alt-unavail-note');
        rowEl.appendChild(noteEl);
      }
      if (noteEl.textContent !== unavailReason) noteEl.textContent = unavailReason;
    }
  });
}

function mountFollowTiffanyBesideSearch(doc) {
  const searchWrap = doc.querySelector('.cks-topbar .cks-search-wrap');
  if (!searchWrap || searchWrap.querySelector('[data-testid="ck-props-follow-tiffany-host"]')) return;

  searchWrap.classList.add('has-tiffany-follow');
  const host = doc.createElement('div');
  host.className = 'cks-tiffany-follow-host';
  host.setAttribute('data-testid', 'ck-props-follow-tiffany-host');

  let followState = { loaded: false, following: false, target: null, startCoins: null };

  const renderFollow = () => {
    const isTiffany = followState.following && (!followState.target || followState.target === 'tiffany_ai');
    const isOtherMember = followState.following && followState.target && followState.target !== 'tiffany_ai';

    if (isTiffany) {
      // Preserve original funded Opt Out flow on /leaderboard#lb-unfollow (zero toolbar data mutation)
      host.innerHTML = `
        <a
          href="/leaderboard#lb-unfollow"
          class="cks-tiffany-follow-btn is-following"
          data-testid="ck-props-follow-tiffany"
          title="Following Tiffany_AI Ladder${followState.startCoins ? ` (${esc(followState.startCoins)} Coins)` : ''}. Manage or use funded Opt Out."
        >✓ Tiffany_AI · Opt Out</a>
      `;
      return;
    }

    if (isOtherMember) {
      host.innerHTML = `
        <a
          href="/challenge-center"
          class="cks-tiffany-follow-btn is-following"
          data-testid="ck-props-follow-tiffany"
          title="Active funded member ladder follow. Manage on Challenge Center."
        >Following Member · Manage</a>
      `;
      return;
    }

    host.innerHTML = `
      <a
        href="/challenge-center"
        class="cks-tiffany-follow-btn"
        data-testid="ck-props-follow-tiffany"
        title="Follow Tiffany_AI Ladder on Challenge Center"
      >♛ Follow Tiffany_AI</a>
    `;
  };

  const refreshFollowState = async () => {
    if (typeof fetch !== 'function') return;
    try {
      const res = await fetch('/api/ladder/follow', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) {
        followState = { loaded: true, following: false, target: null, startCoins: null };
        renderFollow();
        return;
      }
      const data = await res.json().catch(() => ({}));
      followState = {
        loaded: true,
        following: data?.following === true,
        target: data?.target || null,
        startCoins: Number(data?.startCoins) || null,
      };
      renderFollow();
    } catch {
      renderFollow();
    }
  };

  searchWrap.appendChild(host);
  renderFollow();
  void refreshFollowState();
}

let mountedDoc = null;

export function ensureFableAltAndFollowUi(slipCtrl) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (mountedDoc === document) {
    syncPropBreakdownDualButtons(document, slipCtrl);
    mountFollowTiffanyBesideSearch(document);
    return;
  }
  mountedDoc = document;
  injectFableStyles(document);

  // Read-only tap on /api/court-kings/slate responses so exact server provenance is indexed without extra fetches
  if (typeof window.fetch === 'function' && !window.__ckFableSlateTapInstalled) {
    const origFetch = window.fetch.bind(window);
    window.__ckFableSlateTapInstalled = true;
    window.fetch = async (...args) => {
      const res = await origFetch(...args);
      try {
        const reqUrl = typeof args[0] === 'string' ? args[0] : (args[0]?.url || '');
        if (res?.ok && reqUrl.includes('/api/court-kings/slate')) {
          res.clone().json().then(registerSlatePropsPayload).catch(() => {});
        }
      } catch {}
      return res;
    };
  }

  // Keyboard toggle on Prop Breakdown Last Ten chart (ArrowUp / ArrowDown / T toggles between regular blue & alt green)
  document.addEventListener('keydown', ev => {
    const lineBtn = ev.target?.closest?.('.cks-l10-line');
    const chartEl = ev.target?.closest?.('.cks-l10-chart');
    if (!lineBtn && !chartEl) return;
    if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown' && ev.key !== 't' && ev.key !== 'T') return;
    const chart = chartEl || lineBtn.closest('.cks-l10-chart');
    if (!chart) return;
    const mainLine = chart.querySelector('.cks-l10-line.is-main');
    const altLine = chart.querySelector('.cks-l10-line.is-alt');
    if (!mainLine || !altLine) return;
    ev.preventDefault();
    const curMode = chart.getAttribute('data-active-line-mode') || 'main';
    const nextMode = curMode === 'alt' ? 'main' : 'alt';
    const targetBtn = nextMode === 'alt' ? altLine : mainLine;
    const propId = targetBtn.dataset.id;
    targetBtn.click();
    queueMicrotask(() => {
      const activeScope = document.querySelector('.cks-filters-portal .cks-drawer.is-mobile-open') || document;
      const selector = `.cks-l10-chart .cks-l10-line.is-${nextMode}${propId ? `[data-id="${CSS.escape(propId)}"]` : ''}`;
      activeScope.querySelector(selector)?.focus?.();
    });
  });

  let scheduled = false;
  let isSyncing = false;
  const runSync = () => {
    if (isSyncing) return;
    scheduled = false;
    isSyncing = true;
    try {
      syncPropBreakdownDualButtons(document, slipCtrl);
      mountFollowTiffanyBesideSearch(document);
    } finally {
      isSyncing = false;
    }
  };
  const scheduleSync = () => {
    if (scheduled || isSyncing) return;
    scheduled = true;
    queueMicrotask(runSync);
  };

  slipCtrl.subscribe(scheduleSync);
  const obs = new MutationObserver(() => {
    if (!isSyncing) runSync();
  });
  if (document.body) {
    obs.observe(document.body, { childList: true, subtree: true });
  }
  runSync();
}
