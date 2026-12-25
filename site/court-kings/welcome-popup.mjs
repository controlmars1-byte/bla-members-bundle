// First-run welcome popup for Props: TV Mode, Connect Phone, Skip for now, plus a read-only
// play-Coin unit line. It only links to existing flows (no QR is made here, no settings are saved).
// "Seen" lives in localStorage under a ck.* key, which the account sync already copies to the account.
export const WELCOME_SEEN_KEY = 'ck.welcome.popup.v1';

const money = n => (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function welcomeSeen(storage) {
  try { return storage?.getItem(WELCOME_SEEN_KEY) === '1'; } catch { return false; }
}
export function markWelcomeSeen(storage) {
  try { storage?.setItem(WELCOME_SEEN_KEY, '1'); } catch {}
}

// Signed-in members see the setup overlay until the account save is done.
// Fixture boards that mark the popup seen, or finish onboarding without a setup API, stay clear.
export function welcomeEligible({ guest, onboardingCompleted, seen, setupDone } = {}) {
  if (guest || seen) return false;
  if (setupDone === true) return false;
  if (setupDone === false) return true;
  return !onboardingCompleted;
}

export function sizingLine(bankroll, unit) {
  if (!(Number.isFinite(bankroll) && bankroll > 0 && Number.isFinite(unit) && unit > 0)) return '';
  const pct = Math.round((unit / bankroll) * 1000) / 10;
  return `Unit size: ${pct}% of ${money(bankroll)} play Coins = ${money(unit)} play Coins per unit. Play Coins are play-only and have no real-world value.`;
}

// On a phone, Connect Phone opens the existing code-entry page (type the TV code).
// On desktop it opens the TV page, which shows the short-lived QR and code for the phone to use.
export const COIN_SETUP_MIN = 100;
export const COIN_SETUP_MAX = 10000;
export const UNIT_PCT_CHOICES = Object.freeze([1, 2, 3, 4, 5]);
export const AI_PROMPT_MIN = 12;
export const AI_PROMPT_MAX = 4000;
export function coinsPerUnit(coins, pct, max = COIN_SETUP_MAX) {
  const c = Number(coins), p = Number(pct);
  if (!(Number.isFinite(c) && c >= COIN_SETUP_MIN && c <= max && UNIT_PCT_CHOICES.includes(p))) return null;
  return Math.round(c * p) / 100;
}

export function normalizeAiPrompt(value) {
  const text = String(value ?? '').replace(/\r\n/g, '\n').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (text.length < AI_PROMPT_MIN || text.length > AI_PROMPT_MAX) return '';
  return text;
}

// Prompt 1 (owner's exact wording, 26 Dec 2026).
export const SINGLE_SOURCE_PROMPT = 'Act as my COURT KINGZ NBA research assistant. Use my selected authorized NBA statistics provider. Follow the current COURT KINGZ site rules, verify player availability, matchup, minutes, pace and recent performance, and explain your findings in plain English. Never invent missing data. Use virtual Play Coins only and leave every game decision to me.';

// Prompt 2 (owner's exact wording, 26 Dec 2026).
export const MULTI_SOURCE_PROMPT = 'Act as my COURT KINGZ NBA research assistant. Cross-check publicly available or authorized basketball statistics from multiple providers. Compare their data, flag discrepancies and explain the evidence behind each finding. Follow the current COURT KINGZ site rules. Never fabricate statistics or automate real-money wagering. Use virtual Play Coins only.';

// Prompt 3, optional (owner's exact wording, 26 Dec 2026).
export const NEWS_PROMPT = 'Act as my NBA news assistant. Ask me which teams and players to follow, what time I want updates and how long before tip-off. Research verified injury reports, lineup changes, minutes updates and relevant NBA news. Send a concise opt-in summary with source links. Alert me only to meaningful changes. Let me pause or cancel updates anytime.';

// Review-only research prompt for Grok, ChatGPT, Dot or Claude. No sportsbook, real money, logins or bet actions.
export function reviewOnlyPrompt({ coins, pct, max, mode } = {}) {
  if (mode === 'one') return SINGLE_SOURCE_PROMPT;
  if (mode === 'many') return MULTI_SOURCE_PROMPT;
  const unit = coinsPerUnit(coins, pct, max);
  const sizing = unit == null
    ? 'I will tell you my play-Coin bankroll and unit size when I start.'
    : `My play-Coin bankroll is ${money(coins)} Coins and my unit preference is ${pct}%, which is ${money(unit)} Coins per unit at the start. Each unit is that percentage of my available balance at the time, so it recalculates as my balance changes.`;
  return [
    'You are a research assistant for COURT KINGZ, an NBA prop research site.',
    'Use only verified NBA statistics (season, last 5, last 10, minutes, matchup). Never invent stats, odds or results.',
    sizing + ' Coins are play-only: they cannot be bought, sold or cashed out and have no real-world value.',
    'Review only. Explain the reasoning behind each prop I show you and what could make it wrong.',
    'Do not place, suggest placing, or automate any bet. Do not ask for or store any password, login, account number or payment detail.',
    mode === 'one' ? 'Use ONE authorized basketball statistics source for this research, and name it.' : mode === 'many' ? 'Compare SEVERAL authorized basketball statistics sources. Pick the best source for each question and spread your requests across them so no single source is overused.' : '',
    'Past results do not predict future games.',
  ].filter(Boolean).join('\n');
}

export function connectPhoneHref(isPhone) {
  return isPhone ? '/tv-connect' : '/live?tv=1';
}

export const USERNAME_RE = /^[A-Za-z0-9_]{3,12}$/;
export function welcomePopupHtml({ isPhone, coins = 500, pct = 2, error = '', username = '', aiPrompt = '', max = COIN_SETUP_MAX, mode = 'many' } = {}) {
  const prompt = aiPrompt || reviewOnlyPrompt({ coins, pct, max, mode });
  return `
    <div class="cks-wp-backdrop" data-testid="ck-welcome-backdrop"></div>
    <section class="cks-wp cks-wp-graffiti cks-wp-setup ${isPhone ? 'is-sheet' : 'is-modal'}" role="dialog" aria-modal="true" aria-labelledby="cks-wp-title" data-testid="ck-welcome-popup">
      <p class="cks-wp-welcome" data-testid="ck-welcome-graffiti">Welcome to Court Kingz</p>
      <h2 id="cks-wp-title">Finish your setup</h2>
      <p class="cks-sub cks-wp-lead">Choose your handle, AI prompt, starting Play Coins bankroll and bankroll percentage. Play Coins only, no cash value.</p>
      <p class="cks-wp-step">Step 1 · Put this prompt into your AI</p>
      <div class="cks-wp-modes" role="group" aria-label="Prompt choice">
        <div class="cks-wp-pcard ${mode === 'one' ? 'is-on' : ''}"><button type="button" data-wp-mode="one" data-testid="ck-welcome-mode-one">One source</button><button type="button" class="cks-wp-copy" data-act="welcome-copy" data-copy-text="${esc(SINGLE_SOURCE_PROMPT)}" data-testid="ck-welcome-copy-one">Copy</button></div>
        <div class="cks-wp-pcard ${mode !== 'one' ? 'is-on' : ''}"><button type="button" data-wp-mode="many" data-testid="ck-welcome-mode-many">Several sources <em>(recommended)</em></button><button type="button" class="cks-wp-copy" data-act="welcome-copy" data-copy-text="${esc(MULTI_SOURCE_PROMPT)}" data-testid="ck-welcome-copy-many">Copy</button></div>
      </div>
      <textarea rows="2" maxlength="${AI_PROMPT_MAX}" data-wp-prompt data-testid="ck-welcome-prompt" spellcheck="false" aria-label="Your saved AI prompt">${esc(prompt)}</textarea>
      <p class="cks-wp-step">Step 2 · Set your settings</p>
      <label class="cks-sub">Username
        <input type="text" maxlength="12" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(username)}" data-wp-username data-testid="ck-welcome-username" placeholder="3 to 12 letters, numbers or _">
      </label>
      <label class="cks-sub">Starting bankroll in Play Coins (${COIN_SETUP_MIN} to ${max.toLocaleString('en-US')})
        <input type="number" min="${COIN_SETUP_MIN}" max="${max}" step="1" value="${coins}" data-wp-coins inputmode="numeric" data-testid="ck-welcome-coins">
      </label>
      <p class="cks-sub">Play Coins only. They have no cash value and cannot be cashed out.</p>
      <p class="cks-sub">Bankroll percentage allocation <strong>(2% recommended)</strong></p>
      <div class="cks-wp-pcts" role="group" aria-label="Bankroll percentage allocation">${UNIT_PCT_CHOICES.map(p => `<button type="button" data-wp-pct="${p}" data-testid="ck-welcome-pct-${p}" class="${p === pct ? 'is-on' : ''}">${p}%</button>`).join('')}</div>
      <div class="cks-wp-optional"><span>Optional · NBA news alerts prompt</span><button type="button" class="cks-wp-copy" data-act="welcome-copy" data-copy-text="${esc(NEWS_PROMPT)}" data-testid="ck-welcome-copy-news">Copy</button></div>
      <p class="cks-wp-size" data-wp-result data-testid="ck-welcome-result"></p>
      ${error ? `<p class="cks-wp-error" role="alert" data-testid="ck-welcome-error">${esc(error)}</p>` : ''}
      <button type="button" class="cks-btn cks-wp-btn cks-wp-start cks-wp-start-small" data-act="welcome-save" data-testid="ck-welcome-save">Save &amp; Start</button>
      <p class="cks-sub cks-wp-foot">You can review these saved values in Profile, Settings, and AI. Play Coins only, no cash value.</p>
    </section>`;
}
