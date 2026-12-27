/* COURT KINGZ — Standalone App Installer Controller (/install)
   Handles native PWA beforeinstallprompt, iOS/Android/Desktop auto-detection,
   installed standalone state, QR link copy, and approved layout preview tabs. */
(function () {
  let deferredPrompt = null;
  let liveDestination = "/props#/?member=court-kings";

  const installBtn = document.getElementById("ck-install-btn");
  const installBtnLabel = document.querySelector("[data-install-btn-label]");
  const statusEl = document.getElementById("ck-install-status");
  const detectedEl = document.querySelector("[data-install-detected]");
  const iosNonSafariEl = document.querySelector("[data-ios-nonsafari]");
  const copyBtn = document.querySelector("[data-copy-install-url]");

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
    if (installBtnLabel) installBtnLabel.textContent = "Launch COURT KINGZ App";
    showStatus("COURT KINGZ is installed on your device. Tap above to jump straight into the live board.");
  } else if (env.isIOS) {
    if (detectedEl) detectedEl.textContent = "DETECTED: IPHONE / IPAD";
    if (installBtnLabel) installBtnLabel.textContent = "Add to Home Screen (3 Steps Below)";
    activateTab("ios");
    if (!env.isSafari && iosNonSafariEl) iosNonSafariEl.hidden = false;
  } else if (env.isAndroid) {
    if (detectedEl) detectedEl.textContent = "DETECTED: ANDROID";
    activateTab("android");
  } else {
    if (detectedEl) detectedEl.textContent = "DESKTOP & MOBILE QR INSTALLER";
    activateTab("qr");
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    if (installBtnLabel && !env.isStandalone) {
      installBtnLabel.textContent = "Install COURT KINGZ App (1-Tap)";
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
      showStatus("Scan the QR code with your phone camera, or click the install icon in your desktop browser's address bar.");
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

  void syncMemberSession();
})();
