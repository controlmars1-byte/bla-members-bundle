/* Dashboard > Settings is the one settings page (owner, 26 Dec 2026). It brings in the account cards from settings.html and
   the guides from info.html, so /settings and /info both open here. Those files stay the single place their words are kept. */
(function () {
  const GO = "ck.settings.go"; // left by /info and /settings before they open this page
  let parts = null, loading = false, go = null;
  try { go = JSON.parse(sessionStorage.getItem(GO) || "null"); sessionStorage.removeItem(GO); } catch (_) { /* opens on the first tab */ }
  const page = async (path) => new DOMParser().parseFromString(await (await fetch(path, { credentials: "same-origin" })).text(), "text/html");
  function script(src, module) {
    return new Promise((done) => {
      const s = document.createElement("script");
      s.src = src; if (module) s.type = "module"; else s.async = false;
      s.onload = s.onerror = () => done(); document.body.append(s);
    });
  }
  async function build() {
    if (loading) return;
    loading = true;
    try {
      const [set, info] = await Promise.all([page("/settings.html?v=no-recent-1"), page("/info.html")]);
      const account = document.createElement("div"), guides = document.createElement("div");
      account.className = guides.className = "ck-set-embed";
      account.dataset.testid = "settings-account-cards"; guides.dataset.testid = "settings-guides";
      // The admin link only pointed back to this dashboard.
      account.append(...[...set.querySelectorAll("main > section:not([data-admin-tools])")].map((n) => document.importNode(n, true)));
      guides.append(...[...info.querySelectorAll("main > section")].map((n) => document.importNode(n, true)));
      if (!account.children.length || !guides.children.length) throw new Error("not loaded");
      window.CK_INFO_GO = go;
      parts = { account, guides };
      mount();
      if (!window.CKAiMode) await script("/gemini/ck-ai-mode.js");
      if (window.CKAiMode) account.querySelectorAll("[data-ck-ai-mode]").forEach((el) => window.CKAiMode.render(el, localStorage));
      // These scripts look their cards up on the page, so keep the cards there even if the member has moved to another tab.
      for (const el of [account, guides]) if (!el.isConnected) { el.hidden = true; document.body.append(el); }
      await Promise.all([script("/gemini/settings.js?v=one-1"), script("/gemini/my-coins.js?v=no-recent-1"), script("/gemini/info.js?v=one-1"), script("/court-kings/results-settings-info.js?v=shared-results-1", true)]);
    } catch (_) { loading = false; setTimeout(mount, 10000); }
  }
  function mount() {
    const tabs = document.querySelector('[data-testid="settings-combined-tabs"]');
    if (!tabs) return;
    if (!tabs.querySelector('[data-testid="settings-tab-profile"]')) {
      const link = Object.assign(document.createElement("a"), { href: "/profile", className: "ckx-settings-tab", textContent: "Profile" });
      link.dataset.testid = "settings-tab-profile"; link.setAttribute("role", "tab"); link.setAttribute("aria-selected", "false");
      tabs.append(link);
    }
    if (!parts) { build(); return; }
    const box = tabs.parentElement, info = tabs.querySelector('[data-testid="settings-tab-info"]');
    box.classList.add("ck-theme-settings-container");
    let mounted = false;
    for (const el of [parts.account, parts.guides]) if (el.parentElement !== box) { box.append(el); mounted = true; }
    if (mounted) document.dispatchEvent(new Event("ck:settings-mounted"));
    if (go && info) { const to = go; go = null; if (to.tab === "info") { info.click(); setTimeout(() => (document.getElementById(to.at) || parts.guides).scrollIntoView({ block: "start" }), 600); } }
    const onInfo = !!info && info.getAttribute("aria-selected") === "true";
    if (parts.account.hidden !== onInfo) parts.account.hidden = onInfo;
    if (parts.guides.hidden === onInfo) parts.guides.hidden = !onInfo;
  }
  let queued = false;
  new MutationObserver(() => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; mount(); }); } }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-selected"] });
  mount();
})();
