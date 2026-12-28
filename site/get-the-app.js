/* Standalone COURT KINGZ Get the App progressive enhancement script. */
(function () {
  var INSTALL_URL = "https://court-kingz.com/get-the-app";
  var deferredPrompt = null;

  var statusText = document.getElementById("ck-install-status-text");
  var installBtn = document.getElementById("ck-install-btn");
  var copyBtn = document.getElementById("ck-copy-link-btn");
  var copyFeedback = document.getElementById("ck-copy-feedback");
  var tabs = Array.prototype.slice.call(document.querySelectorAll('[role="tab"]'));

  function isStandalone() {
    return (
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true
    );
  }

  function detectPlatform() {
    var ua = String((window.navigator && window.navigator.userAgent) || "");
    var touchMac = /Macintosh/i.test(ua) && Number(window.navigator.maxTouchPoints || 0) > 1;
    if (/Android/i.test(ua)) return "android";
    if (/iPhone|iPad|iPod/i.test(ua) || touchMac) return "iphone";
    return "iphone";
  }

  function selectTab(targetId, moveFocus) {
    tabs.forEach(function (tab) {
      var active = tab.id === targetId;
      var panelId = tab.getAttribute("aria-controls");
      var panel = panelId ? document.getElementById(panelId) : null;
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.setAttribute("tabindex", active ? "0" : "-1");
      if (panel) panel.hidden = !active;
      if (active && moveFocus) tab.focus();
    });
  }

  tabs.forEach(function (tab, idx) {
    tab.addEventListener("click", function () {
      selectTab(tab.id, false);
    });
    tab.addEventListener("keydown", function (ev) {
      var nextIdx = -1;
      if (ev.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
      else if (ev.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
      else if (ev.key === "Home") nextIdx = 0;
      else if (ev.key === "End") nextIdx = tabs.length - 1;
      if (nextIdx >= 0) {
        ev.preventDefault();
        selectTab(tabs[nextIdx].id, true);
      }
    });
  });

  var initialPlatform = detectPlatform();
  selectTab(initialPlatform === "android" ? "tab-android" : "tab-iphone", false);

  function syncInstallUi() {
    if (!installBtn || !statusText) return;
    if (isStandalone()) {
      statusText.textContent = "Installed · Running in Home Screen App Mode";
      installBtn.textContent = "Open COURT KINGZ";
      return;
    }
    if (deferredPrompt) {
      statusText.textContent = "Ready for 1-Tap Chrome Install";
      installBtn.textContent = "Install COURT KINGZ App";
      return;
    }
    if (initialPlatform === "android") {
      statusText.textContent = "Android Home Screen Web App";
      installBtn.textContent = "See Android Install Steps";
    } else {
      statusText.textContent = "iPhone & Android Home Screen Web App";
      installBtn.textContent = "How to Add to Home Screen";
    }
  }

  window.addEventListener("beforeinstallprompt", function (ev) {
    ev.preventDefault();
    deferredPrompt = ev;
    selectTab("tab-android", false);
    syncInstallUi();
  });

  window.addEventListener("appinstalled", function () {
    deferredPrompt = null;
    if (statusText) statusText.textContent = "COURT KINGZ Installed on Your Device";
    if (installBtn) installBtn.textContent = "Open COURT KINGZ";
    if (copyFeedback) copyFeedback.textContent = "App installed. Launch COURT KINGZ from your Home Screen anytime.";
  });

  if (installBtn) {
    installBtn.addEventListener("click", function () {
      if (isStandalone()) {
        window.location.href = "/m";
        return;
      }
      if (deferredPrompt) {
        var promptEvent = deferredPrompt;
        deferredPrompt = null;
        promptEvent.prompt();
        if (promptEvent.userChoice) {
          promptEvent.userChoice.finally(function () {
            syncInstallUi();
          });
        } else {
          syncInstallUi();
        }
        return;
      }
      var targetTab = initialPlatform === "android" ? "tab-android" : "tab-iphone";
      selectTab(targetTab, false);
      var stepsBox = document.getElementById("ck-install-steps");
      if (stepsBox && stepsBox.scrollIntoView) {
        stepsBox.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", function () {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(INSTALL_URL).then(function () {
          if (copyFeedback) copyFeedback.textContent = "Copied: " + INSTALL_URL;
        }).catch(function () {
          if (copyFeedback) copyFeedback.textContent = "Install link: " + INSTALL_URL;
        });
      } else if (copyFeedback) {
        copyFeedback.textContent = "Install link: " + INSTALL_URL;
      }
    });
  }

  syncInstallUi();
})();
