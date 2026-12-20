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
  window.CKProfile.renderPicker(document.querySelector("[data-avatar-picker]"), avatar, (next) => { avatar = next; }, { compact: true });

  const styles = [
    ["g", "Emerald & Gold Glass"],
    ["f", "Arena"],
    ["c", "Pro"],
    ["d", "Glass"],
    ["n", "Neon"],
    ["elite", "Black & Gold"],
  ];
  const current = localStorage.getItem("ck.appearance.black-gold:" + session.id) === "on"
    ? "elite"
    : (localStorage.getItem("npb.mb.style") || "g");
  const grid = document.querySelector("[data-style-grid]");
  grid.innerHTML = styles.map(([id, label]) => `<button type="button" class="ck-style-btn${current === id ? " is-on" : ""}" data-style="${id}">${label}</button>`).join("");
  grid.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-style]");
    if (!btn) return;
    const id = btn.dataset.style;
    grid.querySelectorAll("[data-style]").forEach((el) => el.classList.toggle("is-on", el === btn));
    if (id === "elite") {
      localStorage.setItem("ck.appearance.black-gold:" + session.id, "on");
    } else {
      localStorage.removeItem("ck.appearance.black-gold:" + session.id);
      localStorage.setItem("npb.mb.style", id);
    }
  });

  document.querySelector("[data-account-email]").textContent = session.email || session.username || "Signed in";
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
      if (res.ok) {
        const host = document.querySelector("[data-settings-stake-host] [data-stake-mode-card]");
        if (host) {
          host.querySelectorAll("[data-stake-pct]").forEach((btn) => {
            const on = Number(btn.dataset.stakePct) === Number(json.maxStakePct);
            btn.classList.toggle("is-on", on);
            btn.setAttribute("aria-checked", on ? "true" : "false");
          });
        }
      }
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
    status.textContent = res.ok ? "DP saved. Your photo or emoji now updates across Court Kingz." : (json.error || "Could not save DP.");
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
