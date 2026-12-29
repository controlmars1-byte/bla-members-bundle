/* Court Kingz Props style switcher: Emerald & Gold Glass is the default, and every existing style stays selectable. */
(function () {
  const KEY = "npb.ck.propsTheme";
  const LABEL = "Emerald & Gold Glass";

  function readTheme() {
    try {
      return localStorage.getItem(KEY) || "emerald";
    } catch (e) {
      return "emerald";
    }
  }

  function applyTheme(theme) {
    const next = theme === "emerald" ? "emerald" : "classic";
    if (next === "emerald") document.documentElement.setAttribute("data-ck-props-theme", "emerald");
    else document.documentElement.removeAttribute("data-ck-props-theme");
    try { localStorage.setItem(KEY, next); } catch (e) {}
    syncButtons();
  }

  function syncButtons() {
    const on = document.documentElement.getAttribute("data-ck-props-theme") === "emerald";
    document.querySelectorAll("[data-ck-props-theme-opt]").forEach((btn) => {
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-checked", on ? "true" : "false");
    });
  }

  function injectSwitcher() {
    const host = document.querySelector('[data-testid="settings-theme-engine"]')
      || document.querySelector('[data-testid="settings-styles"]')
      || document.querySelector('[data-testid="settings-color-style-card"]');
    if (!host || host.querySelector("[data-ck-props-theme-opt]")) {
      syncButtons();
      return;
    }
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "mb-style-btn";
    btn.setAttribute("role", "radio");
    btn.setAttribute("data-ck-props-theme-opt", "emerald");
    btn.setAttribute("data-testid", "settings-style-emerald-gold");
    btn.textContent = LABEL;
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      applyTheme("emerald");
    });
    host.appendChild(btn);
    syncButtons();
  }

  applyTheme(readTheme());

  document.addEventListener("click", (event) => {
    const styleBtn = event.target.closest('[data-testid="settings-theme-engine"] button, [data-testid="settings-styles"] button, [data-palette-opt], .mb-style-btn');
    if (!styleBtn || styleBtn.hasAttribute("data-ck-props-theme-opt")) return;
    applyTheme("classic");
  }, true);

  let injecting = false;
  const obs = new MutationObserver(() => {
    if (injecting) return;
    injecting = true;
    obs.disconnect();
    try { injectSwitcher(); } finally {
      injecting = false;
      obs.observe(document.documentElement, { childList: true, subtree: true });
    }
  });
  obs.observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", injectSwitcher);
  else injectSwitcher();
})();
