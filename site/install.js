/* COURT KINGZ — Landing Page & App Installer Controller (/ and /install)
   Loads live real settled records for King Props & Queen Alts (never invented numbers),
   renders the volumetric 3D dotted wave ribbon behind the frosted-glass stage,
   controls the pitch video, 4-screen mobile preview, guest Free Token carry-over pill,
   and smart PWA/QR app install tabs. */
(function () {
  let deferredPrompt = null;
  let liveDestination = "/props#/?member=court-kings";

  const installBtn = document.getElementById("ck-install-btn");
  const installBtnLabel = document.querySelector("[data-install-btn-label]");
  const statusEl = document.getElementById("ck-install-status");
  const detectedEl = document.querySelector("[data-install-detected]");
  const iosNonSafariEl = document.querySelector("[data-ios-nonsafari]");
  const copyBtn = document.querySelector("[data-copy-install-url]");
  const captionEl = document.querySelector("[data-preview-caption]");

  const PREVIEW_CAPTIONS = {
    "shot-charts": "3D Shot Charts — see where a player shoots and how the opponent defends those zones.",
    points: "Player Props — clear match-up, pace, minutes, and recent form details on every card.",
    queen: "Queen Alts — real settled results on safer alternate lines.",
    progress: "My Progress — Play Coins balance, weekly profit or loss, hits, misses, and strike rate.",
  };

  function detectEnvironment() {
    const ua = navigator.userAgent || "";
    const platform = navigator.platform || "";
    const maxTouch = navigator.maxTouchPoints || 0;
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (platform === "MacIntel" && maxTouch > 1);
    const isAndroid = /Android/i.test(ua);
    const isSafari = isIOS && /Safari/i.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS|Instagram|FBAN|FBAV/i.test(ua);
    const isStandalone =
      Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) ||
      Boolean(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true;

    return { isIOS, isAndroid, isSafari, isStandalone };
  }

  function showStatus(msg) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.hidden = !msg;
  }

  function activateTab(key) {
    document.querySelectorAll("[data-platform-tab]").forEach((tab) => {
      const on = tab.getAttribute("data-platform-tab") === key;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", String(on));
    });
    document.querySelectorAll("[data-platform-panel]").forEach((panel) => {
      const on = panel.getAttribute("data-platform-panel") === key;
      panel.hidden = !on;
    });
  }

  function activatePreviewScreen(screen) {
    document.querySelectorAll("[data-preview-screen]").forEach((btn) => {
      const on = btn.getAttribute("data-preview-screen") === screen;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll("[data-screen-img]").forEach((img) => {
      const on = img.getAttribute("data-screen-img") === screen;
      img.classList.toggle("is-active", on);
    });
    if (captionEl && PREVIEW_CAPTIONS[screen]) {
      captionEl.textContent = PREVIEW_CAPTIONS[screen];
    }
  }

  // Always show real settled records beside the percentage, like "83% (10 of 12)". Never invent numbers.
  function formatRecord(stat) {
    const hits = Number(stat?.hits) || 0;
    const misses = Number(stat?.misses) || 0;
    const decided = Number(stat?.decided ?? (hits + misses)) || 0;
    if (decided <= 0) return "No settled picks yet";
    const pct = Math.round((100 * hits) / decided);
    return `${pct}% (${hits} of ${decided})`;
  }

  async function loadLiveSignalRecords() {
    const kingEl = document.querySelector('[data-live-record="king"]');
    const queenEl = document.querySelector('[data-live-record="queen"]');
    const metaEl = document.querySelector("[data-live-record-meta]");
    if (!kingEl && !queenEl) return;

    const paint = (king, queen, note) => {
      if (kingEl) kingEl.textContent = formatRecord(king);
      if (queenEl) queenEl.textContent = formatRecord(queen);
      if (metaEl && note) metaEl.textContent = note;
    };

    try {
      const res = await fetch("/api/public/signal-records", { credentials: "same-origin", cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        const hasAny = (d?.king?.decided || 0) > 0 || (d?.queen?.decided || 0) > 0;
        if (hasAny) {
          const span = d.from && d.to && d.from !== d.to ? `Settled slates ${d.from} to ${d.to}. ` : d.to ? `Settled slate ${d.to}. ` : "";
          paint(d.king, d.queen, `${span}Past results do not promise future results.`);
          return;
        }
      }
      // Fallback to newest completed public scorecard if aggregate returned empty
      const scRes = await fetch("/api/court-kings/scorecard", { credentials: "same-origin", cache: "no-store" });
      if (scRes.ok) {
        const sc = await scRes.json();
        const k = sc?.signalsBreakdown?.King?.summary;
        const q = sc?.signalsBreakdown?.Queen?.summary;
        const span = sc?.slateDate ? `Latest completed slate (${sc.slateDate}). ` : "";
        paint(k, q, `${span}Past results do not promise future results.`);
        return;
      }
    } catch {}
    paint(null, null, "Live settled results appear automatically once a slate finishes. Past results do not promise future results.");
  }

  function renderGuestFreeTokens() {
    const pill = document.getElementById("ck-guest-token-pill");
    const txt = document.getElementById("ck-guest-token-text");
    if (!pill || !txt) return;
    try {
      const raw = localStorage.getItem("ck_guest_free_tokens_v1");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const count = Number(parsed && parsed.tokens) || 0;
      if (count > 0) {
        txt.textContent = `You have ${count.toLocaleString("en-US")} Free Tokens saved — sign up to carry them straight into your account!`;
        pill.hidden = false;
      }
    } catch {}
  }

  // Browsers only allow autoplay without sound, so the clip starts muted. Turning sound on restarts it from the first word.
  function setupPitchVideo() {
    const box = document.querySelector("[data-pitch-video]");
    const video = box?.querySelector("video");
    if (!video) return;
    const heroVideo = box.closest(".ck-hero-video");
    const menu = document.querySelector(".ck-inst-header-actions");
    if (heroVideo && menu && typeof ResizeObserver !== "undefined") {
      const alignVideo = () => {
        const menuRect = menu.getBoundingClientRect();
        const columnRect = heroVideo.getBoundingClientRect();
        const offset = menuRect.width
          ? menuRect.left + menuRect.width / 2 - columnRect.left - columnRect.width / 2
          : 0;
        heroVideo.style.setProperty("--ck-menu-center-offset", `${offset}px`);
      };
      const observer = new ResizeObserver(alignVideo);
      observer.observe(menu);
      observer.observe(heroVideo);
      observer.observe(document.documentElement);
      alignVideo();
    }

    const playBtn = box.querySelector("[data-video-play]");
    const soundBtn = box.querySelector("[data-video-sound]");
    const soundLabel = box.querySelector("[data-video-sound-label]");
    let userPaused = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

    const play = () => video.play().catch(() => {});
    const paint = () => {
      box.classList.toggle("is-playing", !video.paused);
      playBtn.setAttribute("aria-label", video.paused ? "Play video" : "Pause video");
      soundBtn.setAttribute("aria-pressed", String(!video.muted));
      soundLabel.textContent = video.muted ? "Sound" : "Mute";
    };
    ["play", "pause", "volumechange"].forEach((name) => video.addEventListener(name, paint));

    playBtn.addEventListener("click", () => {
      userPaused = !video.paused;
      if (video.paused) play();
      else video.pause();
    });
    soundBtn.addEventListener("click", () => {
      video.muted = !video.muted;
      if (!video.muted) {
        video.currentTime = 0;
        userPaused = false;
        play();
      }
    });

    video.muted = true;
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) video.pause();
        else if (!userPaused) play();
      }, { threshold: 0.25 }).observe(box);
    } else if (!userPaused) play();
    paint();
  }

  // Volumetric 3D perspective dotted wave ribbon spanning behind both the hero and frosted-glass stage.
  function setupWaveCanvas() {
    const canvas = document.getElementById("ck-wave-canvas");
    const host = canvas?.closest(".ck-top-atmosphere");
    if (!canvas || !host) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    let inView = true;
    let width = 0;
    let height = 0;
    let phase = 0.65;
    let rafId = 0;
    let lastTs = 0;

    function shouldRun() {
      return !reduceMotion && inView && !document.hidden;
    }

    function syncLoop() {
      if (shouldRun()) {
        if (!rafId) {
          lastTs = 0;
          rafId = window.requestAnimationFrame(tick);
        }
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function resize() {
      const rect = host.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, Math.floor(rect.width));
      height = Math.max(1, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw(phase);
    }

    function draw(t) {
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);

      const narrow = width < 640;
      const rows = narrow ? 16 : 22;
      const cols = narrow ? 42 : 72;
      const bandTop = Math.min(height * 0.24, narrow ? 250 : 395);
      const bandSpan = Math.min(height * 0.36, narrow ? 340 : 490);

      for (let r = 0; r < rows; r++) {
        const depth = r / (rows - 1);
        const perspective = 0.78 + depth * 0.48;
        for (let c = 0; c < cols; c++) {
          const u = c / (cols - 1);
          const centered = u - 0.5;
          const x = width * 0.5 + centered * (width + 180) * perspective;
          if (x < -12 || x > width + 12) continue;

          const ridge1 = Math.sin(u * 5.2 + depth * 2.5 + t) * (bandSpan * 0.24);
          const ridge2 = Math.cos(u * 3.1 - depth * 3.6 + t * 0.72) * (bandSpan * 0.13);
          const tilt = -centered * (bandSpan * 0.18);
          const ribbonDepth = (depth - 0.42) * (bandSpan * 0.62);
          const y = bandTop + ridge1 + ridge2 + tilt + ribbonDepth;

          const edgeFade = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI);
          const depthFade = 1 - Math.abs(depth - 0.5) * 1.45;
          const crest = Math.max(0, Math.sin(u * 4.8 + depth * 2.3 + t + 0.35));
          const alpha = (0.12 + 0.74 * Math.pow(crest, 1.15)) * (0.25 + 0.75 * edgeFade) * Math.max(0.18, depthFade);
          if (alpha < 0.04) continue;

          const radius = (1.05 + crest * 1.9 + depth * 0.55) * (narrow ? 0.88 : 1);
          if (crest > 0.76) {
            ctx.fillStyle = `rgba(182, 255, 46, ${(alpha * 0.26).toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(x, y, radius * 2.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = `rgba(216, 255, 118, ${Math.min(0.95, alpha).toFixed(3)})`;
          } else if (crest > 0.4) {
            ctx.fillStyle = `rgba(0, 255, 136, ${alpha.toFixed(3)})`;
          } else {
            ctx.fillStyle = `rgba(14, 128, 76, ${(alpha * 0.9).toFixed(3)})`;
          }
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    function tick(now) {
      if (!shouldRun()) {
        rafId = 0;
        return;
      }
      if (now - lastTs >= 33) {
        phase += 0.017;
        draw(phase);
        lastTs = now;
      }
      rafId = window.requestAnimationFrame(tick);
    }

    resize();
    if ("ResizeObserver" in window) {
      new ResizeObserver(resize).observe(host);
    } else {
      window.addEventListener("resize", resize);
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        syncLoop();
      }, { threshold: 0.02 }).observe(host);
    }
    document.addEventListener("visibilitychange", syncLoop);
    syncLoop();
  }

  function setupWayCards() {
    const cards = document.querySelectorAll("[data-way-card]");
    cards.forEach((card) => {
      card.addEventListener("click", () => {
        cards.forEach((other) => {
          const on = other === card;
          other.classList.toggle("is-selected", on);
          other.setAttribute("aria-pressed", String(on));
        });
      });
    });
  }

  async function syncMemberSession() {
    try {
      const res = await fetch("/api/session", { credentials: "same-origin" });
      if (!res.ok) return;
      liveDestination = "/dashboard#/?member=court-kings";
      document.querySelectorAll("[data-launch-live], [data-open-board]").forEach((a) => {
        a.setAttribute("href", liveDestination);
      });
      const authCta = document.querySelector("[data-auth-cta]");
      if (authCta) {
        authCta.textContent = "Open Dashboard";
        authCta.setAttribute("href", liveDestination);
      }
    } catch {}
  }

  const env = detectEnvironment();

  if (env.isStandalone) {
    if (detectedEl) detectedEl.textContent = "✓ INSTALLED · RUNNING IN APP MODE";
    if (installBtnLabel) installBtnLabel.textContent = "Open App";
  } else if (env.isIOS) {
    activateTab("ios");
    if (!env.isSafari && iosNonSafariEl) iosNonSafariEl.hidden = false;
  } else if (env.isAndroid) {
    activateTab("android");
  } else {
    activateTab("qr");
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    if (installBtnLabel && !env.isStandalone) {
      installBtnLabel.textContent = "Install App (1-Tap)";
    }
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    if (installBtnLabel) installBtnLabel.textContent = "Open App";
    showStatus("COURT KINGZ was added to your Home Screen.");
  });

  installBtn?.addEventListener("click", async () => {
    if (detectEnvironment().isStandalone) {
      location.assign(liveDestination);
      return;
    }
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        deferredPrompt = null;
        if (choice && choice.outcome === "accepted") {
          showStatus("Installing COURT KINGZ to your Home Screen…");
        }
      } catch {}
      return;
    }
    if (env.isIOS) {
      activateTab("ios");
      showStatus(env.isSafari ? "Tap Share ↑ in Safari, then choose 'Add to Home Screen'." : "Open court-kingz.com in Safari, then tap Share ↑ → 'Add to Home Screen'.");
    } else if (env.isAndroid) {
      activateTab("android");
      showStatus("Tap Chrome's ⋮ menu and choose 'Install app'.");
    } else {
      activateTab("qr");
      showStatus("Scan the QR code below with your phone camera to add COURT KINGZ.");
    }
    document.getElementById("ck-install-steps")?.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  document.querySelectorAll("[data-platform-tab]").forEach((tab) => {
    tab.addEventListener("click", () => activateTab(tab.getAttribute("data-platform-tab")));
  });

  document.querySelectorAll("[data-preview-screen]").forEach((btn) => {
    btn.addEventListener("click", () => activatePreviewScreen(btn.getAttribute("data-preview-screen")));
  });

  copyBtn?.addEventListener("click", async () => {
    const installUrl = location.origin + "/install";
    try {
      await navigator.clipboard.writeText(installUrl);
      copyBtn.textContent = "✓ Install Link Copied";
      setTimeout(() => {
        copyBtn.textContent = "Copy Install Link";
      }, 2400);
    } catch {
      showStatus("Install URL: " + installUrl);
    }
  });

  setupWaveCanvas();
  setupWayCards();
  setupPitchVideo();
  renderGuestFreeTokens();
  void loadLiveSignalRecords();
  void syncMemberSession();
})();
