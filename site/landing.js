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

  const copyBtn = document.querySelector("[data-copy-prompt]");
  const promptBox = document.getElementById("ai-bet-prompt");
  if (copyBtn && promptBox) {
    const originalLabel = copyBtn.textContent.trim();
    let resetTimer = 0;
    const setCopied = (ok) => {
      copyBtn.textContent = ok ? "Copied!" : originalLabel;
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        copyBtn.textContent = originalLabel;
      }, 1600);
    };
    copyBtn.addEventListener("click", async () => {
      const text = promptBox.value;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          return;
        }
      } catch (e) {}
      promptBox.focus();
      promptBox.select();
      let copied = false;
      try { copied = document.execCommand("copy"); } catch (e) {}
      setCopied(copied);
    });
  }
})();
