// COURT KINGZ — Global Beginner/Pro Experience Switch, Accessible Glossary Sheet & Member Box Helpers
import {
  CK_GLOSSARY,
  completeOnboarding,
  getExperienceMode,
  resetOnboardingForReplay,
  setExperienceMode,
} from './experience-mode.js';

const esc = val =>
  String(val ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const MEMBER_BOX_GUIDES = Object.freeze({
  'daily-props': {
    title: 'What does Today’s Props show?',
    proTitle: 'Section guide · Today’s Props',
    beginner:
      'Shows upcoming player statistical targets researched for today’s NBA games. Tap any card to review recent game history, or open Court Kings for full plain-English player breakdowns.',
    pro:
      'Curated daily NBA player prop targets with L5, L10, season hit rates, and opponent matchup grades. Use Court Kings for full 0–100 score math, DvP, shot zones, and pace deltas.',
  },
  'multi-builder': {
    title: 'What is Multi Builder?',
    proTitle: 'Section guide · Multi Builder',
    beginner:
      'Combines two or more player targets into one combined slip so you can check the multiplied return before logging or tracking it.',
    pro:
      'Combines 2+ legs from Court Kings or manual entries, computes multiplied decimal odds, and logs multis to your personal tracker.',
  },
  bankroll: {
    title: 'What is Bankroll & Sizing?',
    proTitle: 'Section guide · Bankroll & Sizing',
    beginner:
      'Tracks your personal research budget and unit size so every entry stays consistent. Court Kingz is a tracking and research tool—it never holds real money or places bookmaker bets.',
    pro:
      'Manages starting bankroll, available balance, unit stake sizing, and historical P&L curve. Syncs unit sizing directly with Court Kings ¼ Kelly controls.',
  },
  mybets: {
    title: 'What is My Bets?',
    proTitle: 'Section guide · My Bets',
    beginner:
      'Your private logbook of saved singles and combined slips so you can review settled results over time.',
    pro:
      'Private ledger of logged singles and multis with settlement status, ROI tracking, and Rocket Ladder verification eligibility.',
  },
});

let sheetBackdrop = null;
let welcomeBackdrop = null;

function syncModeSwitches(mode) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.ckMode = mode;
  for (const btn of document.querySelectorAll('[data-ckx-set-mode]')) {
    const active = btn.dataset.ckxSetMode === mode;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-pressed', String(active));
  }
  for (const label of document.querySelectorAll('[data-ckx-mode-status]')) {
    label.textContent =
      mode === 'beginner'
        ? 'Beginner Mode active · Simple everyday English & guided cards'
        : 'Pro Mode active · Full NBA statistical tables & technical metrics';
  }
  refreshMemberBoxDrops(mode);
}

export function openGlossarySheet(focusTerm = null) {
  if (typeof document === 'undefined') return;
  closeGlossarySheet();

  let focusObj = null;
  if (typeof focusTerm === 'string' && CK_GLOSSARY[focusTerm]) {
    focusObj = CK_GLOSSARY[focusTerm];
  } else if (focusTerm && typeof focusTerm === 'object' && focusTerm.title && focusTerm.body) {
    focusObj = focusTerm;
  }

  const entries = Object.entries(CK_GLOSSARY);
  const el = document.createElement('div');
  el.className = 'ckx-backdrop';
  el.setAttribute('data-testid', 'ck-glossary-sheet');
  el.innerHTML = `
    <div class="ckx-dialog" role="dialog" aria-modal="true" aria-labelledby="ckx-glossary-heading">
      <div class="ckx-dialog-head">
        <div>
          <p class="ckx-eyebrow">SIMPLE ENGLISH GUIDE</p>
          <h2 id="ckx-glossary-heading">${focusObj ? 'What does this mean?' : 'Basketball & Statistics Guide'}</h2>
        </div>
        <button type="button" class="ckx-close-btn" data-ckx-close-glossary>Close</button>
      </div>
      ${focusObj ? `
        <div class="ckx-focus-term" data-testid="ck-glossary-focus">
          <h3>${esc(focusObj.title)}</h3>
          <p>${esc(focusObj.body)}</p>
        </div>
      ` : ''}
      <p style="margin:0 0 10px;font-size:0.8rem;color:var(--ckx-muted);">
        Tap any topic below for a clear, everyday-English explanation. Matchup scores are research indicators—never a percentage chance of winning.
      </p>
      <div class="ckx-glossary-list">
        ${entries
          .map(
            ([key, item]) => `
            <details class="ckx-info-drop" ${focusTerm === key ? 'open' : ''}>
              <summary>
                <span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">?</span><span>${esc(item.title)}</span></span>
                <span class="ckx-info-caret" aria-hidden="true">▾</span>
              </summary>
              <div class="ckx-info-drop-body"><p>${esc(item.body)}</p></div>
            </details>
          `
          )
          .join('')}
      </div>
    </div>
  `;
  el.addEventListener('click', ev => {
    if (ev.target === el || ev.target.closest('[data-ckx-close-glossary]')) {
      closeGlossarySheet();
    }
  });
  document.body.appendChild(el);
  sheetBackdrop = el;
  el.querySelector('[data-ckx-close-glossary]')?.focus();
}

