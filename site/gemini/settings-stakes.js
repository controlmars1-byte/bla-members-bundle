/* Settings: stake % and betting-mode controls as the first Settings section. */
(function () {
  const PATH = (location.pathname.replace(/\/+$/, "") || "/");
  const DASH = PATH === "/dashboard" || PATH === "/props" || PATH === "/app" || PATH === "/index.html";
  const PAGE = PATH === "/settings";
  if (!DASH && !PAGE) return;

  const MODE_CHOICES = [
    { id: "single", label: "One-leg" },
    { id: "parlay", label: "Multis" },
    { id: "tiffany", label: "Auto mode with AI" },
  ];

  let stakePct = 2;
  let unitMode = "single";
  let botState = { ladderPath: "personal", ladderPct: 1, followTarget: "" };
  let busy = false;
  let loaded = false;
  let loading = false;

  function api(path, method, body) {
    return fetch(path, {
      method: method || "GET",
      credentials: "same-origin",
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    }).then(async (r) => ({ ok: r.ok, status: r.status, json: await r.json().catch(() => ({})) }));
  }

  function cardHtml() {
    return `
      <section class="ck-stake-mode-card ckx-set-card" data-testid="settings-stake-mode" data-stake-mode-card>
        <p class="ckx-eyebrow ck-stake-mode-kicker">Stake &amp; betting mode</p>
        <h3>Choose your stakes</h3>
        <p class="ck-stake-mode-lead">Pick a stake and a betting mode. These choices save to your account and keep the existing bankroll, ladder, and AI slip rules.</p>
        <div class="ck-stake-mode-group">
          <span class="ck-stake-mode-label">Stake</span>
          <div class="ck-stake-mode-row" role="radiogroup" aria-label="Stake percent" data-stake-choices>
            <button type="button" class="ck-stake-mode-btn" role="radio" data-stake-pct="1" data-testid="settings-stake-1">1%</button>
            <button type="button" class="ck-stake-mode-btn" role="radio" data-stake-pct="2" data-testid="settings-stake-2">2%</button>
            <button type="button" class="ck-stake-mode-btn" role="radio" data-stake-pct="3" data-testid="settings-stake-3">3%</button>
            <button type="button" class="ck-stake-mode-btn" role="radio" data-stake-pct="4" data-testid="settings-stake-4">4%</button>
            <button type="button" class="ck-stake-mode-btn" role="radio" data-stake-pct="5" data-testid="settings-stake-5">5%</button>
          </div>
        </div>
        <div class="ck-stake-mode-group">
          <span class="ck-stake-mode-label">Betting mode</span>
          <div class="ck-stake-mode-row" role="radiogroup" aria-label="Betting mode" data-mode-choices>
            <button type="button" class="ck-stake-mode-btn" role="radio" data-unit-mode="single" data-testid="settings-mode-single">One-leg</button>
            <button type="button" class="ck-stake-mode-btn" role="radio" data-unit-mode="parlay" data-testid="settings-mode-parlay">Multis</button>
            <button type="button" class="ck-stake-mode-btn" role="radio" data-unit-mode="tiffany" data-testid="settings-mode-tiffany">Auto mode with AI</button>
          </div>
        </div>
        <p class="ck-stake-mode-status" data-stake-mode-status hidden></p>
      </section>`;
  }

  function setStatus(root, msg, isErr) {
    const status = root.querySelector("[data-stake-mode-status]");
    if (!status) return;
    status.hidden = !msg;
    status.textContent = msg || "";
    status.classList.toggle("is-err", Boolean(isErr));
  }

  function paint(root) {
    root.querySelectorAll("[data-stake-pct]").forEach((btn) => {
      const on = Number(btn.dataset.stakePct) === Number(stakePct);
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-checked", on ? "true" : "false");
    });
    root.querySelectorAll("[data-unit-mode]").forEach((btn) => {
      const on = btn.dataset.unitMode === unitMode;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-checked", on ? "true" : "false");
    });
  }

  async function load(root) {
    if (loading) return;
    loading = true;
    const [cap, hub] = await Promise.all([
      api("/api/account/stake-cap"),
      api("/api/bot-hub"),
    ]);
    if (cap.ok && cap.json && cap.json.maxStakePct) stakePct = Number(cap.json.maxStakePct) || 2;
    const you = hub.ok && hub.json ? hub.json.yourBot : null;
    if (you) {
      unitMode = ["tiffany", "single", "parlay"].includes(you.unitMode) ? you.unitMode : "single";
      botState = {
        ladderPath: you.ladderPath || "personal",
        ladderPct: you.ladderPct === 2 ? 2 : 1,
        followTarget: you.followTarget || "",
      };
    }
    loaded = true;
    loading = false;
    paint(root);
  }

  async function saveStake(root, next) {
    if (busy) return;
    busy = true;
    setStatus(root, "");
    const res = await api("/api/account/stake-cap", "PUT", { maxStakePct: next });
    busy = false;
    if (!res.ok) {
      setStatus(root, res.json.error || "Could not save stake.", true);
      return;
    }
    stakePct = Number(res.json.maxStakePct) || next;
    paint(root);
    setStatus(root, `Stake saved at ${stakePct}%.`);
  }

  async function saveMode(root, next) {
    if (busy) return;
    busy = true;
    setStatus(root, "");
    const res = await api("/api/bot-hub", "POST", {
      ladderPath: botState.ladderPath,
      unitMode: next,
      ladderPct: botState.ladderPct,
      followTarget: botState.followTarget || undefined,
      stakePct: botState.ladderPct,
    });
    busy = false;
    if (!res.ok) {
      setStatus(root, res.json.error || "Could not save betting mode.", true);
      return;
    }
    const you = res.json && res.json.yourBot;
    unitMode = you && you.unitMode ? you.unitMode : next;
    if (you) {
      botState = {
        ladderPath: you.ladderPath || botState.ladderPath,
        ladderPct: you.ladderPct === 2 ? 2 : 1,
        followTarget: you.followTarget || botState.followTarget,
      };
    }
    paint(root);
    const label = (MODE_CHOICES.find((m) => m.id === unitMode) || {}).label || unitMode;
    setStatus(root, `Betting mode saved: ${label}.`);
  }

  function bind(root) {
    if (root.dataset.stakeModeBound === "1") return;
    root.dataset.stakeModeBound = "1";
    root.addEventListener("click", (event) => {
      const stakeBtn = event.target.closest("[data-stake-pct]");
      if (stakeBtn && root.contains(stakeBtn)) {
        saveStake(root, Number(stakeBtn.dataset.stakePct));
        return;
      }
      const modeBtn = event.target.closest("[data-unit-mode]");
      if (modeBtn && root.contains(modeBtn)) saveMode(root, modeBtn.dataset.unitMode);
    });
  }

  function ensureCard(host, before) {
    let card = host.querySelector(":scope > [data-stake-mode-card]") || host.querySelector("[data-stake-mode-card]");
    if (!card) {
      host.insertAdjacentHTML("afterbegin", cardHtml());
      card = host.querySelector("[data-stake-mode-card]");
    } else if (before && card.parentElement === host && card !== host.firstElementChild) {
      host.insertBefore(card, host.firstElementChild);
    } else if (before && card.parentElement !== host) {
      host.insertBefore(card, host.firstElementChild);
    }
    bind(card);
    if (!loaded) load(card).catch(() => { loading = false; setStatus(card, "Could not load stake settings.", true); });
    else paint(card);
    return card;
  }

  function dropDuplicateCards(keep) {
    document.querySelectorAll("[data-stake-mode-card]").forEach((card) => {
      if (card !== keep) card.remove();
    });
  }

  function mountDashboard() {
    const hub = document.querySelector('[data-testid="settings-hub"] .mb-box-b');
    if (!hub) return;
    const imported = document.querySelector('[data-testid="settings-account-cards"] [data-stake-mode-card]');
    if (imported && imported.parentElement !== hub) hub.insertBefore(imported, hub.firstElementChild);
    const card = ensureCard(hub, true);
    dropDuplicateCards(card);
  }

  function mountSettingsPage() {
    const main = document.querySelector("main");
    if (!main) return;
    const card = ensureCard(main, true);
    dropDuplicateCards(card);
  }

  function boot() {
    if (PAGE) mountSettingsPage();
    if (DASH) {
      mountDashboard();
      const obs = new MutationObserver(() => mountDashboard());
      obs.observe(document.documentElement, { childList: true, subtree: true });
      window.addEventListener("hashchange", () => setTimeout(mountDashboard, 40));
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
