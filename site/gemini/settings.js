(async function () {
  const session = window.CK_SESSION || await window.CKProfile.loadSession();
  if (!session) {
    location.replace("/sign-in");
    return;
  }

  const emailEl = document.querySelector("[data-account-email]");
  if (emailEl) emailEl.textContent = session.email || session.username || "Signed in";
  const profile = await fetch("/api/account/profile", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null).catch(() => null);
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
  if ((session.roles || []).includes("admin")) {
    const admin = document.querySelector("[data-admin-tools]");
    if (admin) admin.hidden = false;
  }

  document.querySelector("[data-password-form]")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const status = document.querySelector("[data-password-status]");
    const next = String(fd.get("next") || "");
    const confirm = String(fd.get("confirm") || "");
    status.hidden = false;
    if (next.length < 8) {
      status.textContent = "Password must be at least 8 characters.";
      return;
    }
    if (next !== confirm) {
      status.textContent = "New passwords do not match.";
      return;
    }
    const res = await fetch("/api/account/password", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ current: fd.get("current"), next, confirm }),
    });
    const json = await res.json().catch(() => ({}));
    if (status) {
      status.hidden = false;
      status.textContent = res.ok ? "Password updated." : (json.error || "Could not update password.");
    }
  });

  document.querySelector("[data-testid=settings-change-password] [data-sign-out]")?.addEventListener("click", async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}" });
    location.assign("/");
  });
})();