export function closeGlossarySheet() {
  if (sheetBackdrop) {
    sheetBackdrop.remove();
    sheetBackdrop = null;
  }
}

export function openWelcomeDialog() {
  if (typeof document === 'undefined') return;
  closeWelcomeDialog();
  const cur = getExperienceMode();
  const el = document.createElement('div');
  el.className = 'ckx-backdrop';
  el.setAttribute('data-testid', 'ck-welcome-modal');
  el.innerHTML = `
    <div class="ckx-dialog" role="dialog" aria-modal="true" aria-labelledby="ckx-welcome-heading">
      <div class="ckx-dialog-head">
        <div>
          <p class="ckx-eyebrow">WELCOME TO COURT KINGZ</p>
          <h2 id="ckx-welcome-heading">How would you like to use Court Kingz?</h2>
        </div>
        <button type="button" class="ckx-close-btn" data-ckx-welcome-skip>Skip</button>
      </div>
      <p style="margin:0;font-size:0.86rem;line-height:1.5;color:var(--ckx-muted);">
        Explore NBA players, understand their statistics, and follow your favourite teams. Both modes use the exact same verified NBA data and calculations—you can switch anytime at the top of the screen.
      </p>
      <div class="ckx-welcome-choices">
        <button type="button" class="ckx-choice-card ${cur === 'beginner' ? 'is-recommended' : ''}" data-ckx-welcome-pick="beginner">
          <strong>Beginner Mode</strong>
          <span>Simple everyday English, guided player cards, and clear explanations. No basketball knowledge required.</span>
        </button>
        <button type="button" class="ckx-choice-card ${cur === 'pro' ? 'is-recommended' : ''}" data-ckx-welcome-pick="pro">
          <strong>Pro Mode</strong>
          <span>Full statistical tables, DvP &amp; shot-zone matrices, L5/L10 deltas, and compact research controls.</span>
        </button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <span style="font-size:0.75rem;color:var(--ckx-muted);">You can change this anytime in the top bar or Settings.</span>
        <button type="button" class="ckx-close-btn" data-ckx-welcome-skip>Skip for now</button>
      </div>
    </div>
  `;
  el.addEventListener('click', ev => {
    const pick = ev.target.closest('[data-ckx-welcome-pick]');
    if (pick) {
      completeOnboarding(pick.dataset.ckxWelcomePick);
      closeWelcomeDialog();
      return;
    }
    if (ev.target === el || ev.target.closest('[data-ckx-welcome-skip]')) {
      completeOnboarding(null);
      closeWelcomeDialog();
    }
  });
  document.body.appendChild(el);
  welcomeBackdrop = el;
}

export function closeWelcomeDialog() {
  if (welcomeBackdrop) {
    welcomeBackdrop.remove();
    welcomeBackdrop = null;
  }
}

function buildSwitchHtml(mode, testId = '') {
  const tid = testId ? ` data-testid="${testId}"` : '';
  return `
    <div class="ckx-mode-switch" role="group" aria-label="Experience mode"${tid}>
      <button type="button" class="ckx-mode-btn ${mode === 'beginner' ? 'is-active' : ''}" data-ckx-set-mode="beginner" aria-pressed="${mode === 'beginner'}">Beginner</button>
      <button type="button" class="ckx-mode-btn ${mode === 'pro' ? 'is-active' : ''}" data-ckx-set-mode="pro" aria-pressed="${mode === 'pro'}">Pro</button>
    </div>
  `;
}

function mountHeaderSwitch() {
  const top = document.querySelector('.mb-top');
  if (!top || top.querySelector('.ckx-mode-wrap')) return;
  const mode = getExperienceMode();
  const wrap = document.createElement('div');
  wrap.className = 'ckx-mode-wrap';
  wrap.innerHTML = `
    ${buildSwitchHtml(mode, 'ck-header-mode-switch')}
    <button type="button" class="ckx-help-btn" data-ckx-open-glossary title="What do these basketball terms mean?" aria-label="Basketball and statistics guide">?</button>
  `;
  const spacer = top.querySelector('.mb-spacer');
  if (spacer && spacer.nextSibling) {
    top.insertBefore(wrap, spacer.nextSibling);
  } else {
    top.appendChild(wrap);
  }
}

