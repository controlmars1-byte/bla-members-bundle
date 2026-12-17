// COURT KINGZ AI — Interactive Hub, 7-Step Onboarding, Grok Prompt Studio,
// Challenge Center Sync (Live 3PM & Rocket Ladder) & AI Notifications UI.

import {
  AI_HUB_DEFAULTS,
  BANKROLL_EXAMPLE_ROWS,
  MAX_UNIT_PCT,
  MIN_UNIT_PCT,
  SPORTSBOOK_OPTIONS,
  buildGrokAssistantPrompt,
  createAiNotification,
  createGrokDecision,
  normalizeAiProfile,
  summarizeAiPerformance,
} from './ai-hub.mjs';

const PROFILE_KEY = 'ck.ai.profile.v1';
const DECISIONS_KEY = 'ck.ai.decisions.v1';
const NOTIFS_KEY = 'ck.ai.notifications.v1';

const esc = s =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function emitAiUpdated() {
  try {
    window.dispatchEvent(new CustomEvent('ck:ai-updated'));
  } catch {}
}

export function loadAiProfile() {
  return normalizeAiProfile(readJson(PROFILE_KEY, AI_HUB_DEFAULTS));
}

export function saveAiProfile(patch) {
  const cur = loadAiProfile();
  const next = normalizeAiProfile({ ...cur, ...patch, updatedAt: new Date().toISOString() });
  writeJson(PROFILE_KEY, next);
  emitAiUpdated();
  return next;
}

export function loadAiDecisions() {
  const list = readJson(DECISIONS_KEY, null);
  return Array.isArray(list) ? list : [];
}

export function addAiDecision(input) {
  const profile = loadAiProfile();
  const decision = createGrokDecision(profile, input);
  const next = [decision, ...loadAiDecisions()].slice(0, 120);
  writeJson(DECISIONS_KEY, next);
  pushAiNotification({
    title: `${decision.source}: ${decision.challenge}`,
    body: `${decision.title} · ${decision.unitCoins.toLocaleString('en-AU')} virtual coins (${decision.unitPct}% unit) · ${decision.betFormat}`,
    challenge: decision.challenge,
    severity: 'info',
  });
  return decision;
}

export function settleAiDecision(id, status) {
  const allowed = ['hit', 'miss', 'push', 'void', 'pending'];
  if (!allowed.includes(status)) return null;
  const list = loadAiDecisions();
  let updated = null;
  const next = list.map(d => {
    if (d.id !== id) return d;
    updated = { ...d, status, settledAt: new Date().toISOString() };
    return updated;
  });
  writeJson(DECISIONS_KEY, next);
  if (updated && status !== 'pending') {
    pushAiNotification({
      title: `Result Confirmed (${status.toUpperCase()})`,
      body: `${updated.title} · ${updated.challenge} settled as ${status.toUpperCase()}.`,
      challenge: updated.challenge,
      severity: status === 'hit' ? 'success' : status === 'miss' ? 'warning' : 'info',
    });
  } else {
    emitAiUpdated();
  }
  return updated;
}

export function loadAiNotifications() {
  const list = readJson(NOTIFS_KEY, null);
  if (Array.isArray(list) && list.length) return list;
  const p = loadAiProfile();
  return [
    createAiNotification({
      id: 'welcome-ai-1',
      title: 'COURT KINGZ AI Ready',
      body: `Connected to Live 3PM Challenge & Rocket Ladder Challenge in ${p.modeLabel} (${p.unitPct}% = ${p.unitCoins.toLocaleString('en-AU')} virtual coins/unit).`,
      challenge: 'Court Kings AI',
      severity: 'success',
      read: false,
    }),
  ];
}

export function pushAiNotification(input) {
  const item = createAiNotification(input);
  const next = [item, ...loadAiNotifications()].slice(0, 60);
  writeJson(NOTIFS_KEY, next);
  emitAiUpdated();
  return item;
}

