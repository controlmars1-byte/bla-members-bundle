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
  function bind() {
    document.querySelectorAll('[data-ck-ui-choice]').forEach(button => {
      button.addEventListener('click', () => applyTheme(button.dataset.ckUiChoice));
    });
    applyTheme(document.documentElement.getAttribute('data-ck-ui-theme'), false);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, {once:true});
  else bind();
  window.addEventListener('storage', event => { if(event.key===key)applyTheme(event.newValue, false); });
})();
