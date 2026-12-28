/* COURT KINGZ — Capacitor Native Runtime Bridge
   Provides StatusBar, SplashScreen, Push Notifications, Face ID / Touch ID Biometrics,
   Haptics, Hardware Back Button, Deep Links, and Safe In-App Browser routing
   without altering a single pixel of the live COURT KINGZ layout. */
(function () {
  const LIVE_ORIGIN = "https://court-kingz.com";
  const ALLOWED_HOSTS = new Set(["court-kingz.com", "www.court-kingz.com"]);

  function plugins() {
    return (window.Capacitor && window.Capacitor.Plugins) || {};
  }

  function isNative() {
    return Boolean(window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform());
  }

  function isAllowedCourtKingzHost(hostname) {
    const clean = String(hostname || "").toLowerCase();
    return ALLOWED_HOSTS.has(clean) || clean.endsWith(".court-kingz.com");
  }

  function resolveDeepLinkPath(rawUrl) {
    try {
      const str = String(rawUrl || "").trim();
      if (!str) return "";
      if (str.startsWith("courtkingz://")) {
        const tail = str.slice("courtkingz://".length).replace(/^\/+/, "");
        return "/" + tail;
      }
      const u = new URL(str);
      if (isAllowedCourtKingzHost(u.hostname)) {
        return (u.pathname || "/") + (u.search || "") + (u.hash || "");
      }
    } catch {}
    return "";
  }

  async function configureChrome() {
    const { StatusBar, SplashScreen } = plugins();
    try {
      if (StatusBar) {
        await StatusBar.setStyle({ style: "DARK" });
        if (typeof StatusBar.setBackgroundColor === "function") {
          await StatusBar.setBackgroundColor({ color: "#040B09" });
        }
      }
    } catch {}
    try {
      if (SplashScreen) {
        await SplashScreen.hide({ fadeOutDuration: 220 });
      }
    } catch {}
  }

  function bindNavigationAndLifecycle() {
    const { App, Browser } = plugins();
    if (App && typeof App.addListener === "function") {
      App.addListener("backButton", ({ canGoBack }) => {
        if (canGoBack || window.history.length > 1) {
          window.history.back();
        } else if (typeof App.minimizeApp === "function") {
          App.minimizeApp();
        }
      });

      App.addListener("appUrlOpen", ({ url }) => {
        const targetPath = resolveDeepLinkPath(url);
        if (targetPath) {
          window.location.assign(LIVE_ORIGIN + targetPath);
        }
      });
    }

    // Open external non-COURT KINGZ links (e.g., Whop receipts or NBA boxscores) in native SFSafariViewController / Custom Tabs.
    document.addEventListener(
      "click",
      (event) => {
        if (!isNative() || !Browser) return;
        const anchor = event.target && event.target.closest ? event.target.closest("a[href]") : null;
        if (!anchor) return;
        const raw = anchor.getAttribute("href") || "";
        if (!/^https?:\/\//i.test(raw)) return;
        try {
          const parsed = new URL(raw);
          if (!isAllowedCourtKingzHost(parsed.hostname)) {
            event.preventDefault();
            Browser.open({ url: parsed.toString(), presentationStyle: "popover" });
          }
        } catch {}
      },
      true
    );
  }

  async function enablePushNotifications(options = {}) {
    const { PushNotifications } = plugins();
    if (!isNative() || !PushNotifications) {
      return { ok: false, reason: "PushNotifications plugin unavailable outside native shell" };
    }
    let perm = await PushNotifications.checkPermissions();
    if (perm.receive === "prompt") {
      perm = await PushNotifications.requestPermissions();
    }
    if (perm.receive !== "granted") {
      return { ok: false, reason: "Push permission not granted" };
    }

    return new Promise((resolve) => {
      let settled = false;
      PushNotifications.addListener("registration", (token) => {
        if (typeof options.onToken === "function") options.onToken(token.value);
        if (!settled) {
          settled = true;
          resolve({ ok: true, token: token.value });
        }
      });
      PushNotifications.addListener("registrationError", (err) => {
        if (!settled) {
          settled = true;
          resolve({ ok: false, reason: (err && err.error) || "Registration failed" });
        }
      });
      if (typeof options.onNotification === "function") {
        PushNotifications.addListener("pushNotificationReceived", options.onNotification);
      }
      if (typeof options.onAction === "function") {
        PushNotifications.addListener("pushNotificationActionPerformed", options.onAction);
      }
      PushNotifications.register();
    });
  }

  async function authenticateBiometric(reason = "Unlock your COURT KINGZ member session") {
    const { BiometricAuth } = plugins();
    if (!isNative() || !BiometricAuth) {
      return { ok: false, reason: "BiometricAuth unavailable" };
    }
    try {
      const info = await BiometricAuth.checkBiometry();
      if (!info || !info.isAvailable) {
        return { ok: false, reason: (info && info.reason) || "Biometry not enrolled" };
      }
      await BiometricAuth.authenticate({
        reason,
        cancelTitle: "Use Password",
        allowDeviceCredential: true,
        iosFallbackTitle: "Use Passcode",
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: (err && err.message) || "Biometric check cancelled" };
    }
  }

  async function haptic(style = "LIGHT") {
    const { Haptics } = plugins();
    if (!isNative() || !Haptics) return;
    try {
      await Haptics.impact({ style: String(style || "LIGHT").toUpperCase() });
    } catch {}
  }

  async function init() {
    if (isNative()) {
      await configureChrome();
      bindNavigationAndLifecycle();
    }
  }

  window.CKNativeShell = {
    LIVE_ORIGIN,
    isNative,
    init,
    enablePushNotifications,
    authenticateBiometric,
    haptic,
    resolveDeepLinkPath,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      void init();
    });
  } else {
    void init();
  }
})();
