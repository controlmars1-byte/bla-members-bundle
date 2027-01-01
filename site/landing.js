(function () {
  const setSignedIn = (on) => {
    document.querySelectorAll("[data-signed-out]").forEach((el) => { el.hidden = on; });
    document.querySelectorAll("[data-signed-in]").forEach((el) => { el.hidden = !on; });
    document.querySelectorAll("[data-notify]").forEach((el) => { el.hidden = !on; });
    document.querySelectorAll("[data-wallet-pill]").forEach((el) => { el.hidden = !on; });
  };

  const AI_PROMPT_GUEST_LOCK = `<div class="ck-acc-prompt mt-4 rounded-2xl bg-slate-950/65 border border-emerald-400/20 p-3" data-ai-prompt-lock>
            <div class="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">Members only</div>
            <p class="mt-2 text-sm text-slate-200 leading-relaxed">Register or sign in to unlock the AI bet-prep prompt.</p>
          </div>`;

  const lockAiBetPrompt = () => {
    const card = document.querySelector('[data-testid="account-ai-prompt"]');
    if (card) card.outerHTML = AI_PROMPT_GUEST_LOCK;
    else document.querySelector("ck-provider-picker")?.remove();
  };

  const gateAiBetPrompt = (signedIn) => {
    if (signedIn) {
      if (document.querySelector("[data-ai-prompt-lock]") && !document.querySelector("ck-provider-picker")) {
        try {
          if (!sessionStorage.getItem("ck-ai-prompt-reload")) {
            sessionStorage.setItem("ck-ai-prompt-reload", "1");
            location.reload();
            return true;
          }
        } catch (e) {}
      } else {
        try { sessionStorage.removeItem("ck-ai-prompt-reload"); } catch (e) {}
      }
      return false;
    }
    lockAiBetPrompt();
    return false;
  };

  fetch("/api/session", { credentials: "same-origin" }).then(async (res) => {
    const signedIn = res.ok;
    setSignedIn(signedIn);
    if (gateAiBetPrompt(signedIn)) return;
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
  }).catch(() => {
    setSignedIn(false);
    gateAiBetPrompt(false);
  });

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
})();
