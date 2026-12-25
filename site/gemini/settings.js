(async function () {
  const session = window.CK_SESSION || await window.CKProfile.loadSession();
  if (!session) {
    location.replace("/sign-in");
    return;
  }

  const emailEl = document.querySelector("[data-account-email]");
  if (emailEl) emailEl.textContent = session.email || session.username || "Signed in";
  if ((session.roles || []).includes("admin")) {
    const admin = document.querySelector("[data-admin-tools]");
    if (admin) admin.hidden = false;
  }

  document.querySelector("[data-password-form]")?.addEventListener("submit", async (e) => {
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
    if (status) {
      status.hidden = false;
      status.textContent = res.ok ? "Password updated." : (json.error || "Could not update password.");
    }
  });

  document.querySelector("[data-sign-out]")?.addEventListener("click", async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}" });
    location.assign("/");
  });
})();
