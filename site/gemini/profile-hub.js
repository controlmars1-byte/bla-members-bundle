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

  async function bindProfileEditor() {
    const form = document.querySelector("[data-profile-form]");
    if (!form || !window.CKProfile) return;
    const session = window.CK_SESSION || await window.CKProfile.loadSession();
    if (!session) return;
    let avatar = session.avatar || { kind: "preset", id: "crown" };
    const profile = await fetch("/api/account/profile", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).catch(() => null);
    const locked = !profile || profile.displayNameLocked !== false;
    form.displayName.value = (profile && (profile.displayName || profile.name)) || session.name || "";
    if (form.email) form.email.value = (profile && profile.email) || session.email || "";
    if (form.username) form.username.value = (profile && profile.username) || session.username || "";
    form.displayName.readOnly = locked;
    const lockNote = document.querySelector("[data-display-lock-note]");
    if (lockNote) lockNote.hidden = !locked;
    const lockBadge = document.querySelector("[data-display-lock-badge]");
    if (lockBadge) lockBadge.hidden = !locked;
    if (profile && profile.avatar) avatar = profile.avatar;
    window.CKProfile.renderPicker(form.querySelector("[data-avatar-picker]"), avatar, (next) => { avatar = next; }, { compact: true });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const status = document.querySelector("[data-profile-status]");
      const payload = { avatar };
      if (!form.displayName.readOnly) payload.displayName = form.displayName.value.trim();
      const res = await fetch("/api/account/profile", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (status) {
        status.hidden = false;
        status.classList.toggle("is-err", !res.ok);
        status.textContent = res.ok ? "DP saved. Your photo or emoji now updates across Court Kingz." : (json.error || "Could not save DP.");
      }
      if (res.ok) await refreshProfileHub();
    });
  }

  await refreshProfileHub();
  await bindProfileEditor();
  window.CKProfileHub = { refresh: refreshProfileHub };
  const hookLive = () => { if (window.CKLiveRefresh) window.CKLiveRefresh.register(() => refreshProfileHub()); };
  hookLive();
  document.addEventListener("DOMContentLoaded", hookLive);
})();
