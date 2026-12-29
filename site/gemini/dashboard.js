/* Dashboard live refresh: props board + picks, without resetting filters or modals. */
(function () {
  const PATH = (location.pathname.replace(/\/+$/, "") || "/props");
  if (PATH !== "/dashboard" && PATH !== "/props" && PATH !== "/app") return;

  async function refreshDashboard() {
    if (window.CKPropsPicks && typeof window.CKPropsPicks.refresh === "function") {
      await window.CKPropsPicks.refresh();
    }
    window.dispatchEvent(new CustomEvent("ck:live-refresh"));
  }

  if (window.CKLiveRefresh) window.CKLiveRefresh.register(refreshDashboard);
  else document.addEventListener("DOMContentLoaded", () => window.CKLiveRefresh && window.CKLiveRefresh.register(refreshDashboard));
})();
