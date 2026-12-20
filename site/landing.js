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
        limit: 15,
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

  const signinBoards = document.querySelector("[data-signin-leaderboards]");
  if (signinBoards && preview) {
    const esc = (value) => String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
    const setStatus = (kind, text) => {
      const el = signinBoards.querySelector(`[data-signin-lb-status="${kind}"]`);
      if (!el) return;
      el.hidden = !text;
      el.textContent = text || "";
    };
    const rocketMeta = (row) => {
      const tier = preview.TIERS[(Number(row.level) || 1) - 1] || "Rookie";
      const completions = preview.rocketCompletions(row);
      return `Level ${row.level} — ${tier}${completions ? ` · x${completions}` : ""}`;
    };
    const paintList = (listId, rows, kind) => {
      const list = document.getElementById(listId);
      if (!list) return;
      const view = rows.slice(0, 15);
      if (!view.length) {
        list.innerHTML = "";
        setStatus(kind, kind === "pro" ? "No Professional Bettors entries yet." : "No Rocket Ladder entries yet.");
        return;
      }
      setStatus(kind, "");
      list.innerHTML = view.map((row, idx) => {
        const rank = idx + 1;
        const meta = kind === "pro"
          ? `${row.strike == null ? "—" : `${row.strike}%`} strike`
          : rocketMeta(row);
        const score = kind === "pro"
          ? `${Number(row.units || 0).toFixed(1)} U`
          : `${Number(row.coins || 0).toLocaleString("en-US")} coins`;
        return `<li class="ck-acc-board-row${rank <= 3 ? " is-top" : ""}" data-live-row="${kind}">
          <span class="ck-acc-board-rank">#${rank}</span>
          <span class="ck-acc-board-name">${esc(row.name)}</span>
          <span class="ck-acc-board-score">${esc(score)}</span>
          <span class="ck-acc-board-meta">${esc(meta)}</span>
        </li>`;
      }).join("");
    };
    const paintSigninBoards = (live) => {
      if (!live) {
        paintList("signin-rocket-lb", [], "rocket");
        paintList("signin-pro-lb", [], "pro");
        setStatus("rocket", "Rocket Ladder is unavailable.");
        setStatus("pro", "Professional Bettors is unavailable.");
        return;
      }
      paintList("signin-rocket-lb", preview.liveOnly(live.ladderLeaders || live.ladder, "rocket"), "rocket");
      paintList("signin-pro-lb", preview.liveOnly(live.progress, "pro"), "pro");
    };
    fetch("/api/public/leaderboards", { credentials: "same-origin" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => paintSigninBoards(data))
      .catch(() => paintSigninBoards(null));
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
