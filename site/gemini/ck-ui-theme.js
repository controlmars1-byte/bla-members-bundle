/* Member chrome theme only. Deliberately separate from TV / dashboard appearance state. */
(function () {
  'use strict';
  if (/[?&]tv=1(&|$)/.test(location.search + '&' + location.hash.replace(/^[^?]*\?/, '&'))) return;
  const key = 'ck_ui_theme';
  function settingsRoute() {
    const path = location.pathname.replace(/\/+$/, '');
    const dashboard = path === '/dashboard' || path === '/app' || path === '/index.html';
    const activeNav = document.querySelector?.('[data-main-nav][aria-current="true"]');
    const mountedSettings = document.querySelector?.('section.bla-set[data-testid^="settings-"]');
    // Settings is a legacy nested SPA tab: the real UI may remove member=settings from the hash.
    // Prefer mounted route/active nav once available; use direct hash only before the app mounts.
    const isSettings = path === '/settings' || path === '/info' ||
      (dashboard && (mountedSettings || (activeNav ? activeNav.getAttribute('data-main-nav') === 'settings' : new URLSearchParams(location.hash.split('?')[1] || '').get('member') === 'settings')));
    document.documentElement.toggleAttribute('data-ck-settings-route', Boolean(isSettings));
  }
  settingsRoute();
  window.addEventListener('hashchange', settingsRoute);
  // Dashboard uses replaceState for its real tab controls, which does not dispatch hashchange.
  // Observe child mounts only; attribute updates cannot re-trigger this observer.
  let routeQueued = false;
  if (typeof MutationObserver !== 'undefined') {
    new MutationObserver(() => {
      if (!routeQueued) {
        routeQueued = true;
        requestAnimationFrame(() => {
          routeQueued = false;
          settingsRoute();
          const current = document.documentElement.getAttribute('data-ck-ui-theme');
          if (location.pathname.replace(/\/+$/, '') === '/challenge-center' && document.documentElement.classList?.contains('ck-guest') && current !== 'green-black') {
            document.documentElement.setAttribute('data-ck-ui-theme', 'green-black');
          }
          syncLogos(document.documentElement.getAttribute('data-ck-ui-theme'));
        });
      }
    }).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-current','src','class']});
  }
  const allowed = new Set(['green-black','red-black','black-white']);
  const normalize = value => allowed.has(value) ? value : 'green-black';
  // Owner-selected final artwork: Full Black intentionally shares the red logo, never a white substitute.
  const logoFor = theme => '/gemini/design-art/ck-logo-' + (theme === 'green-black' ? 'green' : 'red') + '-2k.webp';
  // The logo always matches the page it is on (owner, 27 Dec 2026). The Challenge Center is red for members and green for guests,
  // Settings follows the member's chosen theme, and every other page is green whatever theme is chosen.
  const pageTheme = theme => location.pathname.replace(/\/+$/, '') === '/challenge-center' ? (document.documentElement.classList && document.documentElement.classList.contains('ck-guest') ? 'green-black' : 'red-black')
    : document.documentElement.getAttribute('data-ck-settings-route') != null ? normalize(theme) : 'green-black';
  function syncLogos(theme) {
    const look=pageTheme(theme), src=logoFor(look);
    document.documentElement.setAttribute('data-ck-page-look', look);
    const selector = 'header :is(.ck-page-brand,.ck-public-brand,.ck-site-brand,.ck-brand-word) img[src="/brand/ck-logo.png"], header :is(.ck-page-brand,.ck-public-brand,.ck-site-brand,.ck-brand-word) img[data-ck-ui-logo], .mb-top img.ck-logo[src="/brand/ck-logo.png"], .mb-top img.ck-logo[data-ck-ui-logo], .ck-nav-rail-brand img[data-ck-ui-logo]';
    document.querySelectorAll(selector).forEach(img => {
      if(img.tagName!=='IMG')return;
      if(!img.hasAttribute('data-ck-ui-logo'))img.setAttribute('data-ck-ui-logo','');
      if(img.getAttribute('src')!==src)img.setAttribute('src',src);
    });
  }
  function applyTheme(value, persist = true) {
    const theme = normalize(value);
    document.documentElement.setAttribute('data-ck-ui-theme', theme);
    syncLogos(theme);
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
