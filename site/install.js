/* COURT KINGZ — Standalone App Installer & Red/Black Landing Controller (/ and /install)
   Handles native PWA beforeinstallprompt, iOS/Android/Desktop auto-detection,
   installed standalone state, QR link copy, 4-screen mobile preview switcher,
   and live guest Free Token carry-over banner. */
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
    "shot-charts": "3D Graffiti Shot Zones — instant hot-zone edge & opponent defence matchup table.",
    points: "Player Points Cards — real lines, matchup grades, and instant slip prep.",
    queen: "Safe Queen Alt Signals — recorded 90.0% hit rate with frozen pre-tip HIT stamps.",
    progress: "My Progress Neon Box — quick access to Shot Charts, Queen Alt 90%, 3D TV Mode & Free Tokens.",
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
        txt.textContent = `You have ${count.toLocaleString("en-US")} Free Tokens banked — sign up to carry them straight into your account!`;
        pill.hidden = false;
      }
    } catch {}
  }

  // Browsers only allow autoplay without sound, so the clip starts muted. Turning sound on restarts it from the first word.
  function setupPitchVideo() {
    const box = document.querySelector("[data-pitch-video]");
    const video = box?.querySelector("video");
    if (!video) return;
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
    // Play only while the box is on screen.
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) video.pause();
        else if (!userPaused) play();
      }, { threshold: 0.25 }).observe(box);
    } else if (!userPaused) play();
    paint();
  }
  setupPitchVideo();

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
    if (installBtnLabel) installBtnLabel.textContent = "Launch COURT KINGZ App";
    showStatus("COURT KINGZ is installed on your device. Tap above to jump straight into the live board.");
  } else if (env.isIOS) {
    if (detectedEl) detectedEl.textContent = "IPHONE / IPAD · AI PREP + MOBILE APP";
    if (installBtnLabel) installBtnLabel.textContent = "Add to Home Screen (3 Steps Below)";
    activateTab("ios");
    if (!env.isSafari && iosNonSafariEl) iosNonSafariEl.hidden = false;
  } else if (env.isAndroid) {
    if (detectedEl) detectedEl.textContent = "ANDROID · AI PREP + MOBILE APP";
    activateTab("android");
  } else {
    if (detectedEl) detectedEl.textContent = "YOU CHOOSE THE SIGNALS · YOUR AI HANDLES THE PREP";
    activateTab("qr");
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    if (installBtnLabel && !env.isStandalone) {
      installBtnLabel.textContent = "Download COURT KINGZ App (1-Tap)";
    }
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    if (detectedEl) detectedEl.textContent = "✓ INSTALLED · READY ON HOME SCREEN";
    if (installBtnLabel) installBtnLabel.textContent = "Open COURT KINGZ App";
    showStatus("COURT KINGZ was added to your device! Launch it anytime from your Home Screen.");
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
        } else {
          showStatus("No worries — you can install anytime using the steps below.");
        }
      } catch {
        showStatus("Follow the highlighted steps below for your device to add COURT KINGZ.");
      }
      return;
    }
    if (env.isIOS) {
      activateTab("ios");
      showStatus(
        env.isSafari
          ? "Tap Safari's Share icon ↑ below, then choose 'Add to Home Screen'."
          : "Open https://court-kingz.com/install in Safari, then tap Share ↑ → 'Add to Home Screen'."
      );
    } else if (env.isAndroid) {
      activateTab("android");
      showStatus("Tap Chrome's ⋮ menu in the top-right corner and choose 'Install app'.");
    } else {
      activateTab("qr");
      showStatus("Scan the QR code below with your phone camera, or click the install icon in your desktop browser's address bar.");
    }
    document.getElementById("ck-install-steps")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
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

  renderGuestFreeTokens();
  void syncMemberSession();
})();
