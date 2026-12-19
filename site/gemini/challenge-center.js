/* Challenge Center live refresh adapter. */
(function () {
  async function refreshOfficialChrome() {
    try {
      const res = await fetch("/api/ladder/official", { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) return;
      const official = await res.json();
      const level = Number(official.level) || 0;
      if (!level) return;
      const levelText = document.getElementById("ui-level-text");
      if (levelText && !window.CKLadderAnimating) levelText.textContent = `Level ${level} / 10`;
      const copy = document.querySelector("[data-ladder-panels] .text-emerald-300");
      if (copy && /Official Rocket Ladder is on Level/.test(copy.textContent || "")) {
        copy.textContent = `Official Rocket Ladder is on Level ${level}. Picks below are the published Ai_Tiffany ladder cards.`;
      }
    } catch (e) {}
  }

  async function refreshChallengeCenter() {
    if (window.CKChallengeLadder && typeof window.CKChallengeLadder.refresh === "function") {
      await window.CKChallengeLadder.refresh();
    }
    await refreshOfficialChrome();
  }

  if (window.CKLiveRefresh) window.CKLiveRefresh.register(refreshChallengeCenter);
  else document.addEventListener("DOMContentLoaded", () => window.CKLiveRefresh && window.CKLiveRefresh.register(refreshChallengeCenter));
})();
