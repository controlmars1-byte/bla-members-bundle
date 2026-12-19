(async function () {
  async function refreshProfileHub() {
    const session = window.CK_SESSION || await window.CKProfile.loadSession();
    if (!session) {
      location.replace("/sign-in");
      return;
    }
    window.CK_SESSION = session;
    const name = session.name || "Member";
    document.querySelector("[data-hub-name]").textContent = name;
    document.querySelector("[data-hub-meta]").textContent = session.email || session.username || "Court Kingz member";
    window.CKProfile.paintAvatar(document.querySelector("[data-hub-dp]"), session.avatar, name);
    try {
      const home = await fetch("/api/home", { credentials: "same-origin" }).then((r) => r.json());
      const rocket = await fetch("/api/rocket", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null);
      const personal = await fetch("/api/ladder/personal", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null);
      const rec = home && home.record || {};
      const level = personal && personal.level ? personal.level : (rocket && rocket.done != null ? Math.min(10, rocket.done + 1) : 1);
      document.querySelector("[data-hub-level]").textContent = `${level} / 10`;
      const unit = home && home.sizing && home.sizing.unit ? home.sizing.unit : 10;
      const units = rec.pnl != null ? rec.pnl / unit : 0;
      document.querySelector("[data-hub-units]").textContent = `${units.toFixed(2)} U`;
      document.querySelector("[data-hub-strike]").textContent = rec.strike == null ? "—" : rec.strike + "%";
    } catch (e) {}
  }

  await refreshProfileHub();
  window.CKProfileHub = { refresh: refreshProfileHub };
  const hookLive = () => { if (window.CKLiveRefresh) window.CKLiveRefresh.register(() => refreshProfileHub()); };
  hookLive();
  document.addEventListener("DOMContentLoaded", hookLive);
})();
