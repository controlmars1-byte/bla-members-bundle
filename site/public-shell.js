/* Public Court Kingz pages: Prop Stats, Ladder Challenge, and Hub without a full sign-in wall. */
(function () {
  const PATH = (location.pathname.replace(/\/+$/, "") || "/");
  const PUBLIC = {
    "/props": "#/?member=court-kings",
    "/dashboard": "#/?member=court-kings",
    "/challenge-center": "#/?member=ladder",
    "/hub": "#/?member=forums",
  };
  const AUTH = PATH === "/sign-in" || PATH === "/signup" || PATH === "/login";
  if (!PUBLIC[PATH] && PATH !== "/settings" && !AUTH) return;
  if (PATH === "/props") {
    location.replace("/dashboard#/?member=court-kings");
    return;
  }

  if (AUTH) {
    document.documentElement.classList.add("ck-ground", "ck-public-page");
    const bootAuth = async () => {
      let signedIn = false;
      try { signedIn = (await fetch("/api/session", { credentials: "same-origin" })).ok; } catch (e) {}
      ensureNav(signedIn);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootAuth);
    else bootAuth();
    return;
  }

  if (PATH === "/settings") {
    fetch("/api/session", { credentials: "same-origin" }).then((res) => {
      location.replace(res.ok ? "/dashboard#/?member=settings" : "/sign-in");
    }).catch(() => location.replace("/sign-in"));
    return;
  }

  if (!location.hash || location.hash === "#") {
    history.replaceState(null, "", PATH + location.search + PUBLIC[PATH]);
  }

  const gate = "/sign-in";
  const memberOnly = /(?:member=settings|member=bankroll|member=slip|member=live-alerts|member=ai-watching|member=daily-props|member=progress)/;

  function ensureNav(signedIn) {
    if (document.getElementById("ck-public-nav")) {
      document.querySelectorAll("[data-public-signed-out]").forEach((el) => { el.hidden = signedIn; });
      document.querySelectorAll("[data-public-signed-in]").forEach((el) => { el.hidden = !signedIn; });
      document.querySelectorAll("[data-public-notify]").forEach((el) => { el.hidden = !signedIn; });
      return;
    }
    const nav = document.createElement("header");
    nav.id = "ck-public-nav";
    nav.className = "ck-public-nav ck-site-nav";
    nav.innerHTML = `
      <a class="ck-public-brand ck-site-brand" href="/">
        <svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true"><circle cx="16" cy="16" r="14.2" fill="#F06423"/><path d="M16 1.8v28.4M1.8 16h28.4" stroke="#1A1208" stroke-width="1.4" fill="none"/></svg>
        COURT KINGZ
      </a>
      <nav aria-label="Primary">
        <a href="/" data-nav="home">HOME</a>
        <a href="/dashboard#/?member=court-kings" data-nav="props">PROPS</a>
        <a href="/challenge-center" data-nav="challenge">CHALLENGE CENTER</a>
        <a href="/hub" data-nav="hub">THE HUB</a>
      </nav>
      <div class="ck-public-actions ck-site-actions">
        <div class="ck-public-bell ck-site-bell" data-public-notify hidden>
          <button type="button" class="ck-site-pill" data-public-notify-toggle aria-label="Notifications">BELL</button>
        </div>
        <a class="ck-public-signin ck-site-pill" href="/sign-in" data-public-signed-out>SIGN IN →</a>
        <button type="button" class="ck-public-signout ck-site-pill" data-public-sign-out data-public-signed-in hidden>SIGN OUT</button>
      </div>`;
    document.body.prepend(nav);
    const hash = location.hash || "";
    const current = PATH === "/challenge-center" ? "challenge" : PATH === "/hub" ? "hub" : PATH === "/dashboard" && /member=court-kings/.test(hash) ? "props" : AUTH ? "" : PATH === "/dashboard" ? "props" : "home";
    nav.querySelector(`[data-nav="${current}"]`)?.classList.add("is-on");
    document.querySelectorAll("[data-public-signed-out]").forEach((el) => { el.hidden = signedIn; });
    document.querySelectorAll("[data-public-signed-in]").forEach((el) => { el.hidden = !signedIn; });
    document.querySelectorAll("[data-public-notify]").forEach((el) => { el.hidden = !signedIn; });
    nav.querySelector("[data-public-sign-out]")?.addEventListener("click", async () => {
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
    nav.querySelector("[data-public-notify-toggle]")?.addEventListener("click", () => {
      location.assign("/dashboard");
    });
  }

  function hideGuestUi() {
    document.documentElement.classList.add("ck-guest");
    document.documentElement.classList.remove("ck-auth-on");
  }

  function showMemberUi() {
    document.documentElement.classList.remove("ck-guest");
    document.documentElement.classList.add("ck-auth-on");
  }

  function scrubGuestPicks() {
    if (!document.documentElement.classList.contains("ck-guest")) return;
    document.querySelectorAll(".rk-legs, .rk-slip-l, .rk-slip ul, .lad-card .lad-sub").forEach((el) => {
      el.setAttribute("hidden", "");
    });
    document.querySelectorAll("[data-testid='ladder-row']").forEach((row) => {
      const sum = row.querySelector(".lad-card-sum");
      if (!sum || sum.dataset.ckPublic === "1") return;
      const day = row.querySelector(".lad-day");
      const status = row.getAttribute("data-status") || "";
      sum.dataset.ckPublic = "1";
      const keep = day ? day.outerHTML : "";
      sum.innerHTML = `${keep}<span class="ck-public-level">${status === "won" ? "Level complete" : status === "lost" ? "Reset" : "Level in play"} · picks unlock after Sign In</span>`;
    });
    document.querySelectorAll(".cks-row, .cks-card, [data-source]").forEach((el) => {
      const text = (el.textContent || "") + " " + (el.getAttribute("data-source") || "");
      if (/AI Watching/i.test(text)) el.setAttribute("hidden", "");
    });
    document.querySelectorAll('[data-testid="ck-welcome-modal"], .ckx-backdrop').forEach((el) => el.remove());
    document.querySelector('[data-act="onboarding-skip"]')?.click();
    document.querySelectorAll("button, a").forEach((el) => {
      if (/Bet Slip/i.test((el.textContent || "").trim())) el.hidden = true;
    });
    document.querySelectorAll(".cks-slip-host, .cks-slip-fab, [data-testid='ck-slip-fab']").forEach((el) => {
      el.hidden = true;
    });
  }

  async function mountLeaderboards() {
    if (PATH !== "/challenge-center") return;
    if (document.getElementById("ck-public-boards")) return;
    const host = document.querySelector(".mb-main") || document.getElementById("root") || document.body;
    const box = document.createElement("section");
    box.id = "ck-public-boards";
    box.className = "ck-public-boards";
    box.setAttribute("data-testid", "public-challenge-leaderboards");
    box.innerHTML = `<p class="ck-public-boards-kicker">LADDER CHALLENGE LEADERBOARDS</p>
      <h2>See what level everyone is on</h2>
      <p class="ck-public-boards-lead">Browse AI Watching and the other leaderboards. Chosen props stay locked until you sign in.</p>
      <div class="ck-public-board-tabs" data-board-tabs></div>
      <div class="ck-public-board-panel" data-board-panel>Loading leaderboards…</div>`;
    host.prepend(box);
    try {
      const res = await fetch("/api/public/challenge", { credentials: "same-origin" });
      const data = await res.json();
      const boards = Array.isArray(data.leaderboards) ? data.leaderboards : [];
      const tabs = box.querySelector("[data-board-tabs]");
      const panel = box.querySelector("[data-board-panel]");
      const render = (id) => {
        const board = boards.find((row) => row.id === id) || boards[0];
        if (!board) {
          panel.textContent = "No leaderboard levels are published yet.";
          return;
        }
        const rows = Array.isArray(board.rows) ? board.rows : [];
        panel.innerHTML = `<p class="ck-public-board-level" data-testid="public-board-level"><b>${board.name}</b> is on level ${board.level}/${board.total}</p>
          <ol>${rows.map((row) => `<li><span>${row.name}</span><b>Level ${row.level}/${row.total || board.total}</b></li>`).join("")}</ol>`;
        tabs.querySelectorAll("button").forEach((btn) => btn.classList.toggle("is-on", btn.dataset.board === board.id));
      };
      tabs.innerHTML = boards.map((board) => `<button type="button" data-board="${board.id}">${board.name}</button>`).join("");
      tabs.querySelectorAll("button").forEach((btn) => btn.addEventListener("click", () => render(btn.dataset.board)));
      render((data.aiWatching && data.aiWatching.id) || (boards[0] && boards[0].id));
    } catch (e) {
      box.querySelector("[data-board-panel]").textContent = "Leaderboards could not load.";
    }
  }

  function watchMemberGates(signedIn) {
    if (signedIn) return;
    document.addEventListener("click", (event) => {
      const link = event.target.closest("a,button");
      if (!link) return;
      const href = link.getAttribute("href") || "";
      const label = (link.textContent || "").trim();
      if (memberOnly.test(href) || /^(Settings|Bankroll|Coins|AI Watching)$/i.test(label) || /open-coins|stake-coins/i.test(link.getAttribute("data-act") || "")) {
        event.preventDefault();
        event.stopPropagation();
        location.assign(gate);
      }
    }, true);
    if (memberOnly.test(location.hash || "")) location.replace(gate);
  }

  async function boot() {
    let signedIn = false;
    try {
      signedIn = (await fetch("/api/session", { credentials: "same-origin" })).ok;
    } catch (e) {}
    if (PATH === "/dashboard" && signedIn) return;
    if (PATH === "/dashboard" && (!location.hash || location.hash === "#")) {
      history.replaceState(null, "", "/dashboard#/?member=court-kings");
    }
    document.documentElement.classList.add("ck-public-page", "ck-ground");
    if (signedIn) showMemberUi();
    else hideGuestUi();
    ensureNav(signedIn);
    watchMemberGates(signedIn);
    const tick = () => {
      ensureNav(signedIn);
      if (!signedIn) scrubGuestPicks();
      mountLeaderboards();
    };
    tick();
    const obs = new MutationObserver(tick);
    obs.observe(document.documentElement, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
