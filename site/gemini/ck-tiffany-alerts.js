/* Tiffany AI bet alerts: poll /api/tiffany-ai/alerts and surface unread Ladder + Unit Value bets. */
(function () {
  const STORAGE_KEY = "ck.tiffany.alert.lastSeenId";
  const BANNER_KEY = "ck.tiffany.alert.bannerDismissedId";
  const ENDPOINT = "/api/tiffany-ai/alerts";
  const GROK_PROMPT = [
    "Check https://court-kingz.com/api/tiffany-ai/alerts every 4 hours only through your existing authorized signed-in session. If authentication is unavailable, report that blocker; do not request or bypass access.",
    "Read the JSON and compare alertId with the last alertId you saved.",
    "If alertId is new and activeCount is greater than 0, alert me that Tiffany AI has new bets waiting to be accepted.",
    "Include the Ladder Challenge bet and the Unit Value Professional bet from the JSON: pick, player, market, line, units, odds, bookmaker, status, and postedAt.",
    "If alertId is unchanged or activeCount is 0, stay quiet.",
    "Never place bets. Court Kingz never places bets automatically.",
  ].join(" ");

  const state = { payload: null, open: false, aiMode: false };

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function lastSeen() {
    try { return localStorage.getItem(STORAGE_KEY) || ""; } catch (e) { return ""; }
  }

  function setLastSeen(id) {
    try { if (id) localStorage.setItem(STORAGE_KEY, id); } catch (e) {}
  }

  function bannerDismissed() {
    try { return localStorage.getItem(BANNER_KEY) || ""; } catch (e) { return ""; }
  }

  function setBannerDismissed(id) {
    try { if (id) localStorage.setItem(BANNER_KEY, id); } catch (e) {}
  }

  function unread() {
    const payload = state.payload;
    if (!state.aiMode) return false;
    if (!payload || !payload.alertId || !payload.activeCount) return false;
    return payload.alertId !== lastSeen();
  }

  function headers() {
    return [...document.querySelectorAll("header.ck-page-nav, header.ck-main-nav, #ck-public-nav")];
  }

  function actionsOf(header) {
    const bar = header.querySelector(":scope > .ck-nav-bar") || header;
    return bar.querySelector("[data-nav-actions], .ck-public-actions, .ck-site-actions, .ck-nav-actions")
      || header.querySelector("[data-nav-actions], .ck-public-actions, .ck-site-actions, .ck-nav-actions");
  }

  function ensureCss() {
    if (document.querySelector('link[href="/gemini/ck-tiffany-alerts.css"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/gemini/ck-tiffany-alerts.css";
    document.head.appendChild(link);
  }

  function bellHtml() {
    return `<button type="button" class="ck-tiffany-alert-bell" data-ck-tiffany-alert-bell aria-label="Tiffany AI bet alerts" aria-expanded="false">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M15 17h5l-1.4-1.4A2 2 0 0 1 18 14.2V11a6 6 0 1 0-12 0v3.2c0 .5-.2 1-.6 1.4L4 17h5"/>
        <path d="M9 17a3 3 0 0 0 6 0"/>
      </svg>
      <span class="ck-tiffany-alert-badge" data-ck-tiffany-alert-badge hidden>1</span>
    </button>`;
  }

  function ensureBell(header) {
    if (state.signedOut || document.documentElement.classList.contains("ck-guest")) return;
    if (!header || header.querySelector("[data-ck-tiffany-alert-bell]")) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = bellHtml();
    const bell = wrap.firstElementChild;
    const actions = actionsOf(header);
    const toggle = header.querySelector("[data-ck-nav-toggle]");
    if (actions) {
      if (toggle && toggle.parentElement === actions) actions.insertBefore(bell, toggle);
      else actions.appendChild(bell);
    } else {
      header.appendChild(bell);
    }
    bell.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      togglePanel();
    });
  }

  function betCard(title, rows) {
    const body = rows.filter((row) => row[1] != null && row[1] !== "").map(([label, value]) => `${esc(label)}: ${esc(value)}`).join(" · ");
    return `<div class="ck-tiffany-alert-card"><strong>${esc(title)}</strong><p class="ck-tiffany-alert-meta">${body || "Waiting for the next published pick."}</p></div>`;
  }

  function panelHtml() {
    const payload = state.payload || {};
    const ladder = payload.ladderChallenge;
    const unit = payload.unitValuePro;
    const ladderCard = ladder
      ? betCard("Ladder Challenge", [
          ["Leg", ladder.leg || ladder.level],
          ["Pick", ladder.pick || ladder.player],
          ["Market", ladder.market],
          ["Line", ladder.line],
          ["Odds", ladder.odds],
          ["Book", ladder.bookmaker],
          ["Status", ladder.status],
        ])
      : betCard("Ladder Challenge", []);
    const unitCard = unit
      ? betCard("Unit Value Professional", [
          ["Pick", unit.pick],
          ["Market", unit.market],
          ["Units", unit.units],
          ["Odds", unit.odds],
          ["Book", unit.bookmaker],
          ["Status", unit.status],
        ])
      : "";
    return `<p class="ck-tiffany-alert-kicker">Tiffany AI alerts</p>
      <h2>Next bets waiting</h2>
      <p class="ck-tiffany-alert-copy">${esc(payload.message || "Checking Tiffany AI bets…")}</p>
      ${ladderCard}
      ${unitCard}
      <div class="ck-tiffany-alert-actions">
        <button type="button" class="is-primary" data-ck-tiffany-alert-read>Mark as read</button>
        <button type="button" data-ck-tiffany-alert-close>Dismiss</button>
        <a href="/bot" class="ck-tiffany-alert-copy-btn" style="display:inline-flex;align-items:center;text-decoration:none;">Open Bot</a>
      </div>
      <details class="ck-tiffany-alert-grok">
        <summary>Auto-Check with Grok Bot (Every 4 Hours)</summary>
        <pre data-ck-tiffany-alert-prompt>${esc(GROK_PROMPT)}</pre>
        <button type="button" class="ck-tiffany-alert-copy-btn" data-ck-tiffany-alert-copy>Copy prompt</button>
      </details>`;
  }

  function ensurePanel() {
    let panel = document.getElementById("ck-tiffany-alert-panel");
    if (panel) return panel;
    panel = document.createElement("aside");
    panel.id = "ck-tiffany-alert-panel";
    panel.className = "ck-tiffany-alert-panel";
    panel.hidden = true;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Tiffany AI bet alerts");
    document.body.appendChild(panel);
    panel.addEventListener("click", async (event) => {
      const read = event.target.closest("[data-ck-tiffany-alert-read], [data-ck-tiffany-alert-close]");
      if (read) {
        markRead();
        closePanel();
        return;
      }
      const copy = event.target.closest("[data-ck-tiffany-alert-copy]");
      if (!copy) return;
      try {
        await navigator.clipboard.writeText(GROK_PROMPT);
        copy.textContent = "Copied";
        setTimeout(() => { copy.textContent = "Copy prompt"; }, 1600);
      } catch (e) {
        copy.textContent = "Copy failed";
      }
    });
    return panel;
  }

  function paint() {
    const payload = state.payload;
    const isUnread = unread();
    document.querySelectorAll("[data-ck-tiffany-alert-bell]").forEach((bell) => {
      bell.classList.toggle("is-unread", isUnread);
      bell.setAttribute("aria-expanded", state.open ? "true" : "false");
      const badge = bell.querySelector("[data-ck-tiffany-alert-badge]");
      if (!badge) return;
      badge.hidden = !isUnread;
      badge.textContent = payload && payload.activeCount ? String(payload.activeCount) : "1";
    });
    const panel = ensurePanel();
    const stamp = [
      state.open ? "1" : "0",
      payload && payload.alertId || "",
      payload && payload.message || "",
      payload && payload.activeCount || 0,
    ].join("|");
    if (panel.dataset.ckAlertStamp !== stamp) {
      panel.dataset.ckAlertStamp = stamp;
      panel.innerHTML = panelHtml();
    }
    panel.hidden = !state.open;
    paintBanner();
  }

  function paintBanner() {
    const path = (location.pathname.replace(/\/+$/, "") || "/");
    if (path !== "/bot") return;
    const main = document.querySelector("main");
    if (!main) return;
    let banner = document.getElementById("ck-tiffany-alert-banner");
    if (!banner) {
      banner = document.createElement("section");
      banner.id = "ck-tiffany-alert-banner";
      banner.className = "ck-tiffany-alert-banner";
      banner.hidden = true;
      main.insertBefore(banner, main.firstChild);
      banner.addEventListener("click", (event) => {
        if (event.target.closest("[data-ck-tiffany-alert-banner-open]")) {
          openPanel();
          return;
        }
        if (event.target.closest("[data-ck-tiffany-alert-banner-dismiss]")) {
          if (state.payload && state.payload.alertId) setBannerDismissed(state.payload.alertId);
          banner.hidden = true;
        }
      });
    }
    const payload = state.payload;
    const show = Boolean(payload && payload.activeCount && payload.alertId && payload.alertId !== bannerDismissed() && payload.alertId !== lastSeen());
    banner.hidden = !show;
    if (!show) return;
    const stamp = String(payload.alertId) + "|" + String(payload.message || "");
    if (banner.dataset.ckAlertStamp === stamp) return;
    banner.dataset.ckAlertStamp = stamp;
    banner.innerHTML = `<p>${esc(payload.message)}</p>
      <div class="ck-tiffany-alert-banner-actions">
        <button type="button" class="ck-tiffany-alert-copy-btn" data-ck-tiffany-alert-banner-open>View bets</button>
        <button type="button" data-ck-tiffany-alert-banner-dismiss>Dismiss</button>
      </div>`;
  }

  function openPanel() {
    state.open = true;
    paint();
  }

  function closePanel() {
    state.open = false;
    paint();
  }

  function togglePanel() {
    state.open = !state.open;
    paint();
  }

  function markRead() {
    if (state.payload && state.payload.alertId) {
      setLastSeen(state.payload.alertId);
      setBannerDismissed(state.payload.alertId);
    }
    paint();
  }

  async function load() {
    if (document.documentElement.classList.contains("ck-guest")) { state.payload=null; return; }
    try {
      const prefs = await fetch("/api/notifications", { cache: "no-store", credentials: "same-origin" });
      if (prefs.status === 401) {
        // Signed out: pages without the ck-guest class (Leaderboard, Ladder, landing) drop the bell too.
        Object.assign(state, { signedOut: true, payload: null, open: false });
        document.querySelectorAll("[data-ck-tiffany-alert-bell], #ck-tiffany-alert-panel").forEach((el) => el.remove());
        return;
      }
      const view = prefs.ok ? await prefs.json() : null;
      state.aiMode = !!(view && view.topicPrefs && view.topicPrefs["tiffany-picks"]);
      const res = await fetch(ENDPOINT + "?t=" + Date.now(), { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) { if (res.status===401) state.payload=null; return; }
      state.payload = await res.json();
      paint();
    } catch (e) {}
  }

  function boot() {
    ensureCss();
    headers().forEach(ensureBell);
    ensurePanel();
    paint();
    load();
  }

  document.addEventListener("click", (event) => {
    if (!state.open) return;
    if (event.target.closest("#ck-tiffany-alert-panel, [data-ck-tiffany-alert-bell]")) return;
    closePanel();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && state.open) closePanel();
  });

  let paintTimer = 0;
  const obs = new MutationObserver(() => {
    if (paintTimer) return;
    paintTimer = setTimeout(() => {
      paintTimer = 0;
      headers().forEach(ensureBell);
      paintBanner();
    }, 80);
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      boot();
      if (document.body) obs.observe(document.body, { childList: true, subtree: true });
    });
  } else {
    boot();
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  }

  window.CKTiffanyAlerts = { reload: load, prompt: GROK_PROMPT };
})();
