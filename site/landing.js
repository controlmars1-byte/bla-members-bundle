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
    const path = (location.pathname.replace(/\/+$/, "") || "/");
    if (signedIn && (path === "/sign-in" || path === "/signup" || path === "/login")) {
      location.replace("/dashboard");
      return;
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

  const preview = window.CKLeaderboardPreview;
  if (preview) {
    preview.bindTabs(document.getElementById("leaderboard"));
    const paintLandingBoards = (live) => {
      preview.paintBoard({
        rocketBodyId: "landing-rocket-lb",
        proBodyId: "landing-pro-lb",
        limit: 5,
        liveRocket: live && (live.ladderLeaders || live.ladder),
        livePro: live && live.progress,
      });
    };
    paintLandingBoards(null);
    fetch("/api/public/leaderboards", { credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => paintLandingBoards(data))
      .catch(() => paintLandingBoards(null));
  }

  document.querySelectorAll("[data-control-mode]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-control-mode]").forEach((other) => {
        const on = other === btn;
        other.classList.toggle("is-on", on);
        other.setAttribute("aria-pressed", on ? "true" : "false");
      });
    });
  });

  const track = document.getElementById("reviews-track");
  const scrollReviews = (dir) => {
    if (!track) return;
    track.scrollBy({ left: dir * Math.max(272, track.clientWidth * 0.8), behavior: "smooth" });
  };
  document.querySelector("[data-reviews-prev]")?.addEventListener("click", () => scrollReviews(-1));
  document.querySelector("[data-reviews-next]")?.addEventListener("click", () => scrollReviews(1));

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
