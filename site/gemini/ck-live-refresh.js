/* Shared Court Kingz live refresh: SSE with visibility-aware version polling. */
(function (global) {
  const POLL_MS = 15000;
  const listeners = [];
  let version = null;
  let etag = "";
  let source = null;
  let pollTimer = 0;
  let reconnectTimer = 0;
  let reconnectWait = 1000;
  let started = false;
  let refreshing = false;
  let queued = false;
  let lastReason = "";
  let seenVisible = false;
  // The last time the person moved the page themselves (wheel, touch, keys, scrollbar). Loading data takes a moment,
  // and the page must never be pulled back to where it was before they moved.
  let movedAt = -Infinity;
  const now = () => (global.performance && global.performance.now ? global.performance.now() : Date.now());
  const moved = () => { movedAt = now(); };
  for (const type of ["wheel", "touchstart", "touchmove", "keydown", "pointerdown"]) global.addEventListener(type, moved, { passive: true, capture: true });

  function visible() {
    return document.visibilityState === "visible";
  }

  function textLike(el) {
    if (!el || el === document.body || el === document.documentElement) return false;
    const tag = String(el.tagName || "").toUpperCase();
    if (tag === "TEXTAREA" || tag === "SELECT") return true;
    if (tag !== "INPUT") return Boolean(el.isContentEditable);
    const type = String(el.type || "text").toLowerCase();
    return !["button", "submit", "reset", "checkbox", "radio", "file", "hidden", "range", "color"].includes(type);
  }

  function openModal() {
    if (typeof global.CKCourtKingsBusy === "function" && global.CKCourtKingsBusy()) return true;
    const nodes = document.querySelectorAll(
      '[role="dialog"]:not([hidden]), [aria-modal="true"]:not([hidden]), #ck-stake-modal, #member-drawer:not([hidden]), #follow-bet-panel:not([hidden]), #follow-pot-panel:not([hidden]), .cks-drawer.is-mobile-open, .cks-modal, .cks-filters-modal, [data-open-modal="1"]'
    );
    for (const node of nodes) {
      if (node.hidden) continue;
      const style = global.getComputedStyle ? global.getComputedStyle(node) : null;
      if (style && (style.display === "none" || style.visibility === "hidden")) continue;
      return true;
    }
    return false;
  }

  function busy() {
    return textLike(document.activeElement) || openModal();
  }

  function snapshotUi() {
    const active = document.activeElement;
    return {
      at: now(),
      scrollX: global.scrollX || 0,
      scrollY: global.scrollY || 0,
      hash: location.hash,
      activeId: active && active.id ? active.id : "",
      activeName: active && active.name ? active.name : "",
    };
  }

  function isScorecardRoute(hash) {
    if (typeof hash !== "string" || !hash.startsWith("#/?")) return false;
    const params = new URLSearchParams(hash.slice(3));
    const member = params.get("member");
    return member === "prop-scorecard" ||
      (member === "court-kings" && params.get("view") === "scorecard");
  }

  function restoreUi(snap) {
    // The Scorecard keeps its content in place during background refresh.
    // A pre-fetch snapshot must not undo a scroll or navigation made meanwhile.
    if (!snap || isScorecardRoute(snap.hash) || isScorecardRoute(location.hash)) return;
    // Skip if they moved during the refresh, or just before it (a flick keeps gliding after the finger lifts).
    if (!(movedAt > snap.at - 1500)) global.scrollTo(snap.scrollX, snap.scrollY);
    if (snap.hash && location.hash !== snap.hash && history.replaceState) {
      history.replaceState(null, "", location.pathname + location.search + snap.hash);
    }
  }

  async function runRefresh(reason) {
    if (!listeners.length) return;
    if (!visible() && reason !== "force") {
      queued = true;
      return;
    }
    if (busy()) {
      queued = true;
      lastReason = reason || lastReason;
      return;
    }
    if (refreshing) {
      queued = true;
      return;
    }
    refreshing = true;
    queued = false;
    const snap = snapshotUi();
    try {
      for (const fn of listeners) {
        await fn({ reason: reason || "live", version, etag });
      }
    } catch (e) {
    } finally {
      restoreUi(snap);
      refreshing = false;
      if (queued && visible() && !busy()) {
        queued = false;
        runRefresh(lastReason || "queued");
      }
    }
  }

  // News often comes in twos (a ladder and its leaderboard). One look a moment later covers both.
  let soon = 0;
  function refreshSoon(reason) {
    if (!soon) soon = setTimeout(() => { soon = 0; runRefresh(reason); }, 300);
  }

  async function checkVersion(forceRefresh) {
    try {
      const headers = {};
      if (etag) headers["if-none-match"] = etag;
      const res = await fetch("/api/live-version", { credentials: "same-origin", headers, cache: "no-store" });
      if (res.status === 304) return false;
      if (!res.ok) return false;
      const data = await res.json().catch(() => ({}));
      const next = data && data.version != null ? Number(data.version) : null;
      const nextEtag = res.headers.get("etag") || data.etag || "";
      const first = version == null;
      const changed = first || (next != null && next !== version) || (nextEtag && nextEtag !== etag);
      if (next != null) version = next;
      if (nextEtag) etag = nextEtag;
      if (!first && changed) await runRefresh("version");
      else if (forceRefresh && !first) await runRefresh("version");
      return changed && !first;
    } catch (e) {
      return false;
    }
  }

  function stopPoll() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = 0;
    }
  }

  function startPoll() {
    stopPoll();
    if (!visible()) return;
    pollTimer = setInterval(() => {
      if (!visible()) return;
      checkVersion(false);
    }, POLL_MS);
  }

  function closeSource() {
    if (!source) return;
    try { source.close(); } catch (e) {}
    source = null;
  }

  function scheduleReconnect() {
    if (reconnectTimer || !visible()) return;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = 0;
      connectSse();
    }, reconnectWait);
    reconnectWait = Math.min(15000, reconnectWait * 2);
  }

  function connectSse() {
    if (!visible() || typeof EventSource === "undefined") {
      startPoll();
      return;
    }
    closeSource();
    try {
      source = new EventSource("/api/live-events");
    } catch (e) {
      startPoll();
      scheduleReconnect();
      return;
    }
    source.addEventListener("hello", (event) => {
      reconnectWait = 1000;
      try {
        const data = JSON.parse(event.data || "{}");
        if (data.version != null) version = Number(data.version);
        if (data.etag) etag = data.etag;
      } catch (e) {}
    });
    source.addEventListener("change", (event) => {
      try {
        const data = JSON.parse(event.data || "{}");
        if (data.version != null) version = Number(data.version);
        if (data.etag) etag = data.etag;
      } catch (e) {}
      refreshSoon("sse");
    });
    source.onerror = () => {
      closeSource();
      startPoll();
      scheduleReconnect();
    };
  }

  function onVisible() {
    if (!visible()) {
      stopPoll();
      closeSource();
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = 0;
      }
      return;
    }
    connectSse();
    startPoll();
    const initial = !seenVisible;
    seenVisible = true;
    if (initial) {
      checkVersion(false);
      return;
    }
    checkVersion(true).then((changed) => {
      if (!changed) runRefresh("visible");
    });
  }

  function stop() {
    stopPoll();
    closeSource();
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = 0;
    }
    started = false;
  }

  function register(fn) {
    if (typeof fn === "function" && !listeners.includes(fn)) listeners.push(fn);
    if (!started) start();
  }

  function start() {
    if (started) return;
    started = true;
    document.addEventListener("visibilitychange", onVisible);
    global.addEventListener("focus", () => {
      if (!visible()) return;
      checkVersion(true);
      if (queued && !busy()) runRefresh("focus");
    });
    document.addEventListener("focusout", () => {
      if (queued && !busy()) runRefresh("blur");
    });
    onVisible();
  }

  global.CKLiveRefresh = {
    register,
    start,
    stop,
    refresh: () => runRefresh("force"),
    checkVersion,
    busy,
    snapshotUi,
    restoreUi,
    pollMs: POLL_MS,
  };

  global.addEventListener("pagehide", () => {
    stopPoll();
    closeSource();
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = 0;
    }
  });
  global.addEventListener("pageshow", (event) => {
    if (event.persisted && started && visible()) {
      connectSse();
      startPoll();
    }
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})(window);
