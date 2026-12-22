import { chooseAppearance, currentAppearance } from './appearance.js';
import { getExperienceMode, resetOnboardingForReplay, setExperienceMode } from './experience-mode.js';
import { openGlossarySheet, openWelcomeDialog } from './experience-shell.js';

const GUIDE_PROMPT = `Help me understand this COURT-KINGZ virtual challenge using only the records I provide.

1. Summarise the player, game, round goal, my accepted entry condition and the current confirmed progress. Mark anything missing as unknown.
2. Show the virtual Coins required for the published units, using my chosen virtual Coins per unit. Keep the main leg and any approved extensions separate.
3. Give me a short checklist to review inside COURT-KINGZ. Distinguish a live round from a preview, and observed progress from final settlement.

This is a read-only explanation. Do not submit entries, change my account or invent selections, odds or results.

Challenge records:
[Paste the relevant COURT-KINGZ details here]

Virtual Coins per unit:
[Enter your planning amount]`;

export function mountSettings(container, { notify, showAppearance = true } = {}) {
  const root = container.ownerDocument.documentElement;
  container.innerHTML = `<header class="ck-view-heading"><p class="ck-eyebrow">INFO &amp; SETTINGS</p><h1>Info &amp; Settings</h1><p>Every rule in one place, then your settings.</p></header>
    <section class="ck-panel ck-info-page" id="info" aria-labelledby="ck-info-title" data-info-page>
      <p class="ck-eyebrow">INFO</p><h2 id="ck-info-title">How COURT KINGZ works</h2>
      <p class="ck-small">Short answers to everything on the site. Tap a topic to open it.</p>
      <div class="ck-info-list" style="display:grid;gap:8px;margin-top:10px;"><details class="ckx-info-drop"><summary><span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>Prop scores (0–100)</span></span><span class="ckx-info-caret" aria-hidden="true">▾</span></summary><div class="ckx-info-drop-body"><p>Every prop starts at 50. Matchup (±20), Last 10 form (±16), Shot zones (±8) and Pace (±6) move it up or down. A score is research, not a win chance.</p></div></details><details class="ckx-info-drop"><summary><span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>Top Props</span></span><span class="ckx-info-caret" aria-hidden="true">▾</span></summary><div class="ckx-info-drop-body"><p>A Top Prop needs 2 green stats, a score of 60+, and hits in 70%+ of the last 5 games. Points props need green Matchup and Shot zones; other props need green Matchup and Rank.</p></div></details><details class="ckx-info-drop"><summary><span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>Props filters</span></span><span class="ckx-info-caret" aria-hidden="true">▾</span></summary><div class="ckx-info-drop-body"><ul><li><strong>Cushion</strong>: last 5 games average beats the line by 15%+.</li><li><strong>More minutes</strong>: playing 3+ more minutes lately.</li><li><strong>Big 3pt shooters</strong>: 6+ three-point shots a game.</li><li><strong>Hot form</strong>: hit the line in 6+ of the last 10.</li><li><strong>Easy matchup</strong>: weak defence plus a fast pace.</li></ul></div></details><details class="ckx-info-drop"><summary><span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>Coins &amp; slips</span></span><span class="ckx-info-caret" aria-hidden="true">▾</span></summary><div class="ckx-info-drop-body"><p>Coins are play-only and have no real-world value. Each slip has 1 or 2 legs. Up to 2 slips a day, and never more than 5% of your opening balance a day. Pick your entry size (1–5%) below; your balance can lower it: up to 500 Coins 1%, up to 1,000 Coins 2%, up to 10,000 Coins 3%, above that 5%.</p></div></details><details class="ckx-info-drop"><summary><span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>Rocket Ladder</span></span><span class="ckx-info-caret" aria-hidden="true">▾</span></summary><div class="ckx-info-drop-body"><p>10 levels, one pick a day: a single or a 2-leg parlay at combined odds of $1.50 or more. Each win moves you up a level; a loss ends the ladder.</p></div></details><details class="ckx-info-drop"><summary><span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>Joining a ladder late</span></span><span class="ckx-info-caret" aria-hidden="true">▾</span></summary><div class="ckx-info-drop-body"><p>Join Tiffany&#39;s or a member&#39;s ladder any time with 50, 100 or 150 Coins. You start at the level it&#39;s on that day and grow with each winning day from then. Late joiners follow only: no NFT Card prizes.</p></div></details><details class="ckx-info-drop"><summary><span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>Cash out &amp; Crowns</span></span><span class="ckx-info-caret" aria-hidden="true">▾</span></summary><div class="ckx-info-drop-body"><p>Cash out opens after 4 wins and pays your full total in Coins. From Level 7 you hold Crowns equal to your level (7, 8, 9). Finish Level 10 to win 20 Crowns. Cashing out or losing keeps none.</p></div></details><details class="ckx-info-drop"><summary><span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>NFT Card prizes</span></span><span class="ckx-info-caret" aria-hidden="true">▾</span></summary><div class="ckx-info-drop-body"><p>Each ladder level unlocks one NFT Card, 10 in all. Only ladders started from Level 1 qualify.</p></div></details><details class="ckx-info-drop"><summary><span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>Filter Recommendations</span></span><span class="ckx-info-caret" aria-hidden="true">▾</span></summary>
  <div class="ckx-info-drop-body">
    <ul>
      <li><strong>Rebound Signal:</strong> See the saved rebound selections for this slate.</li>
      <li><strong>Steal Signal:</strong> See the saved steals selections for this slate.</li>
      <li><strong>Block Signal:</strong> See the saved blocks selections for this slate.</li>
      <li><strong>King Signal:</strong> Review the slate’s saved scoring selections when available.</li>
      <li><strong>Queen Signal + Alt Lines:</strong> Review saved Queen Signal selections and treat lower lines as a separate research comparison.</li>
    </ul>
    <p>In a five-slate historical replay, Queen Signal with lower hypothetical lines cleared <strong>22 of 24 lines (91.7%)</strong>. This wasn’t a live odds test or a predicted hit rate. The replay used December 17–21, 2026 (US Eastern), with later season data. Counting one alternate line per player, game and market, 11 of 12 cleared; the final two slates split 2–2.</p>
    <p>Two examples from separate games: <a href="https://statsdmz.nba.com/pdfs/20261219/20261219_ORLATL.pdf">Anthony Black recorded 4 assists on December 19</a>, and <a href="https://www.nba.com/game/0022600406/box-score">Victor Wembanyama recorded 12 rebounds on December 20</a>. Both fell short of the original posted lines but cleared the research thresholds.</p>
  </div>
</details></div>
    </section>
    <section class="ck-panel ckx-set-panel" aria-labelledby="ck-how-scoring-title">
      <div class="ckx-set-row">
        <div>
          <p class="ck-eyebrow">COURT KINGS · SCORING &amp; GLOSSARY</p>
          <h2 id="ck-how-scoring-title" style="margin:0;font-size:1.1rem;">How Court Kings 0–100 Scoring Works</h2>
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <button class="ck-button ck-button-gold" type="button" data-ckx-open-how-this-works>How This Works</button>
          <button class="ck-button ck-button-quiet" type="button" data-open-guide-glossary>Basketball glossary</button>
        </div>
      </div>
    </section>
    <section class="ck-panel ck-appearance" aria-labelledby="ck-appearance-title">
      <p class="ck-eyebrow">CLUBHOUSE SETTINGS</p><h2 id="ck-appearance-title">Appearance</h2>
      <p>Choose how the Clubhouse looks in this browser. This does not change the main members dashboard or your account.</p>
      <fieldset class="ck-appearance-options" data-appearance-options><legend>Colour theme</legend>
        <div class="ck-appearance-choices">
          <label class="ck-appearance-choice"><input type="radio" name="ck-appearance" value="neon" aria-labelledby="ck-theme-neon"><span><strong id="ck-theme-neon">Neon</strong><small>Cyan and pink on a dark court</small></span></label>
          <label class="ck-appearance-choice"><input type="radio" name="ck-appearance" value="glass" aria-labelledby="ck-theme-glass"><span><strong id="ck-theme-glass">Glass</strong><small>Light white and frosted surfaces</small></span></label>
          <label class="ck-appearance-choice"><input type="radio" name="ck-appearance" value="pro" aria-labelledby="ck-theme-pro"><span><strong id="ck-theme-pro">Pro</strong><small>Matte black and white</small></span></label>
        </div>
      </fieldset>
      <p class="ck-appearance-status" data-appearance-status role="status"></p>
    </section>
    <section class="ck-panel ck-appearance" aria-labelledby="ck-entry-size-title" data-entry-size hidden>
      <p class="ck-eyebrow">COINS · SITE RULES</p><h2 id="ck-entry-size-title">Your entry size</h2>
      <p>Choose the most you want to stake per slip, as a share of your opening Coins balance each day. The full rules are under Info at the top of this page.</p>
      <fieldset class="ck-appearance-options" data-entry-size-options><legend>Entry size</legend>
        <div class="ck-appearance-choices">${[1, 2, 3, 4, 5].map((n) => `<label class="ck-appearance-choice"><input type="radio" name="ck-entry-size" value="${n}"><span><strong>${n}%</strong></span></label>`).join('')}</div>
      </fieldset>
      <p class="ck-small" data-entry-size-today aria-live="polite"></p>
      <p class="ck-appearance-status" data-entry-size-status role="status"></p>
    </section>
    <section class="ck-feature-grid ck-howto-guide" aria-label="Three-step challenge guide">
      <article class="ck-feature-card"><span class="ck-feature-index">01 / READ THE ROUND</span><h2>Choose your view.</h2><p>Open a posted challenge and check the player, game and goal.</p><a class="ck-inline-link" href="#challenges">Open the Challenge Center ↗</a></article>
      <article class="ck-feature-card"><span class="ck-feature-index">02 / UNDERSTAND UNITS</span><h2>Make the numbers clear.</h2><p>Coins per unit × number of units. The calculator never spends Coins.</p><a class="ck-inline-link" href="#settings" data-focus-calculator>Use the virtual-unit calculator ↓</a></article>
      <article class="ck-feature-card"><span class="ck-feature-index">03 / FOLLOW THE GAME</span><h2>Watch your progress.</h2><p>Watch the made-three counter live. Final results need confirmation.</p><a class="ck-inline-link" href="#three-point-made">Open 3-Point Made Challenge ↗</a></article>
    </section>
    <section class="ck-two-column ck-garage-notes"><div class="ck-panel"><p class="ck-eyebrow">VIRTUAL UNITS</p><h2>Plan in Coins.</h2><form class="ck-creator-form" data-unit-form><label for="virtual-unit-size">Virtual Coins per unit<input id="virtual-unit-size" name="coinSize" type="number" min="0" max="1000000000" step="0.01" inputmode="decimal" autocomplete="off"></label><label for="virtual-unit-count">Published units<input id="virtual-unit-count" name="unitCount" type="number" min="0" max="1000" step="0.01" inputmode="decimal" autocomplete="off"></label><output class="ck-chip" data-unit-result aria-live="polite">Enter both values to calculate.</output><details class="ckx-info-drop"><summary><span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>Important virtual-unit planning note</span></span><span class="ckx-info-caret" aria-hidden="true">▾</span></summary><div class="ckx-info-drop-body"><p>Planning only. Use the approved round's units and funding rules before entering it. A calculation here does not reserve or deduct Coins.</p></div></details></form></div>
    <div class="ck-panel"><p class="ck-eyebrow">ASK FOR AN EXPLANATION</p><h2>A prompt you can copy.</h2><details class="ckx-info-drop"><summary><span class="ckx-info-drop-title"><span class="ckx-info-dot" aria-hidden="true">i</span><span>How to use this explanation prompt</span></span><span class="ckx-info-caret" aria-hidden="true">▾</span></summary><div class="ckx-info-drop-body"><p>Use this with your preferred assistant to explain the challenge records you provide. It cannot verify your account or place an entry.</p></div></details><label class="ck-howto-prompt-label" for="challenge-guide-prompt">Challenge explanation prompt</label><textarea id="challenge-guide-prompt" class="ck-howto-prompt" rows="16" readonly spellcheck="false"></textarea><div class="ck-actions"><button class="ck-button" type="button" data-copy-guide>Copy explanation prompt</button></div><p class="ck-small" data-copy-guide-status role="status"></p></div></section>`;
  const themeOptions = container.querySelector('[data-appearance-options]');
  const themeStatus = container.querySelector('[data-appearance-status]');
  if (!showAppearance) themeOptions.closest('.ck-appearance').hidden = true;
  themeOptions.querySelector(`input[value="${currentAppearance(root)}"]`).checked = true;
  const themeChange = event => {
    if (event.target.name !== 'ck-appearance' || !event.target.checked) return;
    const { theme, saved } = chooseAppearance(root, event.target.value);
    const label = { neon: 'Neon', glass: 'Glass', pro: 'Pro' }[theme];
    themeStatus.textContent = saved ? `${label} saved for this browser.` : `${label} applied for this visit. This browser couldn’t save it.`;
  };
  themeOptions.addEventListener('change', themeChange);
  let disposed = false;
  const entryPanel = container.querySelector('[data-entry-size]');
  const entryOptions = container.querySelector('[data-entry-size-options]');
  const entryToday = container.querySelector('[data-entry-size-today]');
  const entryStatus = container.querySelector('[data-entry-size-status]');
  const coinsFmt = (v) => new Intl.NumberFormat('en-AU', { maximumFractionDigits: 2 }).format(v);
  const showEntrySize = (rules, hasAccount) => {
    if (disposed || !rules || !rules.enabled) { entryPanel.hidden = true; return; }
    entryPanel.hidden = false;
    entryOptions.hidden = !hasAccount;
    if (!hasAccount) { entryToday.textContent = 'Open your Coins account to choose your entry size.'; return; }
    const checked = entryOptions.querySelector(`input[value="${rules.choice}"]`);
    if (checked) checked.checked = true;
    const t = rules.today, next = rules.nextChoice;
    entryToday.textContent = (t && rules.choice
      ? `Today: max stake ${coinsFmt(t.maxStake)} Coins (${t.effectivePct}%), ${coinsFmt(t.left)} of ${coinsFmt(t.limit)} Coins and ${Math.max(0, t.maxSlips - t.slips)} of ${t.maxSlips} slips left.`
      : 'Choose an entry size to start placing slips.') + (next ? ` ${next.pct}% starts on ${next.from}.` : '');
  };
  const loadEntrySize = async () => {
    try {
      const r = await fetch('/api/blt', { credentials: 'same-origin' });
      if (!r.ok) return;
      const v = await r.json();
      if (v && v.rules) showEntrySize(v.rules, !!v.account);
    } catch { /* Settings still works without Coins */ }
  };
  const entryChange = async (event) => {
    if (event.target.name !== 'ck-entry-size' || !event.target.checked) return;
    entryStatus.textContent = 'Saving…';
    try {
      const r = await fetch('/api/blt/play-pct', { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pct: Number(event.target.value) }) });
      const v = await r.json().catch(() => ({}));
      if (disposed) return;
      entryStatus.textContent = r.ok ? (v.nextChoice ? `${v.nextChoice.pct}% starts on ${v.starts}. Today stays at ${v.choice}%.` : `${v.choice}% saved.`) : (v.error || 'Could not save. Try again.');
    } catch { if (!disposed) entryStatus.textContent = 'Could not save. Try again.'; }
    loadEntrySize();
  };
  entryOptions.addEventListener('change', entryChange);
  loadEntrySize();
  const onGuideModeClick = event => {
    if (event.target.closest('[data-open-guide-glossary]')) {
      openGlossarySheet();
    }
  };
  container.addEventListener('click', onGuideModeClick);
  const onGlobalMode = () => {};
  window.addEventListener('ck:experience-mode', onGlobalMode);
  const form = container.querySelector('[data-unit-form]');
  const result = container.querySelector('[data-unit-result]');
  const prompt = container.querySelector('#challenge-guide-prompt');
  const copy = container.querySelector('[data-copy-guide]');
  const feedback = container.querySelector('[data-copy-guide-status]');
  const focus = container.querySelector('[data-focus-calculator]');
  prompt.value = GUIDE_PROMPT;
  const calculate = () => {
    const size = form.elements.coinSize;
    const units = form.elements.unitCount;
    if (!size.value || !units.value) { result.textContent = 'Enter both values to calculate.'; return; }
    const amount = Number(size.value) * Number(units.value);
    if (!size.validity.valid || !units.validity.valid || !Number.isFinite(amount)) { result.textContent = 'Use valid non-negative amounts within the displayed limits.'; return; }
    result.textContent = `${new Intl.NumberFormat('en-AU', { maximumFractionDigits: 2 }).format(amount)} virtual Coins planned`;
  };
  const submit = event => event.preventDefault();
  const focusCalculator = event => { event.preventDefault(); form.elements.coinSize.focus(); };
  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(GUIDE_PROMPT);
      if (disposed) return;
      feedback.textContent = 'Prompt copied. Add the challenge records you want explained.';
      notify?.('Challenge explanation prompt copied.');
    } catch {
      if (disposed) return;
      prompt.focus(); prompt.select();
      feedback.textContent = 'Select and copy the prompt above.';
    }
  };
  form.addEventListener('input', calculate);
  form.addEventListener('submit', submit);
  copy.addEventListener('click', copyPrompt);
  focus.addEventListener('click', focusCalculator);
  return () => { disposed = true; container.removeEventListener('click', onGuideModeClick); window.removeEventListener('ck:experience-mode', onGlobalMode); themeOptions.removeEventListener('change', themeChange); entryOptions.removeEventListener('change', entryChange); form.removeEventListener('input', calculate); form.removeEventListener('submit', submit); copy.removeEventListener('click', copyPrompt); focus.removeEventListener('click', focusCalculator); };
}