export function markAllAiNotificationsRead() {
  const next = loadAiNotifications().map(n => ({ ...n, read: true }));
  writeJson(NOTIFS_KEY, next);
  emitAiUpdated();
  return next;
}

export function getAiNotificationSummary() {
  const items = loadAiNotifications();
  const unread = items.filter(n => !n.read).length;
  return { items, unread };
}

function fmtCoins(n) {
  return `${Number(n || 0).toLocaleString('en-AU', { maximumFractionDigits: 2 })} coins`;
}

function fmtTime(iso) {
  if (!iso) return 'Just now';
  try {
    return new Intl.DateTimeFormat('en-AU', {
      timeZone: 'Australia/Melbourne',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return 'Recent';
  }
}

function readCachedTopProps() {
  try {
    const raw = sessionStorage.getItem('ck.board.slateCache.v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const props = Array.isArray(parsed?.data?.props) ? parsed.data.props : [];
    return props.slice(0, 5);
  } catch {
    return [];
  }
}

export function mountCourtKingzAiHub(container, { navigate, memberName = 'Member', defaultTab = 'dashboard' } = {}) {
  if (!container) return () => {};
  let activeTab = defaultTab; // 'dashboard' | 'onboarding' | 'alerts'
  let copyFeedback = '';
  let draftTitle = '';
  let draftChallenge = 'Live 3PM Challenge';
  let draftOdds = '1.90';

  const render = () => {
    const p = loadAiProfile();
    const decisions = loadAiDecisions();
    const notifs = loadAiNotifications();
    const unread = notifs.filter(n => !n.read).length;
    const perf = summarizeAiPerformance(p, decisions);
    const topProps = readCachedTopProps();
    const grokPrompt = buildGrokAssistantPrompt(p, { memberName, topProps });

    const liveExampleRows = [
      { setting: 'Your private sportsbook reference', amount: `$${p.referenceBankroll.toLocaleString('en-AU')}` },
      { setting: 'COURT KINGZ starting balance', amount: fmtCoins(p.startingCoins) },
      ...[2, 3, 4, 5].map(pct => ({
        setting: `${pct}% virtual unit${pct === p.unitPct ? ' (Selected)' : ''}`,
        amount: fmtCoins(Math.round((p.startingCoins * pct) / 100)),
        active: pct === p.unitPct,
      })),
    ];

    container.innerHTML = `
      <div class="ckai-wrap" data-testid="court-kingz-ai-hub">
        <!-- Flagship Hero Banner -->
        <section class="ckai-hero">
          <div class="ckai-hero-top">
            <span class="ckai-eyebrow">♛ COURT KINGZ AI · GROK BOT POWERED</span>
            <span class="ckai-status-pill ${p.grokConnected ? 'is-live' : ''}">
              ${p.grokConnected ? '● Grok Connected' : '○ Setup Ready'} · ${esc(p.mode === 'autopilot' ? 'AI Autopilot (Sim)' : 'Manual Research')}
            </span>
          </div>
          <h2 class="ckai-hero-title">Research like a pro. Powered by AI.</h2>
          <p class="ckai-hero-sub">
            Your personal AI sports analyst. Explore the statistics, track your decisions, understand your results and compete against other members. <strong>Track every decision.</strong>
          </p>
          <div class="ckai-hero-chips">
            <span class="ckai-chip"><b>Bankroll:</b> ${esc(fmtCoins(perf.currentCoins))}</span>
            <span class="ckai-chip"><b>Unit (${p.unitPct}%):</b> ${esc(fmtCoins(p.unitCoins))}</span>
            <span class="ckai-chip"><b>Format:</b> ${esc(p.betFormatLabel)}</span>
            <span class="ckai-chip"><b>Sportsbook:</b> ${esc(p.sportsbookName)}</span>
          </div>
          <div class="ckai-safety-strip">
            <span>🛡️ Virtual coins are tracking units only — COURT KINGZ never holds or moves customer funds. Grok never receives sportsbook passwords.</span>
          </div>
        </section>

        <!-- Clean 3-Tab Switcher -->
        <div class="ckai-tabs" role="tablist" aria-label="COURT KINGZ AI sections">
          <button type="button" role="tab" aria-selected="${activeTab === 'dashboard'}" class="ckai-tab ${activeTab === 'dashboard' ? 'is-on' : ''}" data-ckai-tab="dashboard" data-testid="ckai-tab-dashboard">
            Performance &amp; Challenges
          </button>
          <button type="button" role="tab" aria-selected="${activeTab === 'onboarding'}" class="ckai-tab ${activeTab === 'onboarding' ? 'is-on' : ''}" data-ckai-tab="onboarding" data-testid="ckai-tab-onboarding">
            7-Step Setup &amp; Grok Bot
          </button>
          <button type="button" role="tab" aria-selected="${activeTab === 'alerts'}" class="ckai-tab ${activeTab === 'alerts' ? 'is-on' : ''}" data-ckai-tab="alerts" data-testid="ckai-tab-alerts">
            AI Notifications ${unread ? `<span class="ckai-badge">${unread}</span>` : ''}
          </button>
        </div>

        ${
          activeTab === 'dashboard'
            ? `
          <!-- STEP 7: TRACK YOUR PERFORMANCE -->
          <section class="ckai-kpi-grid" aria-label="Performance tracking" data-testid="ckai-performance-grid">
            <div class="ckai-kpi"><small>Starting Bankroll</small><strong>${esc(fmtCoins(perf.startingCoins))}</strong></div>
            <div class="ckai-kpi is-gold"><small>Current Virtual Bankroll</small><strong>${esc(fmtCoins(perf.currentCoins))}</strong></div>
            <div class="ckai-kpi"><small>Unit Size (${perf.unitPct}%)</small><strong>${esc(fmtCoins(perf.unitCoins))}</strong></div>
            <div class="ckai-kpi"><small>Hard Budget Left</small><strong>${esc(fmtCoins(perf.budgetRemainingCoins))}</strong></div>
            <div class="ckai-kpi"><small>Pending / Confirmed</small><strong>${perf.pending} / ${perf.confirmed}</strong></div>
            <div class="ckai-kpi"><small>Confirmed Hit Rate</small><strong>${perf.hitRatePct !== null ? `${perf.hitRatePct}% (${perf.hits}-${perf.misses})` : 'No finals yet'}</strong></div>
          </section>

          <!-- CHALLENGE CENTER CONNECTED TO GROK BOT -->
          <section class="ckai-card" data-testid="ckai-challenge-center">
            <div class="ckai-card-head">
              <div>
                <p class="ckai-kicker">CHALLENGE CENTER · GROK BACKGROUND SYNC</p>
                <h3>Live 3PM Challenge &amp; Rocket Ladder Challenge</h3>
              </div>
              <button type="button" class="ckai-btn ckai-btn-ghost" data-ckai-go="leaderboard">Leaderboard →</button>
            </div>
            <p class="ckai-muted">Both challenges sync directly with your Grok bot settings (${p.unitPct}% unit = ${esc(fmtCoins(p.unitCoins))}, ${esc(p.betFormatLabel)}), tracking every decision and relaying AI notifications in the background.</p>
            <div class="ckai-challenge-grid">
              <article class="ckai-ch-box">
                <div class="ckai-ch-top">
                  <strong>🏀 Live 3PM Challenge</strong>
                  <span class="ckai-pill ${p.connectLive3pm ? 'is-green' : ''}">${p.connectLive3pm ? 'Grok Linked' : 'Paused'}</span>
                </div>
                <p class="ckai-muted">Follow live made-three counters, track accepted lines against the round goal, and receive Grok alerts on every milestone.</p>
                <div class="ckai-ch-meta">Tracked decisions: <b>${perf.live3pmCount}</b> · Unit: <b>${esc(fmtCoins(p.unitCoins))}</b></div>
                <div class="ckai-row-btns">
                  <button type="button" class="ckai-btn ckai-btn-gold" data-ckai-go="three-point-made">Open Live 3PM Challenge →</button>
                </div>
              </article>

              <article class="ckai-ch-box">
                <div class="ckai-ch-top">
                  <strong>🚀 Rocket Ladder Challenge</strong>
                  <span class="ckai-pill ${p.connectRocketLadder ? 'is-green' : ''}">${p.connectRocketLadder ? 'Grok Linked' : 'Paused'}</span>
                </div>
                <p class="ckai-muted">10 Days. 10 Levels. One Mission. Grok monitors your ${esc(p.betFormatLabel)} ladder legs and relays every level unlock.</p>
                <div class="ckai-ch-meta">Tracked decisions: <b>${perf.rocketCount}</b> · Format: <b>${esc(p.betFormatLabel)}</b></div>
                <div class="ckai-row-btns">
                  <button type="button" class="ckai-btn ckai-btn-gold" data-ckai-go="ladder">Open Rocket Ladder →</button>
                </div>
              </article>
            </div>
          </section>

          <!-- GROK ACTIVITY & DECISION HISTORY -->
          <section class="ckai-card" data-testid="ckai-decision-history">
            <div class="ckai-card-head">
              <div>
                <p class="ckai-kicker">TRACK EVERY DECISION · GROK ACTIVITY</p>
                <h3>Decision History &amp; Quick Log</h3>
              </div>
              <button type="button" class="ckai-btn ckai-btn-ghost" data-ckai-tab="onboarding">Configure Grok Prompt</button>
            </div>

            <form class="ckai-log-form" data-ckai-log-form>
              <input type="text" name="title" value="${esc(draftTitle)}" placeholder="e.g. Steph Curry Over 4.5 3PM (Top Prop)" required maxlength="120" />
              <select name="challenge" aria-label="Challenge">
                <option value="Live 3PM Challenge" ${draftChallenge === 'Live 3PM Challenge' ? 'selected' : ''}>Live 3PM Challenge</option>
                <option value="Rocket Ladder Challenge" ${draftChallenge === 'Rocket Ladder Challenge' ? 'selected' : ''}>Rocket Ladder Challenge</option>
                <option value="Court Kings AI" ${draftChallenge === 'Court Kings AI' ? 'selected' : ''}>Court Kings AI</option>
              </select>
              <input type="number" name="odds" value="${esc(draftOdds)}" step="0.01" min="1.01" max="50" aria-label="Decimal odds" style="max-width:92px;" />
              <button type="submit" class="ckai-btn ckai-btn-gold">+ Track (${esc(fmtCoins(p.unitCoins))})</button>
            </form>

            ${
              decisions.length
                ? `
              <ul class="ckai-list">
                ${decisions
                  .slice(0, 12)
                  .map(
                    d => `
                  <li class="ckai-list-item">
                    <div>
                      <div class="ckai-item-title">
                        <strong>${esc(d.title)}</strong>
                        <span class="ckai-pill is-${d.status}">${esc(d.status.toUpperCase())}</span>
                      </div>
                      <div class="ckai-muted">${esc(d.challenge)} · ${esc(d.betFormat)} · <b>${esc(fmtCoins(d.unitCoins))}</b> (${d.unitPct}%)${d.decimalOdds ? ` @ ${d.decimalOdds.toFixed(2)}` : ''} · ${esc(fmtTime(d.createdAt))}</div>
                    </div>
                    ${
                      d.status === 'pending'
                        ? `
                      <div class="ckai-settle-btns">
                        <button type="button" class="ckai-mini is-hit" data-ckai-settle="${esc(d.id)}" data-status="hit">Hit</button>
                        <button type="button" class="ckai-mini is-miss" data-ckai-settle="${esc(d.id)}" data-status="miss">Miss</button>
                        <button type="button" class="ckai-mini" data-ckai-settle="${esc(d.id)}" data-status="void">Void</button>
                      </div>
                    `
                        : ''
                    }
                  </li>
                `
                  )
                  .join('')}
              </ul>
            `
                : `<p class="ckai-muted" style="margin:10px 0 0;">No tracked decisions yet. Log a selection above or copy your personalised Grok prompt in <b>7-Step Setup &amp; Grok Bot</b>.</p>`
            }
          </section>
        `
            : activeTab === 'onboarding'
              ? `
          <!-- 7-STEP ONBOARDING & HOW IT WORKS -->
          <section class="ckai-card" data-testid="ckai-onboarding-wizard">
            <p class="ckai-kicker">HOW IT WORKS · 7-STEP ONBOARDING</p>
            <h3>Configure Your Independent Sportsbook, Virtual Coins &amp; Grok Bot</h3>

            <div class="ckai-step-grid">
              <!-- STEP 1 -->
              <div class="ckai-step">
                <span class="ckai-step-num">Step 1</span>
                <h4>Choose Your Sportsbook</h4>
                <p class="ckai-muted">Choose and fund your own sportsbook independently. 2-leg parlays require alternate lines — otherwise <b>AI Single-Leg Bets</b> are automatically selected.</p>
                <label class="ckai-field">
                  <span>Independent sportsbook</span>
                  <select data-ckai-input="sportsbookId">
                    ${SPORTSBOOK_OPTIONS.map(s => `<option value="${s.id}" ${p.sportsbookId === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
                  </select>
                </label>
                <label class="ckai-check">
                  <input type="checkbox" data-ckai-check="supportsAltLines" ${p.supportsAltLines ? 'checked' : ''} />
                  <span>My sportsbook supports alternate lines for 2-leg parlays</span>
                </label>
                <div class="ckai-rule-box ${p.supportsAltLines ? 'is-ok' : 'is-warn'}" data-testid="ckai-format-status">
                  <strong>Active format: ${esc(p.betFormatLabel)}</strong>
                  <span>${esc(p.betFormatLockedReason || 'Alternate lines enabled — you can choose 2-Leg Alt-Line Parlays or AI Single-Leg Bets.')}</span>
                </div>
                ${
                  p.supportsAltLines
                    ? `
                  <div class="ckai-seg">
                    <button type="button" class="${p.betFormat === 'two_leg_alt_parlay' ? 'is-on' : ''}" data-ckai-set="betFormat" data-val="two_leg_alt_parlay">2-Leg Alt-Line Parlays</button>
                    <button type="button" class="${p.betFormat === 'single_leg' ? 'is-on' : ''}" data-ckai-set="betFormat" data-val="single_leg">AI Single-Leg Bets</button>
                  </div>
                `
                    : ''
                }
              </div>

              <!-- STEP 2 & 3 -->
              <div class="ckai-step">
                <span class="ckai-step-num">Steps 2 &amp; 3</span>
                <h4>Define Bankroll &amp; Virtual Coins</h4>
                <p class="ckai-muted">Enter your private sportsbook reference amount. For example, a <b>$10,000</b> deposit displays as <b>10,000 virtual coins</b>. Coins are tracking units only — COURT KINGZ never holds or moves money.</p>
                <label class="ckai-field">
                  <span>Private reference bankroll ($ → virtual coins)</span>
                  <input type="number" min="0" max="10000000" step="100" value="${p.referenceBankroll}" data-ckai-input="referenceBankroll" data-testid="ckai-bankroll-input" />
                </label>
                <table class="ckai-table" aria-label="Bankroll virtual coins example">
                  <thead><tr><th>Setting</th><th>Amount</th></tr></thead>
                  <tbody>
                    ${liveExampleRows
                      .map(r => `<tr class="${r.active ? 'is-active' : ''}"><td>${esc(r.setting)}</td><td><b>${esc(r.amount)}</b></td></tr>`)
                      .join('')}
                  </tbody>
                </table>
              </div>

              <!-- STEP 4 -->
              <div class="ckai-step">
                <span class="ckai-step-num">Step 4</span>
                <h4>Personalise Unit Size (2%–5%) &amp; Hard Budget</h4>
                <p class="ckai-muted">Set a hard budget limit and pick a conservative unit between <b>2% and 5%</b> of your virtual bankroll.</p>
                <div class="ckai-seg" data-testid="ckai-unit-presets">
                  ${[2, 3, 4, 5]
                    .map(
                      pct => `
                    <button type="button" class="${p.unitPct === pct ? 'is-on' : ''}" data-ckai-set="unitPct" data-val="${pct}">
                      ${pct}% (${Math.round((p.startingCoins * pct) / 100).toLocaleString('en-AU')})
                    </button>
                  `
                    )
                    .join('')}
                </div>
                <label class="ckai-field" style="margin-top:8px;">
                  <span>Conservative unit size: <b>${p.unitPct}% = ${esc(fmtCoins(p.unitCoins))}</b></span>
                  <input type="range" min="${MIN_UNIT_PCT}" max="${MAX_UNIT_PCT}" step="0.5" value="${p.unitPct}" data-ckai-input="unitPct" />
                </label>
                <label class="ckai-field">
                  <span>Hard budget limit (virtual coins)</span>
                  <input type="number" min="0" max="${Math.max(p.startingCoins, 10000)}" step="50" value="${p.hardBudgetCoins}" data-ckai-input="hardBudgetCoins" />
                </label>
              </div>

              <!-- STEP 5 -->
              <div class="ckai-step">
                <span class="ckai-step-num">Step 5</span>
                <h4>Choose Mode &amp; Connected Challenges</h4>
                <div class="ckai-mode-grid">
                  <button type="button" class="ckai-mode-card ${p.mode === 'manual' ? 'is-on' : ''}" data-ckai-set="mode" data-val="manual" data-testid="ckai-mode-manual">
                    <strong>Manual Research</strong>
                    <span>Grok researches, alerts &amp; logs every decision while you place any real bets yourself.</span>
                  </button>
                  <button type="button" class="ckai-mode-card ${p.mode === 'autopilot' ? 'is-on' : ''}" data-ckai-set="mode" data-val="autopilot" data-testid="ckai-mode-autopilot">
                    <strong>AI Autopilot (Simulated)</strong>
                    <span>Simulated competition mode using virtual coins &amp; your ${p.unitPct}% unit on Challenge Center &amp; Leaderboards.</span>
                  </button>
                </div>
                <label class="ckai-check" style="margin-top:10px;">
                  <input type="checkbox" data-ckai-check="connectLive3pm" ${p.connectLive3pm ? 'checked' : ''} />
                  <span>Connect Grok to <b>Live 3PM Challenge</b></span>
                </label>
                <label class="ckai-check">
                  <input type="checkbox" data-ckai-check="connectRocketLadder" ${p.connectRocketLadder ? 'checked' : ''} />
                  <span>Connect Grok to <b>Rocket Ladder Challenge</b></span>
                </label>
                <div class="ckai-rule-box is-warn" style="margin-top:10px;">
                  <strong>Real-Money Safety Guard</strong>
                  <span>Grok NEVER receives sportsbook passwords. Any real-money bet placement requires an approved sportsbook integration, explicit limits, and your direct confirmation.</span>
                </div>
              </div>
            </div>

            <!-- STEP 6: CONNECT GROK -->
            <div class="ckai-grok-box" data-testid="ckai-grok-prompt-section">
              <div class="ckai-card-head">
                <div>
                  <span class="ckai-step-num">Step 6</span>
                  <h4 style="margin:4px 0 0;">Connect Grok — Your Personalised AI Research Prompt</h4>
                </div>
                <div class="ckai-row-btns">
                  <button type="button" class="ckai-btn ckai-btn-gold" data-ckai-copy-prompt data-testid="ckai-copy-grok">Copy Grok Prompt</button>
                  <button type="button" class="ckai-btn ckai-btn-ghost" data-ckai-test-alert>Send Test AI Alert</button>
                </div>
              </div>
              <p class="ckai-muted">Copy and paste this personalised prompt into your Grok bot. It connects your ${esc(p.sportsbookName)} format (${esc(p.betFormatLabel)}), ${p.unitPct}% unit (${esc(fmtCoins(p.unitCoins))}), hard budget (${esc(fmtCoins(p.hardBudgetCoins))}), Live 3PM Challenge, Rocket Ladder Challenge, and live Court Kings Top Props.</p>
              ${copyFeedback ? `<p class="ckai-feedback" role="status">${esc(copyFeedback)}</p>` : ''}
              <textarea class="ckai-prompt-area" rows="13" readonly spellcheck="false" data-testid="ckai-grok-textarea">${esc(grokPrompt)}</textarea>
            </div>
          </section>
        `
              : `
          <!-- AI NOTIFICATIONS TAB -->
          <section class="ckai-card" data-testid="ckai-notifications-panel">
            <div class="ckai-card-head">
              <div>
                <p class="ckai-kicker">AI NOTIFICATIONS &amp; GROK ALERTS</p>
                <h3>Live Alerts Relayed from Grok (${unread} unread)</h3>
              </div>
              <div class="ckai-row-btns">
                <button type="button" class="ckai-btn ckai-btn-ghost" data-ckai-test-alert>+ Simulate Grok Alert</button>
                ${unread ? `<button type="button" class="ckai-btn ckai-btn-gold" data-ckai-mark-read>Mark All Read</button>` : ''}
              </div>
            </div>
            <ul class="ckai-list">
              ${notifs
                .map(
                  n => `
                <li class="ckai-list-item ${n.read ? '' : 'is-unread'}">
                  <div>
                    <div class="ckai-item-title">
                      <strong>${esc(n.title)}</strong>
                      <span class="ckai-pill is-${n.severity}">${esc(n.challenge)}</span>
                    </div>
                    <div class="ckai-muted">${esc(n.body)}</div>
                    <div class="ckai-time">${esc(fmtTime(n.createdAt))}</div>
                  </div>
                </li>
              `
                )
                .join('')}
            </ul>
          </section>
        `
        }
      </div>
    `;
  };

  const onClick = async ev => {
    const tabBtn = ev.target.closest('[data-ckai-tab]');
    if (tabBtn) {
      activeTab = tabBtn.dataset.ckaiTab;
      render();
      return;
    }

    const goBtn = ev.target.closest('[data-ckai-go]');
    if (goBtn) {
      const target = goBtn.dataset.ckaiGo;
      if (typeof navigate === 'function') navigate(target);
      return;
    }

    const setBtn = ev.target.closest('[data-ckai-set]');
    if (setBtn) {
      const key = setBtn.dataset.ckaiSet;
      const val = key === 'unitPct' ? Number(setBtn.dataset.val) : setBtn.dataset.val;
      saveAiProfile({ [key]: val });
      render();
      return;
    }

    const settleBtn = ev.target.closest('[data-ckai-settle]');
    if (settleBtn) {
      settleAiDecision(settleBtn.dataset.ckaiSettle, settleBtn.dataset.status);
      render();
      return;
    }

    if (ev.target.closest('[data-ckai-mark-read]')) {
      markAllAiNotificationsRead();
      render();
      return;
    }

    if (ev.target.closest('[data-ckai-test-alert]')) {
      const p = loadAiProfile();
      pushAiNotification({
        title: `Grok Alert · ${p.connectLive3pm ? 'Live 3PM Challenge' : 'Rocket Ladder Challenge'}`,
        body: `Verified Top Prop matched (${p.betFormatLabel}). Sizing check passed: ${p.unitPct}% unit (${fmtCoins(p.unitCoins)}) within ${fmtCoins(p.hardBudgetCoins)} hard budget.`,
        challenge: p.connectLive3pm ? 'Live 3PM Challenge' : 'Rocket Ladder Challenge',
        severity: 'success',
      });
      copyFeedback = 'Grok alert relayed to AI Notifications and the top header bell.';
      render();
      return;
    }

    if (ev.target.closest('[data-ckai-copy-prompt]')) {
      const p = saveAiProfile({ grokConnected: true, onboardingCompleted: true });
      const prompt = buildGrokAssistantPrompt(p, { memberName, topProps: readCachedTopProps() });
      try {
        await navigator.clipboard.writeText(prompt);
        copyFeedback = 'Personalised Grok prompt copied! Paste it into your Grok bot — Grok Connected status is now active.';
      } catch {
        const ta = container.querySelector('[data-testid="ckai-grok-textarea"]');
        if (ta) { ta.focus(); ta.select(); }
        copyFeedback = 'Prompt selected — press Copy and paste into your Grok bot.';
      }
      pushAiNotification({
        title: 'Grok Bot Prompt Synced',
        body: `Connected in ${p.modeLabel} · ${p.unitPct}% unit (${fmtCoins(p.unitCoins)}) · ${p.betFormatLabel}.`,
        challenge: 'Court Kings AI',
        severity: 'success',
      });
      render();
    }
  };

  const onChange = ev => {
    const inp = ev.target.closest('[data-ckai-input]');
    if (inp) {
      const key = inp.dataset.ckaiInput;
      if (key === 'sportsbookId') {
        const sb = SPORTSBOOK_OPTIONS.find(s => s.id === inp.value);
        saveAiProfile({
          sportsbookId: inp.value,
          supportsAltLines: sb ? sb.defaultAltLines : false,
        });
      } else if (key === 'referenceBankroll' || key === 'unitPct' || key === 'hardBudgetCoins') {
        saveAiProfile({ [key]: Number(inp.value) });
      }
      render();
      return;
    }
    const chk = ev.target.closest('[data-ckai-check]');
    if (chk) {
      saveAiProfile({ [chk.dataset.ckaiCheck]: Boolean(chk.checked) });
      render();
    }
  };

  const onSubmit = ev => {
    const form = ev.target.closest('[data-ckai-log-form]');
    if (!form) return;
    ev.preventDefault();
    const title = form.elements.title?.value?.trim();
    const challenge = form.elements.challenge?.value || 'Court Kings AI';
    const odds = Number(form.elements.odds?.value);
    if (!title) return;
    addAiDecision({
      title,
      challenge,
      decimalOdds: Number.isFinite(odds) && odds > 1 ? odds : null,
      source: loadAiProfile().mode === 'autopilot' ? 'Grok AI Autopilot (Sim)' : 'Grok Research + Member',
    });
    draftTitle = '';
    draftChallenge = challenge;
    render();
  };

  container.addEventListener('click', onClick);
  container.addEventListener('change', onChange);
  container.addEventListener('submit', onSubmit);
  const onExternalUpdate = () => render();
  window.addEventListener('ck:ai-updated', onExternalUpdate);

  render();

  return () => {
    container.removeEventListener('click', onClick);
    container.removeEventListener('change', onChange);
    container.removeEventListener('submit', onSubmit);
    window.removeEventListener('ck:ai-updated', onExternalUpdate);
  };
}

export function renderChallengeGrokBannerHtml(challengeLabel) {
  const p = loadAiProfile();
  const { unread } = getAiNotificationSummary();
  return `
    <div class="ckai-challenge-strip" data-testid="ckai-challenge-grok-banner">
      <div>
        <span class="ckai-eyebrow">♛ COURT KINGZ AI · GROK BOT LINKED</span>
        <strong>${esc(challengeLabel)} · ${esc(p.modeLabel)}</strong>
        <span class="ckai-muted">Unit: <b>${p.unitPct}% (${esc(fmtCoins(p.unitCoins))})</b> · Format: <b>${esc(p.betFormatLabel)}</b> · ${unread} AI alert${unread === 1 ? '' : 's'}</span>
      </div>
      <button type="button" class="ckai-btn ckai-btn-gold" data-ckai-open-hub>Open COURT KINGZ AI →</button>
    </div>
  `;
}

export { BANKROLL_EXAMPLE_ROWS };
