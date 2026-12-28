/* Public Court Kingz pages: Prop Stats, Ladder Challenge, and Hub without a full sign-in wall. */
(function () {
  const PATH = (location.pathname.replace(/\/+$/, "") || "/");
  // Flip to true to restore The Hub tab after the Hub view is fixed.
  const CK_HUB_TAB_VISIBLE = false;
  const PUBLIC = {
    "/props": "#/?member=court-kings",
    "/dashboard": "#/?member=court-kings",
    "/challenge-center": "#/?member=ladder",
    "/hub": "#/?member=forums",
  };
  const AUTH = PATH === "/sign-in" || PATH === "/signup" || PATH === "/login";
  const CHALLENGE_HASH = /(?:^|[?#&])member=(ladder|challenges|three-point-made|one-way-middling)(?:&|$)/;
  if ((PATH === "/dashboard" || PATH === "/hub" || PATH === "/app") && CHALLENGE_HASH.test(location.hash || "")) {
    location.replace("/challenge-center");
    return;
  }
  window.addEventListener("hashchange", () => {
    if ((PATH === "/dashboard" || PATH === "/hub" || PATH === "/app") && CHALLENGE_HASH.test(location.hash || "")) {
      location.replace("/challenge-center");
    }
  });
  document.addEventListener("click", (event) => {
    const link = event.target.closest("a,button");
    if (!link) return;
    const href = link.getAttribute("href") || "";
    const label = (link.textContent || "").trim();
    if ((PATH === "/dashboard" || PATH === "/props") && (/member=(ladder|challenges)/.test(href) || /^Challenge Center$/i.test(label))) {
      event.preventDefault();
      event.stopPropagation();
      location.assign("/challenge-center");
    }
  }, true);
  if (!PUBLIC[PATH] && PATH !== "/settings" && !AUTH) return;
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

  function hideHubTabLinks() {
    if (CK_HUB_TAB_VISIBLE) return;
    document.querySelectorAll('a[href="/hub"], a[data-nav="hub"], a[data-ck-hub-tab]').forEach((el) => {
      el.hidden = true;
      el.setAttribute("aria-hidden", "true");
      el.style.setProperty("display", "none", "important");
    });
  }

  function ensureNav(signedIn) {
    hideHubTabLinks();
    if (document.getElementById("ck-public-nav")) {
      document.querySelectorAll("[data-public-signed-out]").forEach((el) => { el.hidden = signedIn; });
      document.querySelectorAll("[data-public-signed-in]").forEach((el) => { el.hidden = !signedIn; });
      document.querySelectorAll("[data-public-notify], .ck-public-bell, .ck-site-bell").forEach((el) => { el.remove(); });
      document.querySelectorAll('#ck-public-nav [data-nav="home"], #ck-public-nav [data-ck-home-tab]').forEach((el) => {
        el.hidden = signedIn;
        if (signedIn) {
          el.setAttribute("aria-hidden", "true");
          el.style.setProperty("display", "none", "important");
        } else {
          el.removeAttribute("aria-hidden");
          el.style.removeProperty("display");
        }
      });
      hideHubTabLinks();
      return;
    }
    const nav = document.createElement("header");
    nav.id = "ck-public-nav";
    nav.className = "ck-public-nav ck-site-nav";
    nav.innerHTML = `
      <a class="ck-public-brand ck-site-brand" href="/">
        <img src="/brand/ck-logo.png" alt="" width="28" height="28" />
        COURT KINGZ
      </a>
      <nav aria-label="Primary">
        <a href="${signedIn ? "/dashboard" : "/props"}#/?member=court-kings" data-nav="props">PROPS</a>
        <a href="/challenge-center" data-nav="challenge">CHALLENGE CENTER</a>
        <a href="/leaderboard" data-nav="leaderboard">LEADERBOARD</a>
        <a href="/bot" data-nav="bot">BOT</a>
        ${CK_HUB_TAB_VISIBLE ? `<a href="/hub" data-nav="hub">THE HUB</a>` : ""}
      </nav>
      <div class="ck-public-actions ck-site-actions">
        <a class="ck-public-signin ck-site-pill" href="/sign-in" data-public-signed-out>SIGN IN</a>
        <a class="ck-profile-chip" href="/profile" data-public-signed-in hidden data-profile-chip>
          <span class="ck-profile-dp" data-profile-dp></span>
          <span class="ck-profile-name" data-profile-name>Member</span>
        </a>
      </div>`;
    document.body.prepend(nav);
    const hash = location.hash || "";
    const current = PATH === "/challenge-center" ? "challenge" : PATH === "/leaderboard" ? "leaderboard" : PATH === "/bot" ? "bot" : PATH === "/hub" ? "hub" : PATH === "/dashboard" && /member=court-kings/.test(hash) ? "props" : AUTH ? "" : PATH === "/dashboard" || PATH === "/props" ? "props" : "home";
    nav.querySelector(`[data-nav="${current}"]`)?.classList.add("is-on");
    document.querySelectorAll("[data-public-signed-out]").forEach((el) => { el.hidden = signedIn; });
    document.querySelectorAll("[data-public-signed-in]").forEach((el) => { el.hidden = !signedIn; });
    document.querySelectorAll("[data-public-notify], .ck-public-bell, .ck-site-bell").forEach((el) => { el.remove(); });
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
  }

  function hideGuestUi() {
    document.documentElement.classList.add("ck-guest");
    document.documentElement.classList.remove("ck-auth-on");
    if (PATH === "/challenge-center") {
      document.documentElement.setAttribute("data-ck-ui-theme", "green-black");
      document.documentElement.setAttribute("data-ck-page-look", "green-black");
      document.querySelectorAll("header .ck-page-brand img").forEach((img) => {
        img.setAttribute("src", "/gemini/design-art/ck-logo-green-2k.webp");
      });
    }
  }

  function showMemberUi() {
    document.documentElement.classList.remove("ck-guest");
    document.documentElement.classList.add("ck-auth-on");
    if (PATH === "/challenge-center") {
      document.documentElement.setAttribute("data-ck-ui-theme", "red-black");
      document.documentElement.setAttribute("data-ck-page-look", "red-black");
      document.querySelectorAll("header .ck-page-brand img").forEach((img) => {
        img.setAttribute("src", "/gemini/design-art/ck-logo-red-2k.webp");
      });
    }
  }

  function hideGuestNode(el) {
    if (!el) return;
    el.setAttribute("hidden", "");
    el.style.setProperty("display", "none", "important");
  }

  function scrubGuestPicks() {
    if (!document.documentElement.classList.contains("ck-guest")) return;
    document.querySelectorAll(".ck-prog3d, [data-testid='ck-compact-progress'], [aria-label='My Progress']").forEach(hideGuestNode);
    document.querySelectorAll("[data-act='toggle-list'], [data-act='toggle-slip'], [data-testid='ck-board-slip-btn'], [data-view='mylist'], [data-qs='saved'], .cks-dock, .cks-coin-tag, [data-act='open-coins'], [data-act='stake-coins-single'], [data-act='stake-coins-multi']").forEach(hideGuestNode);
    document.querySelectorAll(".cks-quickstart, .cks-nav-list").forEach(hideGuestNode);
    document.querySelectorAll("[data-testid='live-alerts'], [data-testid='live-alerts-feed'], [data-box='ai-watching'], [data-view='live-alerts'], [data-view='ai-watching']").forEach(hideGuestNode);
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
    document.querySelectorAll(".cks-row, .cks-card, [data-source], .lad-card, .rt-card, [data-testid='live-alert']").forEach((el) => {
      const text = (el.textContent || "") + " " + (el.getAttribute("data-source") || "");
      if (/AI Watching/i.test(text)) hideGuestNode(el);
    });
    document.querySelectorAll("[data-testid='challenge-nested-tabs'] button, [data-testid='props-switch'] button, [data-testid='settings-bot-ai'], [data-testid='settings-bot-ai-tabs']").forEach((el) => {
      if (/AI Watching/i.test(el.textContent || "")) hideGuestNode(el);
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
      <p class="ck-public-boards-lead">Browse the public Ladder Challenge leaderboards. Chosen props stay locked until you sign in.</p>
      <div class="ck-public-board-tabs" data-board-tabs></div>
      <div class="ck-public-board-panel" data-board-panel>Loading leaderboards…</div>`;
    host.prepend(box);
    try {
      const res = await fetch("/api/public/challenge", { credentials: "same-origin" });
      const data = await res.json();
      const boards = (Array.isArray(data.leaderboards) ? data.leaderboards : []).filter((row) => row && row.id !== "ai-watching" && !/AI Watching/i.test(row.name || ""));
      const tabs = box.querySelector("[data-board-tabs]");
      const panel = box.querySelector("[data-board-panel]");
      const render = (id) => {
        const board = boards.find((row) => row.id === id) || boards[0];
        if (!board) {
          panel.textContent = "No leaderboard levels are published yet.";
          return;
        }
        const rows = Array.isArray(board.rows) ? board.rows.filter((row) => !/AI Watching/i.test(row.name || "")) : [];
        panel.innerHTML = `<p class="ck-public-board-level" data-testid="public-board-level"><b>${board.name}</b> is on level ${board.level}/${board.total}</p>
          <ol>${rows.map((row) => `<li><span>${row.name}</span><b>Level ${row.level}/${row.total || board.total}</b></li>`).join("")}</ol>`;
        tabs.querySelectorAll("button").forEach((btn) => btn.classList.toggle("is-on", btn.dataset.board === board.id));
      };
      tabs.innerHTML = boards.map((board) => `<button type="button" data-board="${board.id}">${board.name}</button>`).join("");
      tabs.querySelectorAll("button").forEach((btn) => btn.addEventListener("click", () => render(btn.dataset.board)));
      render((boards[0] && boards[0].id) || "ladder");
    } catch (e) {
      box.querySelector("[data-board-panel]").textContent = "Leaderboards could not load.";
    }
  }

  function showMembershipLock(feature) {
    if (document.getElementById("ck-member-lock")) return;
    const box = document.createElement("div");
    box.id = "ck-member-lock";
    box.className = "ck-member-lock";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("data-testid", "membership-lock");
    box.innerHTML = `<div class="ck-member-lock-card">
      <p class="ck-member-lock-kicker">Paid membership</p>
      <h2>Unlock ${String(feature || "members features").replace(/[<>&]/g, "")}</h2>
      <p>Coins, bets, Add to Slip, betting, and research stay locked until you join Court Kingz on Whop. Public props and the ladder board stay open.</p>
      <ul>
        <li>AI's picks</li>
        <li>Access to the ladder challenge</li>
        <li>Coins</li>
      </ul>
      <p class="ck-member-lock-offer">24-Hour Free Trial: Free, 24 hours, no card required — limited to 1 day of AI's prop alert. Monthly: US$9.99/mo, card required, charged today (Limited-time offer — first 100 clients only). Promotion price: monthly goes back to US$19.95/mo when the offer ends. Renews monthly until cancelled. Yearly Season Pass: US$149/yr, card required, US$0.00 due today — 7 days worth of AI Watching bets. After 7 days, trial expires and card is charged US$149/yr unless cancelled.</p>
      <a class="ck-member-lock-cta is-trial" href="/membership/checkout/trial-24h">Start 24-hour free trial · Free</a>
      <a class="ck-member-lock-cta" href="/membership/checkout/monthly">Join monthly · US$9.99 / month (limited time)</a>
      <a class="ck-member-lock-cta is-season" href="/membership/checkout/season">Join yearly season pass · US$149/year</a>
      <a class="ck-member-lock-signin" href="/sign-in">Already a paid member? Sign in</a>
      <button type="button" class="ck-member-lock-close" data-lock-close>Keep browsing</button>
    </div>`;
    document.body.appendChild(box);
    box.addEventListener("click", (event) => {
      if (event.target === box || event.target.closest("[data-lock-close]")) box.remove();
    });
  }

  function watchMemberGates(signedIn) {
    if (signedIn) return;
    document.addEventListener("click", (event) => {
      const link = event.target.closest("a,button");
      if (!link) return;
      const href = link.getAttribute("href") || "";
      const label = (link.textContent || "").trim();
      const act = link.getAttribute("data-act") || "";
      const view = link.getAttribute("data-view") || "";
      const qs = link.getAttribute("data-qs") || "";
      if (memberOnly.test(href) || /^(Settings|Bankroll|Coins|AI Watching)$/i.test(label) || /Add to Slip|In Slip|Save Player|Bet Slip|Saved Players|View saved players|My Universal List/i.test(label) || /open-coins|stake-coins|toggle-list|toggle-slip/i.test(act) || /AI Watching/i.test(label)) {
        event.preventDefault();
        event.stopPropagation();
        showMembershipLock(label || "this members feature");
        return;
      }
      if ((PATH === "/dashboard" || PATH === "/props") && ((act === "set-view" && view && view !== "rankings") || (act === "quick-start" && qs && qs !== "today"))) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
    if (memberOnly.test(location.hash || "")) showMembershipLock("this members page");
    const keepGuestBoardHash = () => {
      if (PATH !== "/dashboard" && PATH !== "/props") return;
      // Guests get the Props page only: any other part of the member app goes back to Props.
      if (PATH === "/props" && !/(?:^|[?#&])member=court-kings(?:&|$)/.test(location.hash || "")) {
        location.replace("#/?member=court-kings");
        return;
      }
      try {
        const hash = location.hash || "";
        const qIdx = hash.indexOf("?");
        if (qIdx < 0) return;
        const params = new URLSearchParams(hash.slice(qIdx + 1));
        const view = params.get("view") || "";
        let changed = false;
        if (view && view !== "scorecard" && view !== "rankings") {
          params.delete("view");
          changed = true;
        }
        if (params.has("qs") || params.has("preset") || params.has("board")) {
          params.delete("qs");
          params.delete("preset");
          params.delete("board");
          changed = true;
        }
        if (changed) history.replaceState(null, "", hash.slice(0, qIdx) + "?" + params.toString());
      } catch (e) {}
    };
    keepGuestBoardHash();
    window.addEventListener("hashchange", keepGuestBoardHash);
  }

  async function boot() {
    hideGuestUi();
    let signedIn = false;
    try {
      const session = await fetch("/api/session", { credentials: "same-origin" });
      signedIn = session.ok;
      const entry = PATH === "/props" && document.querySelector("script[data-props-src]");
      if (entry && signedIn) return location.replace("/dashboard#/?member=court-kings");
      if (entry && session.status === 401) {
        const board = document.createElement("script");
        board.type = "module";
        board.src = entry.dataset.propsSrc;
        entry.replaceWith(board);
      }
    } catch (e) {}
    if (!signedIn && (PATH === "/dashboard" || (PATH === "/hub" && /(?:^|[?#&])member=court-kings(?:&|$)/.test(location.hash || "")))) {
      location.replace("/sign-in");
      return;
    }
    if (PATH === "/dashboard" && (!location.hash || location.hash === "#") && signedIn) {
      history.replaceState(null, "", "/dashboard#/?member=court-kings");
    }
    document.documentElement.classList.add("ck-ground");
    if (signedIn) {
      showMemberUi();
      document.documentElement.classList.add("ck-member-nav");
      document.documentElement.classList.remove("ck-public-page");
      try {
        const rawGuest = localStorage.getItem("ck_guest_free_tokens_v1");
        if (rawGuest) {
          const parsed = JSON.parse(rawGuest);
          const events = Array.isArray(parsed && parsed.events) ? parsed.events.slice(-80) : [];
          if (events.length) {
            localStorage.removeItem("ck_guest_free_tokens_v1");
            fetch("/api/ladder/tokens", {
              method: "POST",
              credentials: "same-origin",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ events }),
            }).catch(() => {});
          }
        }
      } catch (e) {}
    } else {
      document.documentElement.classList.add("ck-public-page");
      hideGuestUi();
    }
    ensureNav(signedIn);
    watchMemberGates(signedIn);
    const tick = () => {
      ensureNav(signedIn);
      if (!signedIn) scrubGuestPicks();
      mountLeaderboards();
    };
    tick();
    let scheduled = 0;
    const obs = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = requestAnimationFrame(() => {
        scheduled = 0;
        tick();
      });
    });
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
