(async function () {
  async function refreshProfileHub({ fresh = false } = {}) {
    const session = (!fresh && window.CK_SESSION) || await window.CKProfile.loadSession();
    if (!session) {
      location.replace("/sign-in");
      return null;
    }
    window.CK_SESSION = session;
    window.CKProfile.applyChip(session);
    return session;
  }

  async function paintSavedSetup(profile) {
    const box = document.querySelector("[data-testid=profile-setup-saved]");
    if (!box) return;
    const setup = await fetch("/api/account/welcome-setup", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).catch(() => null);
    const cap = await fetch("/api/account/stake-cap", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).catch(() => null);
    const saved = setup && setup.saved;
    const prompt = (profile && profile.aiPrompt) || (saved && saved.aiPrompt) || "";
    if (!saved && !prompt) { box.hidden = true; return; }
    box.hidden = false;
    const userEl = box.querySelector("[data-testid=profile-saved-username]");
    const coinsEl = box.querySelector("[data-testid=profile-saved-coins]");
    const pctEl = box.querySelector("[data-testid=profile-saved-pct]");
    const promptEl = box.querySelector("[data-testid=profile-saved-prompt]");
    if (userEl) userEl.textContent = (saved && saved.username) || (profile && profile.username) || "";
    if (coinsEl) coinsEl.textContent = saved && saved.coins != null ? `${Number(saved.coins).toLocaleString("en-US")} Play Coins` : "";
    if (pctEl) pctEl.textContent = `${(saved && saved.pct) || (cap && cap.maxStakePct) || ""}%`;
    if (promptEl) promptEl.value = prompt;
  }

  async function bindProfileEditor(session) {
    const form = document.querySelector("[data-profile-form]");
    if (!form || !window.CKProfile || !session) return;
    let avatar = session.avatar || { kind: "preset", id: "crown" };
    const profile = await fetch("/api/account/profile", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).catch(() => null);
    const locked = !profile || profile.displayNameLocked !== false;
    form.displayName.value = (profile && (profile.displayName || profile.name)) || session.name || "";
    if (form.email) form.email.value = (profile && profile.email) || session.email || "";
    if (form.username) form.username.value = (profile && profile.username) || session.username || "";
    await paintSavedSetup(profile);
    form.displayName.readOnly = locked;
    const lockNote = document.querySelector("[data-display-lock-note]");
    if (lockNote) lockNote.hidden = !locked;
    const lockBadge = document.querySelector("[data-display-lock-badge]");
    if (lockBadge) lockBadge.hidden = !locked;
    if (profile && profile.avatar) avatar = profile.avatar;
    window.CKProfile.renderPicker(form.querySelector("[data-avatar-picker]"), avatar, (next) => { avatar = next; }, { compact: true, starter: profile && profile.starter });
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
        status.textContent = res.ok ? "DP saved. It now updates across Court Kingz." : (json.error || "Could not save DP.");
      }
      if (res.ok) await refreshProfileHub({ fresh: true });
    });
  }

  // Same sign-out request and redirect as the rest of the site. The server ends the session, so
  // the page only leaves once that has worked.
  const logOut = document.querySelector("[data-log-out]");
  logOut?.addEventListener("click", async () => {
    const failed = document.querySelector("[data-log-out-status]");
    logOut.disabled = true;
    failed.hidden = true;
    const res = await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => null);
    if (res && res.ok) { location.assign("/"); return; }
    logOut.disabled = false;
    failed.hidden = false;
  });

  const session = await refreshProfileHub();
  await bindProfileEditor(session);
  window.CKProfileHub = { refresh: refreshProfileHub };
  let hooked = false; // once: signed up twice, it loaded everything twice
  const hookLive = () => { if (!hooked && window.CKLiveRefresh) { hooked = true; window.CKLiveRefresh.register(() => refreshProfileHub()); } };
  hookLive();
  document.addEventListener("DOMContentLoaded", hookLive);
})();
