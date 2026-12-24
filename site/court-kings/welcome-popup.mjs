// First-run welcome popup for Props: TV Mode, Connect Phone, Skip for now, plus a read-only
// play-Coin unit line. It only links to existing flows (no QR is made here, no settings are saved).
// "Seen" lives in localStorage under a ck.* key, which the account sync already copies to the account.
export const WELCOME_SEEN_KEY = 'ck.welcome.popup.v1';

const money = n => (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });

export function welcomeSeen(storage) {
  try { return storage?.getItem(WELCOME_SEEN_KEY) === '1'; } catch { return false; }
}
export function markWelcomeSeen(storage) {
  try { storage?.setItem(WELCOME_SEEN_KEY, '1'); } catch {}
}

// Existing members (onboarding already completed) and guests never see it.
export function welcomeEligible({ guest, onboardingCompleted, seen }) {
  return !guest && !onboardingCompleted && !seen;
}

export function sizingLine(bankroll, unit) {
  if (!(Number.isFinite(bankroll) && bankroll > 0 && Number.isFinite(unit) && unit > 0)) return '';
  const pct = Math.round((unit / bankroll) * 1000) / 10;
  return `Unit size: ${pct}% of ${money(bankroll)} play Coins = ${money(unit)} play Coins per unit. Play Coins are play-only and have no real-world value.`;
}

// On a phone, Connect Phone opens the existing code-entry page (type the TV code).
// On desktop it opens the TV page, which shows the short-lived QR and code for the phone to use.
// Preview-only play-Coin setup. Nothing here is saved: persisting a bankroll or unit % is blocked on a rule decision.
export const COIN_SETUP_MIN = 100;
export const COIN_SETUP_MAX = 10000;
export const UNIT_PCT_CHOICES = Object.freeze([1, 2, 3, 4, 5]);
export function coinsPerUnit(coins, pct, max = COIN_SETUP_MAX) {
  const c = Number(coins), p = Number(pct);
  if (!(Number.isFinite(c) && c >= COIN_SETUP_MIN && c <= max && UNIT_PCT_CHOICES.includes(p))) return null;
  return Math.round(c * p) / 100;
}

// Review-only research prompt for Grok, ChatGPT, Dot or Claude. No sportsbook, real money, logins or bet actions.
export function reviewOnlyPrompt({ coins, pct, max } = {}) {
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
    'Past results do not predict future games.',
  ].join('\n');
}

export function connectPhoneHref(isPhone) {
  return isPhone ? '/tv-connect' : '/live?tv=1';
}

export const USERNAME_RE = /^[A-Za-z0-9_]{3,12}$/;
export function welcomePopupHtml({ isPhone, step = 1, coins = 500, pct = 2, error = '', username = '', max = COIN_SETUP_MAX } = {}) {
  const head = `
    <div class="cks-wp-backdrop"></div>
    <section class="cks-wp ${isPhone ? 'is-sheet' : 'is-modal'}" role="dialog" aria-modal="true" aria-labelledby="cks-wp-title" data-testid="ck-welcome-popup" data-step="${step}">
      <p class="ckx-eyebrow">WELCOME TO PROPS · STEP ${step} OF 2</p>`;
  const foot = `<p class="cks-sub cks-wp-foot">You can change your unit % any time in Settings.</p></section>`;
  if (step === 1) {
    return head + `
      <h2 id="cks-wp-title">Set up your play Coins</h2>
      <p class="cks-sub">Pick your starting bankroll and your unit size. You choose your starting Coins once, so pick carefully. Coins are play-only and have no real-world value.</p>
      <label class="cks-sub">Choose your username (3 to 12 letters, numbers or _). Shown on leaderboards, so don't use your real name or email.
        <input type="text" maxlength="12" autocomplete="off" autocapitalize="off" spellcheck="false" value="${username}" data-wp-username data-testid="ck-welcome-username" placeholder="e.g. HoopKing23">
      </label>
      <label class="cks-sub">Starting play Coins (${COIN_SETUP_MIN} to ${max.toLocaleString('en-US')})
        <input type="number" min="${COIN_SETUP_MIN}" max="${max}" step="1" value="${coins}" data-wp-coins inputmode="numeric" data-testid="ck-welcome-coins">
      </label>
      <p class="cks-sub">Unit size: one unit is this % of your available balance</p>
      <div class="cks-wp-pcts" role="group" aria-label="Unit percentage">${UNIT_PCT_CHOICES.map(p => `<button type="button" data-wp-pct="${p}" class="${p === pct ? 'is-on' : ''}">${p}%</button>`).join('')}</div>
      <p class="cks-wp-size" data-wp-result data-testid="ck-welcome-result"></p>
      <p class="cks-sub">After each bet your balance changes, so the next unit is recalculated from the new balance.</p>
      ${error ? `<p class="cks-wp-error" role="alert" data-testid="ck-welcome-error">${error}</p>` : ''}
      <div class="cks-wp-actions">
        <button type="button" class="cks-btn cks-wp-btn" data-act="welcome-save" data-testid="ck-welcome-save">Save and continue</button>
      </div>
      <button type="button" class="cks-wp-skip" data-act="welcome-skip">Skip for now</button>
      ${foot}`;
  }
  return head + `
    <h2 id="cks-wp-title">Copy this into your AI chat</h2>
    <p class="cks-sub">Paste it into ChatGPT, Grok, Dot or Claude and let your AI assistant take it from there. Review-only research: no bets, no logins, play Coins only.</p>
    <textarea readonly rows="8" data-wp-prompt data-testid="ck-welcome-prompt">${reviewOnlyPrompt({ coins, pct, max })}</textarea>
    <div class="cks-wp-actions">
      <button type="button" class="cks-btn cks-wp-btn" data-act="welcome-copy" data-testid="ck-welcome-copy">Copy prompt</button>
      <button type="button" class="cks-btn cks-wp-btn" data-act="welcome-done" data-testid="ck-welcome-done">Start using Props</button>
    </div>
    <p class="cks-sub">Pair a TV later: <a href="/live?tv=1" data-act="welcome-go">TV Mode</a> · <a href="${connectPhoneHref(isPhone)}" data-act="welcome-go">Connect Phone</a></p>
    ${foot}`;
}
