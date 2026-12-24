(function () {
  const preview = window.CKLeaderboardPreview;
  const avatarSizeClass = "w-8 h-8 rounded-full";

  async function followTarget(target) {
    const res = await fetch("/api/ladder/follow", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ target }),
    });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    const json = await res.json().catch(() => ({}));
    const status = document.getElementById("lb-follow-status");
    if (status) status.textContent = json.label || "Not following";
  }

  document.getElementById("lb-follow-tiffany")?.addEventListener("click", () => followTarget("tiffany_ai"));
  document.getElementById("lb-unfollow")?.addEventListener("click", async () => {
    const res = await fetch("/api/ladder/follow", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "unfollow" }),
    });
    if (res.status === 401) { location.assign("/sign-in"); return; }
    const json = await res.json().catch(() => ({}));
    const status = document.getElementById("lb-follow-status");
    if (status) status.textContent = json.label || "Not following";
  });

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
      const followRes = await fetch("/api/ladder/follow", { credentials: "same-origin" });
      const follow = followRes.ok ? await followRes.json() : null;
      const status = document.getElementById("lb-follow-status");
      if (status && follow) status.textContent = follow.label || "Not following";
    } catch (e) {}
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
  const hookLive = () => { if (window.CKLiveRefresh) window.CKLiveRefresh.register(() => loadLeaderboard()); };
  hookLive();
  document.addEventListener("DOMContentLoaded", hookLive);
})();
