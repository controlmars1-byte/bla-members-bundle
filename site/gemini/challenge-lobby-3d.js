/* COURT KINGZ 3D Challenge Lobby runtime controller.
   - Syncs real live tokens, best streak, official level, coins, and sound state into the 3D Lobby HUD & Milestones.
   - Wires all 3D Lobby rail buttons, square tiles, and game room cards to real live controls (no fake stats or stub actions).
   - Docks the real live .lc-chat panel cleanly in the right 3D Lobby column on desktop, and restores it inside .sa-arena on Full Screen or mobile. */
(function () {
  "use strict";

  const DESKTOP_BP = 1180;
  const HOOP_KEY = "ck.hoop.v1";

  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function readHoopStats() {
    let tokens = 0;
    let best = 0;
    let mute = false;
    try {
      const raw = JSON.parse(localStorage.getItem(HOOP_KEY) || "{}") || {};
      if (Number.isSafeInteger(raw.tokens) && raw.tokens >= 0) tokens = raw.tokens;
      if (Number.isSafeInteger(raw.best) && raw.best >= 0) best = raw.best;
      mute = raw.mute === true;
    } catch (_) {}

    // Also inspect live DOM score bar for immediate in-flight updates
    const score = qs(".sa-score");
    if (score) {
      const bestMatch = /Best\s+(\d+)/i.exec(score.textContent || "");
      if (bestMatch) best = Math.max(best, Number(bestMatch[1]) || 0);
      const soundBtn = qs('[data-hoop="sound"]', score);
      if (soundBtn) mute = soundBtn.getAttribute("aria-pressed") === "false";
    }
    return { tokens, best, mute };
  }

  function readOfficialLevel() {
    const ball = qs(".sa-ball");
    const own = Number(ball?.dataset?.own || 0);
    if (own >= 1 && own <= 10) return own;

    const status = qs("#hud-level-status")?.textContent || "";
    const statusMatch = /LEVEL\s+(\d+)/i.exec(status);
    if (statusMatch) return Math.min(10, Math.max(1, Number(statusMatch[1])));

    const settled = qs("#sa-settled-level")?.textContent || "";
    const settledMatch = /Level\s+(\d+)/i.exec(settled);
    if (settledMatch) return Math.min(10, Math.max(1, Number(settledMatch[1])));

    return 0;
  }

  function syncTelemetry() {
    const { tokens, best, mute } = readHoopStats();
    const level = readOfficialLevel();

    // Level HUD & Milestone
    const hudLevel = qs("[data-lobby-level-text]");
    if (hudLevel) hudLevel.textContent = level ? `Level ${level} / 10` : "10 Levels";

    const achLevelVal = qs("[data-lobby-ach-level-val]");
    const achLevelBar = qs("[data-lobby-ach-level-bar]");
    if (achLevelVal) achLevelVal.textContent = level ? `${level} / 10` : "— / 10";
    if (achLevelBar) achLevelBar.style.setProperty("--pct", `${Math.min(100, Math.max(level ? 10 : 6, level * 10))}%`);

    // Hot Streak Milestone
    const achStreakVal = qs("[data-lobby-ach-streak-val]");
    const achStreakBar = qs("[data-lobby-ach-streak-bar]");
    if (achStreakVal) achStreakVal.textContent = `${best} / 10`;
    if (achStreakBar) achStreakBar.style.setProperty("--pct", `${Math.min(100, Math.max(best ? 10 : 4, best * 10))}%`);

    // Token Vault HUD & Milestone (target milestone next 1,000 tokens)
    const target = Math.max(1000, Math.ceil((tokens + 1) / 1000) * 1000);
    const pct = tokens > 0 ? Math.min(100, Math.max(6, Math.round((tokens / target) * 100))) : 4;
    const tokFormatted = tokens.toLocaleString("en-US");
    const targetFormatted = target.toLocaleString("en-US");

    qsa("[data-lobby-tokens-val]").forEach((el) => {
      el.textContent = tokFormatted;
    });
    const hudTokBar = qs("[data-lobby-tokens-bar]");
    if (hudTokBar) hudTokBar.style.setProperty("--pct", `${pct}%`);

    const achTokVal = qs("[data-lobby-ach-tokens-val]");
    const achTokBar = qs("[data-lobby-ach-tokens-bar]");
    if (achTokVal) achTokVal.textContent = `${tokFormatted} / ${targetFormatted}`;
    if (achTokBar) achTokBar.style.setProperty("--pct", `${pct}%`);

    // Coins pill mirrors real #header-balance when visible
    const coinPill = qs("[data-lobby-coins-text]");
    const headerBal = qs("#header-balance")?.textContent?.trim() || "";
    const isGuest = document.documentElement.classList.contains("ck-guest");
    if (coinPill) {
      if (!isGuest && headerBal && headerBal !== "—") {
        coinPill.textContent = `$${headerBal} Coins`;
      } else {
        coinPill.textContent = isGuest ? "Free Play" : "Play Coins";
      }
    }

    // Sound pill mirrors real sound button
    const hudSound = qs('[data-lobby-action="sound"]');
    if (hudSound) {
      hudSound.setAttribute("aria-pressed", String(!mute));
      const label = qs("span", hudSound);
      if (label) label.textContent = mute ? "Sound Off" : "Sound On";
    }
  }

  function syncChatDock() {
    const arena = qs(".sa-arena");
    const dock = qs("[data-lobby-chat-dock]");
    const slot = qs("[data-lobby-chat-slot]");
    if (!arena || !dock || !slot) return;

    const chat = qs(".lc-chat");
    const isFull = arena.classList.contains("is-full");
    const isDesktop = window.innerWidth >= DESKTOP_BP;
    const shouldDock = Boolean(chat && isDesktop && !isFull);

    if (shouldDock) {
      if (chat.parentElement !== slot) {
        slot.appendChild(chat);
      }
      dock.classList.add("has-live-chat");
      dock.classList.remove("is-mobile-hidden");
    } else {
      if (chat && chat.parentElement === slot) {
        const anchor = qs(".lc-tab", arena) || qs(".sa-full", arena) || qs(".canvas-shell", arena);
        if (anchor) anchor.after(chat);
        else arena.appendChild(chat);
      }
      dock.classList.toggle("has-live-chat", false);
      // On mobile/tablet, avoid showing a redundant empty dock card when live chat is already visible inside .sa-arena
      dock.classList.toggle("is-mobile-hidden", Boolean(chat && !isDesktop));
    }
  }

  function setActiveNav(key) {
    qsa(".ck-lobby-nav-item[data-lobby-nav]").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.lobbyNav === key);
    });
  }

  function scrollToTarget(sel) {
    const target = qs(sel);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleLobbyAction(action) {
    if (action === "all-games") {
      const btn = qs('.sa-score [data-hoop="games"]');
      if (btn) btn.click();
      else scrollToTarget(".sa-arena");
      setActiveNav("games");
      return;
    }
    if (action === "fullscreen") {
      const fullBtn = qs(".sa-arena .sa-full");
      if (fullBtn) fullBtn.click();
      else scrollToTarget(".canvas-shell");
      setActiveNav("straight-shot");
      return;
    }
    if (action === "sound") {
      const soundBtn = qs('.sa-score [data-hoop="sound"]');
      if (soundBtn) {
        soundBtn.click();
        setTimeout(syncTelemetry, 60);
      }
      return;
    }
    if (action === "arena") {
      scrollToTarget(".sa-arena");
      setActiveNav("arena");
      return;
    }
    if (action === "chest") {
      scrollToTarget("[data-ladder-picker]");
      setActiveNav("arena");
      return;
    }
    if (action === "picks") {
      scrollToTarget(".ladder-last-three");
      setActiveNav("picks");
      return;
    }
    if (action === "leaderboard") {
      scrollToTarget("[data-rocket-ladder-board]");
      setActiveNav("leaderboard");
      return;
    }
  }

  function bind3DTilt() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    qsa(".ck-lobby-tile, .ck-lobby-game-card").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        const r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
        card.style.setProperty("--ry", `${(x * 8).toFixed(2)}deg`);
      });
      card.addEventListener("pointerleave", () => {
        card.style.removeProperty("--rx");
        card.style.removeProperty("--ry");
      });
    });
  }

  function init() {
    document.addEventListener("click", (e) => {
      const trigger = e.target.closest?.("[data-lobby-action]");
      if (!trigger) return;
      const action = trigger.dataset.lobbyAction;
      if (!action) return;
      e.preventDefault();
      handleLobbyAction(action);
    });

    bind3DTilt();
    syncTelemetry();
    syncChatDock();

    let queued = false;
    const scheduleSync = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        syncTelemetry();
        syncChatDock();
      });
    };

    const page = qs(".sa-page");
    if (page && typeof MutationObserver !== "undefined") {
      new MutationObserver(scheduleSync).observe(page, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "data-own", "aria-pressed", "hidden"],
      });
    }
    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(scheduleSync).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }

    window.addEventListener("resize", scheduleSync, { passive: true });
    window.addEventListener("storage", (e) => {
      if (e.key === HOOP_KEY) scheduleSync();
    });
    setInterval(syncTelemetry, 3000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
