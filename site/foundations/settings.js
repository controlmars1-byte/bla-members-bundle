import { chooseAppearance, currentAppearance } from './appearance.js';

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
  container.innerHTML = `<header class="ck-view-heading"><p class="ck-eyebrow">SETTINGS / HOW TO</p><h1>Know your challenge.</h1><p>Three steps to follow Tiffany's in-app challenges and understand virtual units.</p><span class="ck-chip">Planning guide · No account changes</span></header>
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
    <section class="ck-feature-grid ck-howto-guide" aria-label="Three-step challenge guide">
      <article class="ck-feature-card"><span class="ck-feature-index">01 / READ THE ROUND</span><h2>Choose your view.</h2><p>Open a posted COURT-KINGZ challenge. Check the player, game, overall goal and your own accepted entry. A preview is still waiting for a live round.</p><a class="ck-inline-link" href="#challenges">Open the Challenge Centre ↗</a></article>
      <article class="ck-feature-card"><span class="ck-feature-index">02 / UNDERSTAND UNITS</span><h2>Make the numbers clear.</h2><p>A unit is a planning size. Multiply virtual Coins per unit by the published number of units. This calculator does not spend Coins or enter a challenge.</p><a class="ck-inline-link" href="#settings" data-focus-calculator>Use the virtual-unit calculator ↓</a></article>
      <article class="ck-feature-card"><span class="ck-feature-index">03 / FOLLOW THE GAME</span><h2>Watch your progress.</h2><p>The made-three counter updates even before your entry qualifies. Its green state follows your accepted line; the round goal is shown separately. Final results need confirmation.</p><a class="ck-inline-link" href="#three-point-made">Open the live hoop ↗</a></article>
    </section>
    <section class="ck-two-column ck-garage-notes"><div class="ck-panel"><p class="ck-eyebrow">VIRTUAL UNITS</p><h2>Plan in Coins.</h2><form class="ck-creator-form" data-unit-form><label for="virtual-unit-size">Virtual Coins per unit<input id="virtual-unit-size" name="coinSize" type="number" min="0" max="1000000000" step="0.01" inputmode="decimal" autocomplete="off"></label><label for="virtual-unit-count">Published units<input id="virtual-unit-count" name="unitCount" type="number" min="0" max="1000" step="0.01" inputmode="decimal" autocomplete="off"></label><output class="ck-chip" data-unit-result aria-live="polite">Enter both values to calculate.</output><p class="ck-small">Planning only. Use the approved round's units and funding rules before entering it. A calculation here does not reserve or deduct Coins.</p></form></div>
    <div class="ck-panel"><p class="ck-eyebrow">ASK FOR AN EXPLANATION</p><h2>A prompt you can copy.</h2><p>Use this with your preferred assistant to explain the challenge records you provide. It cannot verify your account or place an entry.</p><label class="ck-howto-prompt-label" for="challenge-guide-prompt">Challenge explanation prompt</label><textarea id="challenge-guide-prompt" class="ck-howto-prompt" rows="16" readonly spellcheck="false"></textarea><div class="ck-actions"><button class="ck-button" type="button" data-copy-guide>Copy explanation prompt</button></div><p class="ck-small" data-copy-guide-status role="status"></p></div></section>`;
  const themeOptions = container.querySelector('[data-appearance-options]');
  const themeStatus = container.querySelector('[data-appearance-status]');
  const root = container.ownerDocument.documentElement;
  if (!showAppearance) themeOptions.closest('.ck-appearance').hidden = true;
  themeOptions.querySelector(`input[value="${currentAppearance(root)}"]`).checked = true;
  const themeChange = event => {
    if (event.target.name !== 'ck-appearance' || !event.target.checked) return;
    const { theme, saved } = chooseAppearance(root, event.target.value);
    const label = { neon: 'Neon', glass: 'Glass', pro: 'Pro' }[theme];
    themeStatus.textContent = saved ? `${label} saved for this browser.` : `${label} applied for this visit. This browser couldn’t save it.`;
  };
  themeOptions.addEventListener('change', themeChange);
  const form = container.querySelector('[data-unit-form]');
  const result = container.querySelector('[data-unit-result]');
  const prompt = container.querySelector('#challenge-guide-prompt');
  const copy = container.querySelector('[data-copy-guide]');
  const feedback = container.querySelector('[data-copy-guide-status]');
  const focus = container.querySelector('[data-focus-calculator]');
  prompt.value = GUIDE_PROMPT;
  let disposed = false;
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
  return () => { disposed = true; themeOptions.removeEventListener('change', themeChange); form.removeEventListener('input', calculate); form.removeEventListener('submit', submit); copy.removeEventListener('click', copyPrompt); focus.removeEventListener('click', focusCalculator); };
}
