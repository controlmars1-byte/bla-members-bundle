/* Challenge Center live refresh adapter. */
(function () {
  async function refreshOfficialChrome() {
    try {
      const res = await fetch("/api/ladder/official", { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) return;
      const official = await res.json();
      const verifiedL7 = window.CKLadderHud && typeof window.CKLadderHud.verifiedDaySix === "function"
        ? Boolean(window.CKLadderHud.verifiedDaySix(official))
        : false;
      const level = verifiedL7 ? 7 : (Number(official.level) || 0);
      if (!level) return;
      const levelText = document.getElementById("ui-level-text");
      if (levelText && !window.CKLadderAnimating) levelText.textContent = `Level ${level} / 10`;
      const copy = document.querySelector("[data-ladder-panels] .text-emerald-300");
      if (copy && /Official Rocket Ladder is on Level/.test(copy.textContent || "")) {
        copy.textContent = `Official Rocket Ladder is on Level ${level}. Picks below are the published Ai_Tiffany ladder cards.`;
      }
    } catch (e) {}
  }

  let coinRefresh = 0;
  async function refreshAccountCoins() {
    const pill = document.querySelector("[data-ladder-total-coins]");
    const el = document.getElementById("header-balance");
    if (!pill || !el) return;
    const current = ++coinRefresh;
    let bankroll;
    try {
      const session = await fetch("/api/session", { credentials: "same-origin", cache: "no-store" });
      if (session.ok) {
        const roles = (await session.json()).roles;
        if (Array.isArray(roles) && (roles.includes("member") || roles.includes("admin"))) {
          const personal = await fetch("/api/ladder/personal", { credentials: "same-origin", cache: "no-store" });
          if (personal.ok) bankroll = (await personal.json()).bankroll;
        }
      }
    } catch (e) {}
    if (current !== coinRefresh) return;
    const show = Number.isFinite(bankroll) && bankroll >= 0;
    el.textContent = show ? bankroll.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "—";
    pill.hidden = !show;
  }

  // Balance visibility belongs only to this account lookup, not the shared profile chrome.
  refreshAccountCoins();

  async function refreshChallengeCenter() {
    if (window.CKChallengeLadder && typeof window.CKChallengeLadder.refresh === "function") {
      await window.CKChallengeLadder.refresh();
    }
    await refreshOfficialChrome();
    await refreshAccountCoins();
  }

  if (window.CKLiveRefresh) window.CKLiveRefresh.register(refreshChallengeCenter);
  else document.addEventListener("DOMContentLoaded", () => window.CKLiveRefresh && window.CKLiveRefresh.register(refreshChallengeCenter));
})();
