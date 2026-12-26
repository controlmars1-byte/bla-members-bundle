/* Member chrome theme only. Deliberately separate from TV / dashboard appearance state. */
(function () {
  'use strict';
  const key = 'ck_ui_theme';
  const allowed = new Set(['green-black','red-black','black-white']);
  const normalize = value => allowed.has(value) ? value : 'green-black';
  function applyTheme(value, persist = true) {
    const theme = normalize(value);
    document.documentElement.setAttribute('data-ck-ui-theme', theme);
    if (persist) { try { localStorage.setItem(key, theme); } catch (_) {} }
    document.querySelectorAll('[data-ck-ui-choice]').forEach(button => {
      const selected = button.dataset.ckUiChoice === theme;
      button.setAttribute('aria-pressed', String(selected));
    });
    return theme;
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch (_) {}
  applyTheme(saved, false);
  // Actual dashboard settings cards mount asynchronously; delegated clicks preserve their wiring.
  document.addEventListener('click', event => {
    const button = event.target.closest?.('[data-ck-ui-choice]');
    if (button) applyTheme(button.dataset.ckUiChoice);
  });
  function refreshChoices() {
    applyTheme(document.documentElement.getAttribute('data-ck-ui-theme'), false);
  }
  document.addEventListener('DOMContentLoaded', refreshChoices, {once:true});
  document.addEventListener('ck:settings-mounted', refreshChoices);
  window.addEventListener('storage', event => { if(event.key===key)applyTheme(event.newValue, false); });
})();
