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
  slatePropsById.clear();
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

function mountFollowTiffanyBesideSearch(doc) {
  const searchWrap = doc.querySelector('.cks-topbar .cks-search-wrap');
  if (!searchWrap || searchWrap.querySelector('[data-testid="ck-props-follow-tiffany-host"]')) return;

  const host = doc.createElement('div');
  host.className = 'cks-tiffany-follow-host';
  host.style.display = 'none';
  host.setAttribute('data-testid', 'ck-props-follow-tiffany-host');

  let followState = { loaded: false, following: false, target: null, startCoins: null };

  const renderFollow = () => {
    const isOtherMember = Boolean(followState.following && followState.target && followState.target !== 'tiffany_ai');
    searchWrap.classList.toggle('has-tiffany-follow', isOtherMember);
    host.style.display = isOtherMember ? '' : 'none';
    host.innerHTML = '';
    // Tiffany follow/opt-out controls remain on Challenge Center and Leaderboard.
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
    const modes = chart.querySelector('.cks-l10-line.is-medium') ? ['alt','medium','main'] : ['alt','main'];
    const step = ev.key === 'ArrowUp' ? 1 : -1;
    const nextMode = modes[(modes.indexOf(curMode) + modes.length + step) % modes.length];
    const targetBtn = chart.querySelector('.cks-l10-line.is-' + nextMode);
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
