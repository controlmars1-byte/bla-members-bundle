/* Signed-in header home for the existing Beginner | Pro switch (owner request, 24 Dec 2026).
   Moves the board's one real switch beside the profile chip and bell. It is never copied, and guests never get it.
   It still calls the same setExperienceMode, so saved choice and behaviour are unchanged. */
import { getExperienceMode, setExperienceMode } from "../foundations/experience-mode.js";

const SWITCH = '[data-testid="ck-board-mode-switch"]';
const html = document.documentElement;
const signedIn = () => html.classList.contains("ck-auth-on") && html.classList.contains("ck-member-signed-in") && !html.classList.contains("ck-guest");

function sync() {
  const mode = getExperienceMode();
  for (const b of document.querySelectorAll(`.ck-public-actions ${SWITCH} [data-mode]`)) {
    const on = b.dataset.mode === mode;
    if (b.classList.contains("is-active") !== on) b.classList.toggle("is-active", on);
    if (b.getAttribute("aria-pressed") !== String(on)) b.setAttribute("aria-pressed", String(on));
  }
}

function place() {
  html.toggleAttribute("data-ck-results", Boolean(document.querySelector(".cks-neon-scorecard"))); // Top Prop Results is open (scorecard-stamps.css)
  const actions = document.querySelector("header .ck-public-actions, header.ck-public-actions, #ck-public-nav .ck-public-actions");
  const slot = document.querySelector(".cks-top-mode-tools");
  const inSlot = slot?.querySelector(SWITCH);
  const inHeader = actions?.querySelector(SWITCH);
  if (!slot) { inHeader?.remove(); return; } // The props board has closed, so its switch goes too.
  if (!signedIn()) { if (inHeader && !inSlot) slot.append(inHeader); return; }
  if (inSlot && actions) { inHeader?.remove(); actions.prepend(inSlot); sync(); }
  if (!slot.firstElementChild && slot.firstChild) slot.replaceChildren(); // Really empty, so its style (:empty) hides it.
}

document.addEventListener("click", ev => {
  const btn = ev.target.closest?.(`.ck-public-actions ${SWITCH} [data-mode]`);
  if (btn && signedIn()) setExperienceMode(btn.dataset.mode);
});
window.addEventListener("ck:experience-mode", sync);
let queued = false;
const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; place(); }); } };
new MutationObserver(queue).observe(document.body, { childList: true, subtree: true });
new MutationObserver(queue).observe(html, { attributes: true, attributeFilter: ["class"] });
place();
