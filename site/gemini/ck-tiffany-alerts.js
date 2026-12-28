/* COURT KINGZ 3D Bet Alert Bell: polls Tiffany AI + followed/copied member bets,
   renders a 3D metallic gold bell, and plays a short bright coin-collect chime on new bets. */
(function () {
  const STORAGE_KEY = "ck.tiffany.alert.lastSeenId";
  const BANNER_KEY = "ck.tiffany.alert.bannerDismissedId";
  const FOLLOW_SEEN_KEY = "ck.follow.alert.seenIds";
  const CHIME_SEEN_KEY = "ck.alert.chime.seenIds";
  const CHIME_MUTE_KEY = "ck.alert.chime.muted";
  const ENDPOINT = "/api/tiffany-ai/alerts";
  const GROK_PROMPT = [
    "Check https://court-kingz.com/api/tiffany-ai/alerts and https://court-kingz.com/api/bot/alerts every hour, only through your existing authorized signed-in session. If authentication is unavailable, report that blocker; do not request or bypass access.",
    "Read the JSON and compare alertId with the last alertId you saved.",
    "If alertId is new and activeCount is greater than 0, alert me that Tiffany AI has new bets waiting to be accepted.",
    "Include the Ladder Challenge bet and the Unit Value Professional bet from the JSON: pick, player, market, line, units, odds, bookmaker, status, and postedAt.",
    "If alertId is unchanged or activeCount is 0, stay quiet.",
    "The bot/alerts JSON lists the open bets of the member I copy: who, kind (ladder, single or parlay), player, line, legs, odds and postedAt. Remember each id. For every new id, alert me straight away so I see it before the game starts.",
    "For each new bet, get the same bet ready in the bet slip of the sportsbook I already use and am signed in to, with my own stake. If the line or odds have changed, tell me. Then alert me that the slip is ready to check.",
    "Never press Place Bet, submit or confirm a bet. I do that myself. Never ask for or store a password. Court Kingz never places bets automatically.",
  ].join(" ");

  const state = { payload: null, followItems: [], open: false, aiMode: false, pendingChime: false };
  let audioCtx = null;

  function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      const parsed = raw ? JSON.parse(raw) : fallback;
      return Array.isArray(fallback) && !Array.isArray(parsed) ? fallback : parsed;
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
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

  function isMuted() {
    try { return localStorage.getItem(CHIME_MUTE_KEY) === "1"; } catch (e) { return false; }
  }

  function setMuted(muted) {
    try { localStorage.setItem(CHIME_MUTE_KEY, muted ? "1" : "0"); } catch (e) {}
  }

  // Short bright coin-collect chime via Web Audio API (B5 -> E6 with sparkling harmonic overtone).
  function ensureAudio() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
      try { audioCtx = new Ctx(); } catch (e) { return null; }
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playCoinChime(force) {
    if (!force && isMuted()) return false;
    const ctx = ensureAudio();
    if (!ctx || ctx.state !== "running") {
      state.pendingChime = true;
      return false;
    }
    state.pendingChime = false;
    const now = ctx.currentTime;
    const notes = [
      { freq: 987.77, at: 0, dur: 0.085, gain: 0.16, type: "triangle" },     // B5 crisp coin ping
      { freq: 1318.51, at: 0.072, dur: 0.22, gain: 0.18, type: "sine" },      // E6 bright collect ring
      { freq: 2637.02, at: 0.072, dur: 0.16, gain: 0.075, type: "sine" },     // E7 metallic shimmer
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const amp = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, now + n.at);
      amp.gain.setValueAtTime(0.0001, now + n.at);
      amp.gain.exponentialRampToValueAtTime(n.gain, now + n.at + 0.012);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + n.at + n.dur);
      osc.connect(amp);
      amp.connect(ctx.destination);
      osc.start(now + n.at);
      osc.stop(now + n.at + n.dur + 0.02);
    }
    ringBells();
    return true;
  }

  function ringBells() {
    document.querySelectorAll("[data-ck-tiffany-alert-bell]").forEach((bell) => {
      bell.classList.remove("is-ringing");
      void bell.offsetWidth;
      bell.classList.add("is-ringing");
      clearTimeout(bell._ckRingTimer);
      bell._ckRingTimer = setTimeout(() => bell.classList.remove("is-ringing"), 1950);
    });
  }

  function unlockAudio() {
    if (!state.pendingChime || isMuted()) return;
    const ctx = ensureAudio();
    if (ctx) {
      ctx.resume().then(() => { if (state.pendingChime) playCoinChime(false); }).catch(() => {});
    }
  }
  for (const ev of ["pointerdown", "keydown"]) {
    document.addEventListener(ev, unlockAudio, { passive: true });
  }

  function unseenFollowItems() {
    const seen = new Set(readJson(FOLLOW_SEEN_KEY, []));
    return (state.followItems || []).filter((item) => item && item.id && !seen.has(item.id));
  }

  function unreadAi() {
    const payload = state.payload;
    if (!state.aiMode) return false;
    if (!payload || !payload.alertId || !payload.activeCount) return false;
    return payload.alertId !== lastSeen();
  }

  function unreadCount() {
    const ai = unreadAi() ? (Number(state.payload && state.payload.activeCount) || 1) : 0;
    const follow = unseenFollowItems().length;
    return ai + follow;
  }

  function unread() {
    return unreadCount() > 0;
  }

  function chimeForNewAlerts() {
    const chimed = new Set(readJson(CHIME_SEEN_KEY, []));
    const freshIds = [];
    if (unreadAi() && state.payload && state.payload.alertId && !chimed.has("ai:" + state.payload.alertId)) {
      freshIds.push("ai:" + state.payload.alertId);
    }
    for (const item of unseenFollowItems()) {
      if (/cancelled a bet/i.test(String(item.title || ""))) continue;
      const key = "f:" + item.id;
      if (!chimed.has(key)) freshIds.push(key);
    }
    if (!freshIds.length) return;
    const next = [...chimed, ...freshIds].slice(-80);
    writeJson(CHIME_SEEN_KEY, next);
    playCoinChime(false);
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
    if (document.querySelector('link[href^="/gemini/ck-tiffany-alerts.css"]')) return;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "/gemini/ck-tiffany-alerts.css?v=3d-bell-1";
    document.head.appendChild(link);
  }

  // Sculpted 3D metallic gold bell icon with dome highlights, dark interior rim & gleaming clapper.
  function bellHtml() {
    const uid = "ckb" + Math.random().toString(36).slice(2, 7);
    return `<button type="button" class="ck-tiffany-alert-bell" data-ck-tiffany-alert-bell aria-label="Bet alerts" aria-expanded="false">
      <svg class="ck-bell3d-svg" viewBox="0 0 32 32" aria-hidden="true">
        <defs>
          <radialGradient id="${uid}Dome" cx="35%" cy="24%" r="72%">
            <stop offset="0%" stop-color="#fff9db"/>
            <stop offset="32%" stop-color="#ffd54f"/>
            <stop offset="68%" stop-color="#e08a0b"/>
            <stop offset="100%" stop-color="#7c3605"/>
          </radialGradient>
          <linearGradient id="${uid}Rim" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stop-color="#7c3605"/>
            <stop offset="35%" stop-color="#ffe484"/>
            <stop offset="65%" stop-color="#f59e0b"/>
            <stop offset="100%" stop-color="#5c2402"/>
          </linearGradient>
          <radialGradient id="${uid}Clap" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stop-color="#fff7cc"/>
            <stop offset="55%" stop-color="#f5b932"/>
            <stop offset="100%" stop-color="#78350f"/>
          </radialGradient>
        </defs>
        <circle cx="16" cy="5.4" r="2.2" fill="url(#${uid}Clap)" stroke="#5c2402" stroke-width="0.9"/>
        <path d="M16 7.2c-4.7 0-7.8 3.2-8.2 8.2l-.4 4.2-2.2 2.4c-.5.5-.1 1.4.6 1.4h20.4c.7 0 1.1-.9.6-1.4l-2.2-2.4-.4-4.2c-.4-5-3.5-8.2-8.2-8.2z" fill="url(#${uid}Dome)" stroke="#5c2402" stroke-width="0.9"/>
        <path d="M12.2 10.6c-1.4 1.3-2.1 3.3-2.3 5.9" fill="none" stroke="rgba(255,255,255,0.62)" stroke-width="1.4" stroke-linecap="round"/>
        <ellipse cx="16" cy="23.4" rx="9.5" ry="2.1" fill="#3a1602" stroke="url(#${uid}Rim)" stroke-width="1.1"/>
        <circle cx="16" cy="25.6" r="2.7" fill="url(#${uid}Clap)" stroke="#4a1d02" stroke-width="0.8"/>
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
      if (!state.open && unread()) playCoinChime(false);
      togglePanel();
    });
  }

  function betCard(title, rows) {
    const body = rows.filter((row) => row[1] != null && row[1] !== "").map(([label, value]) => `${esc(label)}: ${esc(value)}`).join(" · ");
    return `<div class="ck-tiffany-alert-card"><strong>${esc(title)}</strong><p class="ck-tiffany-alert-meta">${body || "Waiting for the next published pick."}</p></div>`;
  }

  function followCardHtml() {
    const items = (state.followItems || []).slice(0, 6);
    if (!items.length) return "";
    const rows = items.map((item) => `<li>${esc(item.title || "New bet posted")}</li>`).join("");
    return `<div class="ck-tiffany-alert-card"><strong>Following &amp; Copy Bets</strong><ul class="ck-tiffany-alert-list">${rows}</ul></div>`;
  }

  function panelHtml() {
    const payload = state.payload || {};
    const ladder = payload.ladderChallenge;
    const unit = payload.unitValuePro;
    const muted = isMuted();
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
    return `<div class="ck-tiffany-alert-head-row">
        <div>
          <p class="ck-tiffany-alert-kicker">AI &amp; Copy Bet Alerts</p>
          <h2>Next bets waiting</h2>
        </div>
        <button type="button" class="ck-tiffany-alert-chime-btn" data-ck-tiffany-alert-chime aria-pressed="${muted ? "false" : "true"}">${muted ? "Chime off" : "Chime on"}</button>
      </div>
      <p class="ck-tiffany-alert-copy">${esc(payload.message || "Checking Tiffany AI bets…")}</p>
      ${followCardHtml()}
      ${ladderCard}
      ${unitCard}
      <div class="ck-tiffany-alert-actions">
        <button type="button" class="is-primary" data-ck-tiffany-alert-read>Mark as read</button>
        <button type="button" data-ck-tiffany-alert-close>Dismiss</button>
        <a href="/bot" class="ck-tiffany-alert-copy-btn" style="display:inline-flex;align-items:center;text-decoration:none;">Open Bot</a>
      </div>
      <details class="ck-tiffany-alert-grok">
        <summary>Auto-Check with Grok Bot (Every Hour)</summary>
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
      const chimeBtn = event.target.closest("[data-ck-tiffany-alert-chime]");
      if (chimeBtn) {
        const nextMuted = !isMuted();
        setMuted(nextMuted);
        if (!nextMuted) playCoinChime(true);
        paint();
        return;
      }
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
    const count = unreadCount();
    const isUnread = count > 0;
    document.querySelectorAll("[data-ck-tiffany-alert-bell]").forEach((bell) => {
      bell.classList.toggle("is-unread", isUnread);
      bell.setAttribute("aria-expanded", state.open ? "true" : "false");
      const badge = bell.querySelector("[data-ck-tiffany-alert-badge]");
      if (!badge) return;
      badge.hidden = !isUnread;
      badge.textContent = String(count || 1);
    });
    const panel = ensurePanel();
    const stamp = [
      state.open ? "1" : "0",
      isMuted() ? "m" : "s",
      payload && payload.alertId || "",
      payload && payload.message || "",
      payload && payload.activeCount || 0,
      (state.followItems || []).map((i) => i.id).join(","),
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
    const seen = new Set(readJson(FOLLOW_SEEN_KEY, []));
    for (const item of state.followItems || []) {
      if (item && item.id) seen.add(item.id);
    }
    writeJson(FOLLOW_SEEN_KEY, [...seen].slice(-100));
    paint();
  }

  function isFollowBetItem(item) {
    if (!item || !item.id || item.unread === false) return false;
    return Boolean(item.copied || /^w[a-z0-9]/i.test(String(item.id)));
  }

  async function load() {
    if (document.documentElement.classList.contains("ck-guest")) { state.payload = null; state.followItems = []; return; }
    try {
      const prefs = await fetch("/api/notifications", { cache: "no-store", credentials: "same-origin" });
      if (prefs.status === 401) {
        // Signed out: pages without the ck-guest class (Leaderboard, Ladder, landing) drop the bell too.
        Object.assign(state, { signedOut: true, payload: null, followItems: [], open: false });
        document.querySelectorAll("[data-ck-tiffany-alert-bell], #ck-tiffany-alert-panel").forEach((el) => el.remove());
        return;
      }
      const view = prefs.ok ? await prefs.json() : null;
      state.aiMode = !!(view && view.topicPrefs && view.topicPrefs["tiffany-picks"]);
      state.followItems = Array.isArray(view && view.items) ? view.items.filter(isFollowBetItem) : [];
      const res = await fetch(ENDPOINT + "?t=" + Date.now(), { cache: "no-store", credentials: "same-origin" });
      if (!res.ok) { if (res.status === 401) state.payload = null; paint(); chimeForNewAlerts(); return; }
      state.payload = await res.json();
      paint();
      chimeForNewAlerts();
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
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) load();
  });
  for (const ev of ["ck:bets-change", "ck:coins-change"]) {
    window.addEventListener(ev, load);
  }
  setInterval(() => { if (!document.hidden) load(); }, 30000);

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

  window.CKTiffanyAlerts = { reload: load, prompt: GROK_PROMPT, playCoinChime };
})();
