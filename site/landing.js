(function () {
  const setSignedIn = (on) => {
    document.querySelectorAll("[data-signed-out]").forEach((el) => { el.hidden = on; });
    document.querySelectorAll("[data-signed-in]").forEach((el) => { el.hidden = !on; });
    document.querySelectorAll("[data-notify]").forEach((el) => { el.hidden = !on; });
    document.querySelectorAll("[data-wallet-pill]").forEach((el) => { el.hidden = !on; });
  };

  fetch("/api/session", { credentials: "same-origin" }).then(async (res) => {
    const signedIn = res.ok;
    setSignedIn(signedIn);
    if (signedIn && window.CKProfile) {
      const session = await res.json().catch(() => null);
      if (session) window.CKProfile.applyChip(session);
    }
    if (signedIn && /^#\//.test(location.hash || "")) {
      location.replace("/dashboard" + location.search + location.hash);
    }
  }).catch(() => setSignedIn(false));

  document.querySelectorAll("[data-sign-out]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        await fetch("/api/auth/logout", {
          method: "POST",
          credentials: "same-origin",
          headers: { "content-type": "application/json" },
          body: "{}",
        });
      } catch (e) {}
      location.assign("/");
    });
  });
})();
