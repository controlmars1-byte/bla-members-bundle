/* Native Court Kingz accounts: sign up, log in, log out, and per-user state sync. */
(function () {
  const STATE_PREFIX = /^(bla\.|npb\.|ck\.)/;
  const SKIP_KEY = /^ck\.board\.(slate|stats)Cache/;
  const LOCAL_SNAP = "ck.accounts.local-snap.v1";
  // Flip to true to restore Sign in with Google / Apple / Email on the shared sign-in card.
  const SHOW_EXTRA_WHOP_SIGNIN_BUTTONS = false;
  let applying = false;
  let saveTimer = 0;
  let session = null;
  const owner = document.documentElement.dataset.ckOwner;
  function owns(id) {
    if (!owner) return true;
    try { return owner === id && localStorage.getItem("account-context-owner") === id; }
    catch { return false; }
  }

  const $ = (sel, root) => (root || document).querySelector(sel);

  function cookieJson(path, method, body, keepalive) {
    return fetch(path, {
      method: method || "GET",
      credentials: "same-origin",
      keepalive: !!keepalive,
      headers: body ? { "content-type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    }).then(async (r) => {
      const json = await r.json().catch(() => ({}));
      return { ok: r.ok, status: r.status, json };
    });
  }

  function collectState() {
    const out = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !STATE_PREFIX.test(key) || SKIP_KEY.test(key) || key === LOCAL_SNAP) continue;
        const val = localStorage.getItem(key);
        if (typeof val === "string") out[key] = val;
      }
    } catch (e) {}
    return out;
  }

  const KEEP_LOCAL_THEME = new Set(["npb.mb.style", "npb.ck.theme", "npb.mb.palette"]);

  function applyState(state, preserveLocalTheme) {
    if (!state || typeof state !== "object") return;
    applying = true;
    try {
      for (const [key, val] of Object.entries(state)) {
        if (!STATE_PREFIX.test(key) || SKIP_KEY.test(key)) continue;
        if (preserveLocalTheme && KEEP_LOCAL_THEME.has(key) && localStorage.getItem(key) !== null) continue;
        localStorage.setItem(key, typeof val === "string" ? val : JSON.stringify(val));
      }
    } catch (e) {}
    applying = false;
  }

  function snapshotLocal() {
    try { sessionStorage.setItem(LOCAL_SNAP, JSON.stringify(collectState())); } catch (e) {}
  }

  function readSnap() {
    try { return JSON.parse(sessionStorage.getItem(LOCAL_SNAP) || "{}") || {}; } catch (e) { return {}; }
  }

  function missingLocalKeys(server, local) {
    const missing = {};
    for (const [k, v] of Object.entries(local || {})) {
      if (!(k in (server || {})) && v !== "" && v !== "[]" && v !== "{}") missing[k] = v;
    }
    return missing;
  }

  async function saveState(keepalive) {
    if (!session || applying || !owns(session.id)) return;
    await cookieJson("/api/account/state", "PUT", { owner:session.id, state: collectState() }, keepalive);
  }

  function scheduleSave(immediateKey) {
    if (!session || applying || !owns(session.id)) return;
    clearTimeout(saveTimer);
    if (immediateKey && KEEP_LOCAL_THEME.has(immediateKey)) {
      saveState(true).catch(() => {});
      return;
    }
    saveTimer = setTimeout(() => { saveState(false).catch(() => {}); }, 400);
  }

  function hookStorage() {
    const proto = Storage.prototype;
    if (proto.__ckAccountsHooked) return;
    const setItem = proto.setItem;
    const removeItem = proto.removeItem;
    proto.setItem = function (key, value) {
      if (owner && this === localStorage && STATE_PREFIX.test(key) && !owns(owner)) return;
      setItem.call(this, key, value);
      if (this === localStorage && STATE_PREFIX.test(key) && !SKIP_KEY.test(key)) scheduleSave(key);
    };
    proto.removeItem = function (key) {
      if (owner && this === localStorage && STATE_PREFIX.test(key) && !owns(owner)) return;
      removeItem.call(this, key);
      if (this === localStorage && STATE_PREFIX.test(key) && !SKIP_KEY.test(key)) scheduleSave(key);
    };
    proto.__ckAccountsHooked = true;
  }

  function landingAuthPage() {
    const path = location.pathname.replace(/\/+$/, "") || "/props";
    return path === "/" || path === "/home" || path === "/landing" || path === "/sign-in" || path === "/signup" || path === "/login" || path === "/reset-password";
  }

  function ensureUi() {
    if ($("#ck-accounts") && $("#ck-accounts").dataset.ready === "1") {
      applyExtraWhopSigninButtons($("#ck-accounts"));
      return $("#ck-accounts");
    }
    const existing = $("#ck-accounts");
    const wrap = existing || document.createElement("div");
    wrap.id = "ck-accounts";
    wrap.className = landingAuthPage() ? "ck-acc ck-acc-inline" : "ck-acc";
    wrap.hidden = !landingAuthPage();
    wrap.dataset.ready = "1";
    if (!wrap.querySelector("[data-testid=account-gate]")) wrap.innerHTML = `
      <div class="ck-acc-card" data-testid="account-gate">
        <div class="ck-acc-main">
          <div class="ck-acc-brand">
            <img src="/brand/ck-logo.png" alt="" width="34" height="35" />
            <div><strong>COURT KINGZ</strong><small>EVERY GAME HAS A KING</small></div>
          </div>
          <h1 data-acc-title>Sign In</h1>
          <p class="ck-acc-lead" data-acc-lead>Paid Whop members sign in with Whop. This site never places bets.</p>
          <a class="ck-acc-whop" href="/auth/whop" data-whop-connect data-testid="account-whop">Sign in with Whop</a>
          <div class="ck-acc-whop-alts" data-testid="whop-methods" hidden>
            <a class="ck-acc-whop-alt" href="/auth/whop">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.7h5.2c-.2 1.2-1.5 3.6-5.2 3.6-3.1 0-5.7-2.6-5.7-5.7S8.9 6.1 12 6.1c1.8 0 3 .7 3.7 1.4l2.5-2.4C16.7 3.7 14.6 2.8 12 2.8 6.9 2.8 2.8 6.9 2.8 12S6.9 21.2 12 21.2c5.3 0 8.8-3.7 8.8-9 0-.6-.1-1.1-.2-1.6H12z"/><path fill="#34A853" d="M3.9 7.4 6.8 9.5C7.6 7.5 9.6 6.1 12 6.1c1.8 0 3 .7 3.7 1.4l2.5-2.4C16.7 3.7 14.6 2.8 12 2.8 8.3 2.8 5.1 4.9 3.9 7.4z"/><path fill="#4A90E2" d="M12 21.2c2.5 0 4.6-.8 6.1-2.3l-3.1-2.4c-.8.6-1.9 1-3 1-2.3 0-4.3-1.6-5-3.7l-3 2.3C5.1 19.1 8.3 21.2 12 21.2z"/><path fill="#FBBC05" d="M7 13.8c-.2-.6-.3-1.2-.3-1.8s.1-1.2.3-1.8L3.9 7.4C3.3 8.8 2.8 10.3 2.8 12s.5 3.2 1.1 4.6L7 13.8z"/></svg>
              Sign in with Google
            </a>
            <a class="ck-acc-whop-alt" href="/auth/whop">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M16.4 12.7c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.4-.2-2.8.9-3.5.9s-1.8-.8-3-.8c-1.5 0-3 .9-3.8 2.3-1.6 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.4 2.9 2.3 1.2 0 1.6-.7 3-.7s1.8.7 3 .7 2-1.1 2.8-2.2c.9-1.3 1.2-2.5 1.2-2.6-.1 0-2.4-.9-2.4-3.9zM14.7 6.3c.6-.8 1.1-1.9.9-3-.9 0-2 .6-2.7 1.4-.6.7-1.1 1.8-.9 2.9 1 .1 2-.5 2.7-1.3z"/></svg>
              Sign in with Apple
            </a>
            <a class="ck-acc-whop-alt" href="/auth/whop">
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M4 7l8 6 8-6"/></svg>
              Sign in with Email
            </a>
          </div>
          <p class="ck-acc-whop-note" hidden>All sign-in options authenticate securely through Whop</p>
          <p class="ck-acc-err" data-acc-err hidden role="alert"></p>
          <p class="ck-acc-checkout" data-acc-checkout hidden>
            <a href="/membership/checkout/monthly" data-whop-checkout="monthly">Open monthly trial checkout</a>
            <a href="/membership/checkout/season" data-whop-checkout="season">Open yearly season pass checkout</a>
          </p>
        </div>
        <aside class="ck-acc-member" data-paid-membership data-testid="paid-membership">
          <p class="ck-acc-member-kicker">Paid membership</p>
          <h2>Join COURT KINGZ membership</h2>
          <p class="ck-acc-member-lead">Paid membership includes:</p>
          <ul class="ck-acc-member-benefits" data-membership-benefits>
            <li class="ck-acc-benefit-picks">2-Leg Alt <span class="ck-acc-picks-word"><small class="ck-acc-hit-rate">90% hit rate</small>Picks</span> by Tiffany AI</li>
            <li>Let AI Prep Your Bets While You Sleep</li>
          </ul>
          <div class="ck-acc-modes" data-control-modes>
            <p class="ck-acc-member-kicker">Choose Your Control Mode</p>
            <article>
              <strong>AI Control</strong>
              <p>Hand control over to COURT KINGZ AI to filter out trap players, pick disciplined two-leg alt-lines, and prep your slips while you simply check updates and track your progress.</p>
            </article>
            <article>
              <strong>Professional Mode (Your Own Control)</strong>
              <p>Keep full manual control — build your own singles, pick your own lines, and research your own stats directly inside the app.</p>
            </article>
          </div>
          <div class="ck-acc-pay-methods" data-testid="whop-pay-methods">
            <span class="ck-acc-whop-methods-label">Pay via Whop with:</span>
            <a class="ck-acc-whop-pill" href="/membership/checkout/monthly" data-whop-checkout="monthly">Apple Pay</a>
            <a class="ck-acc-whop-pill" href="/membership/checkout/monthly" data-whop-checkout="monthly">Google Pay</a>
            <a class="ck-acc-whop-pill" href="/membership/checkout/monthly" data-whop-checkout="monthly">Card</a>
          </div>
          <p class="ck-acc-member-note">Checkout opens on Whop. Virtual coins have no cash value. After you join, sign in with Whop.</p>
        </aside>
      </div>`;
    if (!existing) document.body.appendChild(wrap);

    const sync = document.createElement("div");
    sync.id = "ck-accounts-sync";
    sync.className = "ck-acc-sync";
    sync.hidden = true;
    sync.innerHTML = `<p>This device has unsaved bets or settings. Add them to your account without replacing what is already saved?</p>
      <button type="button" class="is-primary" data-sync-yes>Add to my account</button>
      <button type="button" class="is-ghost" data-sync-no>Keep account data</button>`;
    document.body.appendChild(sync);
    applyExtraWhopSigninButtons(wrap);
    return wrap;
  }

  function applyExtraWhopSigninButtons(root) {
    const show = SHOW_EXTRA_WHOP_SIGNIN_BUTTONS;
    document.documentElement.classList.toggle("ck-show-extra-whop-signin", show);
    (root || document).querySelectorAll("[data-testid=whop-methods], .ck-acc-whop-note").forEach((el) => {
      el.hidden = !show;
    });
  }

  function setMode() {
    const wrap = ensureUi();
    wrap.dataset.mode = "whop";
    const title = $("[data-acc-title]", wrap);
    if (title) title.textContent = "Sign In";
    const lead = $("[data-acc-lead]", wrap);
    if (lead) lead.textContent = "Paid Whop members sign in with Whop. This site never places bets.";
    const err = $("[data-acc-err]", wrap);
    if (err) err.hidden = true;
  }

  function authQueryMessage() {
    try {
      const params = new URLSearchParams(location.search || "");
      if (params.get("reason") === "membership") {
        return "Your Court Kingz Whop membership is cancelled or expired. Renew on Whop, then sign in with Whop.";
      }
      if (params.get("reason") === "whop") {
        return "Whop could not reconnect this account. Tap Sign in with Whop to try again.";
      }
      if (params.get("receipt_id")) {
        return "Whop checkout is complete. Sign in with Whop to open your dashboard.";
      }
    } catch (e) {}
    return "";
  }

  function showAuthBanner(msg) {
    const banner = document.querySelector("[data-auth-banner]");
    if (!banner) return;
    banner.hidden = !msg;
    banner.textContent = msg || "";
  }

  function showError(msg, membershipRequired) {
    const err = $("[data-acc-err]");
    if (!err) return;
    err.hidden = !msg;
    err.textContent = msg || "";
    const checkout = $("[data-acc-checkout]");
    if (checkout) checkout.hidden = !membershipRequired;
  }

  function showGate(on) {
    const wrap = ensureUi();
    const inline = landingAuthPage();
    wrap.hidden = !on;
    document.documentElement.classList.toggle("ck-accounts-gate", on && !inline);
    if (on) {
      setMode();
      const msg = authQueryMessage();
      if (msg) {
        showAuthBanner(msg);
        showError(msg, paramsNeedCheckout());
      }
    }
  }

  function paramsNeedCheckout() {
    try { return new URLSearchParams(location.search || "").get("reason") === "membership"; } catch (e) { return false; }
  }

  async function afterAuth() {
    const local = readSnap();
    const got = await cookieJson("/api/account/state");
    if (owner && (!got.ok || !owns(got.json.owner) || session?.id !== got.json.owner)) return;
    const server = got.ok ? got.json.state || {} : {};
    applyState(server, true);
    const missing = owner ? {} : missingLocalKeys(server, local);
    if (Object.keys(missing).length) {
      const bar = $("#ck-accounts-sync");
      bar.hidden = false;
      bar.querySelector("[data-sync-yes]").onclick = async () => {
        const merged = await cookieJson("/api/account/sync", "POST", { local: missing, mergeMissing: true });
        if (merged.ok) applyState(merged.json.state || {});
        bar.hidden = true;
        try { sessionStorage.removeItem(LOCAL_SNAP); } catch (e) {}
        location.reload();
      };
      bar.querySelector("[data-sync-no]").onclick = () => {
        bar.hidden = true;
        try { sessionStorage.removeItem(LOCAL_SNAP); } catch (e) {}
      };
    } else {
      try { sessionStorage.removeItem(LOCAL_SNAP); } catch (e) {}
    }
    hookStorage();
    if (!owner) scheduleSave();
  }

  function watchScope(initial) {
    const key = data => JSON.stringify([data?.id, data?.premiumSignals]);
    const identity = key(initial);
    let generation = 0;
    function suspend() {
      generation++;
      clearTimeout(saveTimer);
      session = null;
      document.documentElement.style.visibility = "hidden";
    }
    async function check() {
      suspend();
      if (document.hidden) return;
      const ticket = generation;
      const response = await cookieJson("/api/session?scope=1").catch(() => null);
      if (ticket !== generation) return;
      if (!response || (!response.ok && response.status !== 401) ||
          identity !== key(response.ok ? response.json : null)) {
        try { sessionStorage.removeItem(LOCAL_SNAP); sessionStorage.removeItem("ck.board.slateCache.v1"); } catch {}
        location.reload();
        return;
      }
      session = initial;
      document.documentElement.style.visibility = "";
    }
    // Recheck a foreground subscription at expiry, independently of the board poll.
    if (owner && initial?.premiumSignals) {
      if (initial.accessRemainingMs>0 && initial.accessRemainingMs<2147483647)
        window.setTimeout(check,initial.accessRemainingMs);
      let busy = false;
      window.setInterval(async () => {
        if (document.hidden || !session || busy) return;
        busy = true;
        const ticket = generation;
        const r = await cookieJson("/api/session?scope=1").catch(()=>null);
        busy = false;
        if (ticket===generation && (!r?.ok || identity !== key(r.json))) check();
      },60000);
    }
    window.addEventListener("focus", check);
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", e => { if (e.persisted) check(); });
    document.addEventListener("visibilitychange", check);
    window.addEventListener("storage", e => { if (e.key === "account-context-change") check(); });
  }

  function watchLogout() {
    if (window.__ckAccountsLogoutHook) return;
    const orig = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const res = await orig(...args);
      const url = String(args[0] && args[0].url ? args[0].url : args[0] || "");
      if (url.includes("/api/auth/logout") && res.ok) {
        clearTimeout(saveTimer);
        window.ckResetAccountScope?.("guest");
        try { localStorage.setItem("account-context-change", String(Date.now())); } catch {}
        session = null;
        gateHeaderBell(false);
        location.assign("/");
      }
      return res;
    };
    window.__ckAccountsLogoutHook = true;
  }

  function gateHeaderBell(signedIn) {
    document.documentElement.classList.toggle("ck-auth-on", !!signedIn);
  }

  async function boot() {
    if (/\/test-login\/?$/.test(location.pathname)) return;
    gateHeaderBell(false);
    ensureUi();
    if (!owner) snapshotLocal();
    watchLogout();
    const sess = await cookieJson("/api/session");
    const path = location.pathname.replace(/\/+$/, "") || "/props";
    const publicApp = path === "/challenge-center" || path === "/hub" || path === "/props"; // Props is read-only for guests
    const memberApp = path === "/dashboard" || path === "/index.html" || path === "/app";
    if (owner && owner !== (sess.ok ? sess.json.id : "guest")) {
      if (sess.ok || sess.status === 401) location.reload();
      return;
    }
    if (memberApp || publicApp) watchScope(sess.ok ? sess.json : null);
    if (sess.ok) {
      session = sess.json;
      gateHeaderBell(true);
      if (path === "/sign-in" || path === "/login" || path === "/signup" || path === "/reset-password") {
        location.replace("/dashboard");
        return;
      }
      showGate(false);
      await afterAuth();
    } else {
      session = null;
      gateHeaderBell(false);
      if (memberApp) {
        location.replace("/sign-in");
        return;
      }
      showGate(landingAuthPage() || !publicApp);
      if (landingAuthPage() && (path === "/sign-in" || path === "/signup" || path === "/reset-password" || location.hash === "#account")) {
        const account = document.getElementById("account");
        if (account && !document.documentElement.classList.contains("ck-auth-focus")) {
          account.scrollIntoView({ block: "start" });
        } else if (account) {
          window.scrollTo(0, 0);
        }
      }
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
