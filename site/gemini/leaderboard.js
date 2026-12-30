(function () {
  const preview = window.CKLeaderboardPreview;
  const avatarSizeClass = "w-8 h-8 rounded-full";

  function paint(live) {
    if (!preview) return;
    preview.paintBoard({
      limit: 50,
      liveOnly: true,
      rocketBodyId: "full-rocket-lb",
      proBodyId: "full-pro-lb",
      liveRocket: live && (live.ladderLeaders || live.ladder),
      livePro: live && live.progress,
    });
  }

  async function loadLeaderboard() {
    try {
      const data = await fetch("/api/public/leaderboards", { credentials: "same-origin" }).then((r) => r.json());
      paint(data);
    } catch (e) {
      paint(null);
    }
  }

  if (preview) preview.bindTabs(document.querySelector("[data-full-leaderboard]"));
  paint(null);
  loadLeaderboard();
  window.CKLeaderboardPage = { refresh: loadLeaderboard };
  let hooked = false; // once: signed up twice, it loaded everything twice
  const hookLive = () => { if (!hooked && window.CKLiveRefresh) { hooked = true; window.CKLiveRefresh.register(() => loadLeaderboard()); } };
  hookLive();
  document.addEventListener("DOMContentLoaded", hookLive);
})();
