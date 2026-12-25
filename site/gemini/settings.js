(async function () {
  const session = window.CK_SESSION || await window.CKProfile.loadSession();
  if (!session) {
    location.replace("/sign-in");
    return;
  }
  let avatar = session.avatar || { kind: "preset", id: "crown" };
  const form = document.querySelector("[data-profile-form]");
  const profile = await fetch("/api/account/profile", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).catch(() => null);
  const locked = !profile || profile.displayNameLocked !== false;
  form.displayName.value = (profile && (profile.displayName || profile.name)) || session.name || "";
  if (form.email) form.email.value = (profile && profile.email) || session.email || "";
  if (form.username) form.username.value = (profile && profile.username) || session.username || "";
  form.displayName.readOnly = locked;
  if (locked) form.displayName.setAttribute("readonly", "readonly");
  else form.displayName.removeAttribute("readonly");
  const lockNote = document.querySelector("[data-display-lock-note]");
  if (lockNote) lockNote.hidden = !locked;
  const lockBadge = document.querySelector("[data-display-lock-badge]");
  if (lockBadge) lockBadge.hidden = !locked;
  if (profile && profile.avatar) avatar = profile.avatar;
  window.CKProfile.renderPicker(document.querySelector("[data-avatar-picker]"), avatar, (next) => { avatar = next; }, { compact: true, starter: profile && profile.starter });

  document.querySelector("[data-account-email]").textContent = session.email || session.username || "Signed in";
  const setup = await fetch("/api/account/welcome-setup", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).catch(() => null);
  const saved = setup && setup.saved;
  const prompt = (profile && profile.aiPrompt) || (saved && saved.aiPrompt) || "";
  const userSaved = document.querySelector("[data-testid=settings-saved-username]");
  const coinsSaved = document.querySelector("[data-testid=settings-saved-coins]");
  const pctSaved = document.querySelector("[data-testid=settings-saved-pct]");
  const promptSaved = document.querySelector("[data-testid=settings-saved-prompt]");
  if (userSaved) userSaved.textContent = (saved && saved.username) || (profile && profile.username) || session.username || "";
  if (coinsSaved) coinsSaved.textContent = saved && saved.coins != null ? `${Number(saved.coins).toLocaleString("en-US")} Play Coins` : "";
  if (pctSaved) pctSaved.textContent = saved && saved.pct != null ? `${saved.pct}%` : "";
  if (promptSaved) promptSaved.value = prompt;
  const capForm = document.querySelector("[data-stake-cap-form]");
  if (capForm) {
    fetch("/api/account/stake-cap", { credentials: "same-origin" }).then((r) => r.json()).then((cap) => {
      if (cap && cap.maxStakePct) capForm.maxStakePct.value = String(cap.maxStakePct);
    }).catch(() => {});
    capForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const status = document.querySelector("[data-stake-cap-status]");
      const res = await fetch("/api/account/stake-cap", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ maxStakePct: Number(capForm.maxStakePct.value) }),
      });
      const json = await res.json().catch(() => ({}));
      status.hidden = false;
      status.textContent = res.ok ? `Max stake saved at ${json.maxStakePct}% of port.` : (json.error || "Could not save stake cap.");
    });
  }
  if ((session.roles || []).includes("admin")) document.querySelector("[data-admin-tools]").hidden = false;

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
    status.hidden = false;
    status.classList.toggle("is-err", !res.ok);
    status.textContent = res.ok ? "DP saved. It now updates across Court Kingz." : (json.error || "Could not save DP.");
    if (res.ok) {
      const sessionNext = await window.CKProfile.loadSession();
      window.CK_SESSION = sessionNext;
      if (sessionNext) window.CKProfile.applyChip(sessionNext);
    }
  });

  document.querySelector("[data-password-form]").addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const status = document.querySelector("[data-password-status]");
    const res = await fetch("/api/account/password", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ current: fd.get("current"), next: fd.get("next") }),
    });
    const json = await res.json().catch(() => ({}));
    status.hidden = false;
    status.textContent = res.ok ? "Password updated." : (json.error || "Could not update password.");
  });

  document.querySelector("[data-sign-out]").addEventListener("click", async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}" });
    location.assign("/");
  });
})();
