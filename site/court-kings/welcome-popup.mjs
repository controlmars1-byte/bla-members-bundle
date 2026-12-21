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
export function connectPhoneHref(isPhone) {
  return isPhone ? '/tv-connect' : '/live?tv=1';
}

export function welcomePopupHtml({ bankroll, unit, isPhone }) {
  const line = sizingLine(bankroll, unit);
  return `
    <div class="cks-wp-backdrop" data-act="welcome-skip"></div>
    <section class="cks-wp ${isPhone ? 'is-sheet' : 'is-modal'}" role="dialog" aria-modal="true" aria-labelledby="cks-wp-title" data-testid="ck-welcome-popup">
      <p class="ckx-eyebrow">WELCOME TO PROPS</p>
      <h2 id="cks-wp-title">Set up your screens</h2>
      <p class="cks-sub">Use Court Kingz on a TV with your phone as the remote.</p>
      <div class="cks-wp-actions">
        <a class="cks-btn cks-wp-btn" href="/live?tv=1" data-act="welcome-go" data-testid="ck-welcome-tv">TV Mode</a>
        <a class="cks-btn cks-wp-btn" href="${connectPhoneHref(isPhone)}" data-act="welcome-go" data-testid="ck-welcome-phone">Connect Phone</a>
      </div>
      ${isPhone ? '<p class="cks-sub">Connect Phone: enter the code shown on your TV.</p>' : ''}
      ${line ? `<p class="cks-wp-size" data-testid="ck-welcome-size">${line} <a href="/settings">See your choices in Settings</a></p>` : ''}
      <button type="button" class="cks-wp-skip" data-act="welcome-skip">Skip for now</button>
      <p class="cks-sub cks-wp-foot">You can pair a TV any time from Settings.</p>
    </section>`;
}