function mountPopoverControls() {
  const stylesGroup = document.querySelector('[data-testid="settings-styles"]');
  const pop = stylesGroup?.closest('.mb-set-pop') || stylesGroup?.parentElement;
  if (!pop || pop.querySelector('.ckx-pop-block')) return;
  const mode = getExperienceMode();
  const block = document.createElement('div');
  block.className = 'ckx-pop-block';
  block.innerHTML = `
    <h3 class="mb-set-h" style="margin:0 0 6px;">Experience mode</h3>
    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
      ${buildSwitchHtml(mode, 'ck-popover-mode-switch')}
      <button type="button" class="ckx-what-btn" data-ckx-replay-welcome>Welcome guide</button>
    </div>
    <p class="mb-small" style="margin:6px 0 0;" data-ckx-mode-status>
      ${mode === 'beginner' ? 'Beginner Mode active · Simple everyday English & guided cards' : 'Pro Mode active · Full NBA statistical tables & technical metrics'}
    </p>
  `;
  pop.appendChild(block);
}

function mountSettingsBoxControls() {
  const grid = document.querySelector('.bla-set-grid');
  const boxBody = grid?.parentElement;
  if (!boxBody || boxBody.querySelector('.ckx-set-panel')) return;
  const mode = getExperienceMode();
  const panel = document.createElement('div');
  panel.className = 'ckx-set-panel';
  panel.innerHTML = `
    <div class="ckx-set-row">
      <div>
        <p class="ckx-eyebrow">EXPERIENCE MODE</p>
        <strong style="font-size:0.95rem;">Beginner or Pro view</strong>
        <p style="margin:3px 0 0;font-size:0.78rem;color:var(--ckx-muted);" data-ckx-mode-status>
          ${mode === 'beginner' ? 'Beginner Mode active · Simple everyday English & guided cards' : 'Pro Mode active · Full NBA statistical tables & technical metrics'}
        </p>
      </div>
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        ${buildSwitchHtml(mode, 'ck-settings-mode-switch')}
        <button type="button" class="ckx-what-btn" data-ckx-open-glossary>Glossary</button>
        <button type="button" class="ckx-what-btn" data-ckx-replay-welcome>Replay welcome</button>
      </div>
    </div>
  `;
  boxBody.insertBefore(panel, grid);
}

function refreshMemberBoxDrops(mode) {
  for (const [boxId, meta] of Object.entries(MEMBER_BOX_GUIDES)) {
    const box = document.querySelector(`[data-box="${boxId}"]`);
    if (!box) continue;
    const body = box.querySelector('.mb-box-b') || box;
    let drop = box.querySelector('.ckx-box-guide-drop');
    if (!drop) {
      drop = document.createElement('details');
      drop.className = 'ckx-info-drop ckx-box-guide-drop';
      body.insertBefore(drop, body.firstChild);
    }
    const summaryText = mode === 'beginner' ? meta.title : meta.proTitle;
    const descText = mode === 'beginner' ? meta.beginner : meta.pro;
    const wasOpen = drop.open;
    drop.innerHTML = `
      <summary>
        <span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>${esc(summaryText)}</span></span>
        <span class="ckx-info-caret" aria-hidden="true">▾</span>
      </summary>
      <div class="ckx-info-drop-body"><p>${esc(descText)}</p></div>
    `;
    drop.open = wasOpen;
  }
}

function hydrateShell() {
  mountHeaderSwitch();
  mountPopoverControls();
  mountSettingsBoxControls();
  refreshMemberBoxDrops(getExperienceMode());
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  getExperienceMode();

  document.addEventListener('click', ev => {
    const modeBtn = ev.target.closest('[data-ckx-set-mode]');
    if (modeBtn) {
      setExperienceMode(modeBtn.dataset.ckxSetMode);
      return;
    }
    const glossBtn = ev.target.closest('[data-ckx-open-glossary]');
    if (glossBtn) {
      const term = glossBtn.dataset.ckGlossaryTerm || null;
      if (glossBtn.dataset.ckGlossaryTitle && glossBtn.dataset.ckGlossaryBody) {
        openGlossarySheet({
          title: glossBtn.dataset.ckGlossaryTitle,
          body: glossBtn.dataset.ckGlossaryBody,
        });
      } else {
        openGlossarySheet(term);
      }
      return;
    }
    const replayBtn = ev.target.closest('[data-ckx-replay-welcome]');
    if (replayBtn) {
      resetOnboardingForReplay();
      openWelcomeDialog();
    }
  });

  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape') {
      closeGlossarySheet();
      closeWelcomeDialog();
    }
  });

  window.addEventListener('ck:experience-mode', ev => {
    const nextMode = ev.detail?.mode || getExperienceMode();
    syncModeSwitches(nextMode);
  });

  window.addEventListener('ck:open-glossary', ev => {
    openGlossarySheet(ev.detail || null);
  });

  let scheduled = false;
  const observer = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      hydrateShell();
    });
  });

  if (document.body) {
    hydrateShell();
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    window.addEventListener('DOMContentLoaded', () => {
      hydrateShell();
      observer.observe(document.body, { childList: true, subtree: true });
    });
  }
}
