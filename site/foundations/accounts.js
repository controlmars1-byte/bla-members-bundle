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

  // Items on this device that the account does not have. They stay here, untouched, and are never sent unless the member
  // presses "Add to my account" in Settings. An item the member changes after sign-in is a normal save again.
  let held = {};
  let ownLook = {}; // this device's colour theme where it differs from the account's: stays on each side as it is
  let accountKnown = false;
  let tracking = false;
  const early = new Set(); // changed by the page while the account was still loading
  const fitsAccount = ([k, v]) => k.length <= 180 && v.length <= 65536; // the server's own limits
  window.CKDeviceImport = {
    // { ready, count: can be added, tooBig: can only stay on this device }
    status() {
      const all = Object.entries(held), ok = all.filter(fitsAccount).length;
      return { ready: Boolean(session && accountKnown), count: accountKnown ? ok : 0, tooBig: accountKnown ? all.length - ok : 0 };
    },
    async add() {
      if (!session || !accountKnown) return { ok: false, added: 0 };
      const local = Object.fromEntries(Object.entries(held).filter(fitsAccount));
      if (!Object.keys(local).length) return { ok: true, added: 0 };
      const merged = await cookieJson("/api/account/sync", "POST", { local, mergeMissing: true }).catch(() => ({ ok: false }));
      if (!merged.ok) return { ok: false, added: 0 };
      const saved = Object.keys(local).filter((k) => k in (merged.json.state || {}));
      for (const k of saved) delete held[k];
      if (!Object.keys(held).length) { try { sessionStorage.removeItem(LOCAL_SNAP); } catch (e) {} }
      return { ok: true, added: saved.length };
    },
  };

  // Settings only: a quiet card with the member's own choice. It is shown when something is waiting, and never opens by itself.
  function showDeviceCard() {
    const tabs = document.querySelector("[data-testid=settings-combined-tabs]");
    if (!tabs || tabs.parentElement.querySelector("[data-device-import]")) return;
    const s = window.CKDeviceImport.status();
    if (!s.count && !s.tooBig) return;
    const items = (n) => `${n} saved ${n === 1 ? "item" : "items"}`;
    const card = document.createElement("section");
    card.className = "ckx-set-card"; card.dataset.deviceImport = ""; card.style.marginTop = "14px"; card.setAttribute("aria-labelledby", "ck-device-title");
    card.innerHTML = `<p class="ckx-eyebrow">YOUR ACCOUNT</p><h3 id="ck-device-title">Saved on this device</h3><p data-device-text></p><button type="button" class="ck-acc-device-add">Add to my account</button><p role="status"></p>`;
    const button = card.querySelector("button"), note = card.querySelector("[role=status]");
    const paint = () => {
      const now = window.CKDeviceImport.status();
      button.hidden = !now.count;
      card.querySelector("[data-device-text]").textContent = [
        now.count ? `${items(now.count)} on this device ${now.count === 1 ? "is" : "are"} not in your account. You can add ${now.count === 1 ? "it" : "them"}. Nothing already in your account is replaced.` : "",
        now.tooBig ? `${items(now.tooBig)} ${now.tooBig === 1 ? "is" : "are"} too large for your account and will stay on this device.` : ""].filter(Boolean).join(" ");
    };
    button.onclick = async () => {
      button.disabled = true; note.textContent = "Adding\u2026";
      const r = await window.CKDeviceImport.add();
      button.disabled = false; note.textContent = r.ok ? `${items(r.added)} added to your account.` : "That could not be saved right now. Everything is still on this device.";
      paint();
    };
    paint(); tabs.parentElement.appendChild(card);
  }
  function watchSettings() {
    let queued = false;
    const look = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; showDeviceCard(); }); } };
    new MutationObserver(look).observe(document.body, { childList: true, subtree: true });
    look();
  }

  // Changes this member made while signed in that have not reached the account yet, by name only. If the page closes first,
  // the next page finishes exactly those. Anything else on the device keeps waiting for the member's own choice.
  const UNSAVED = "ck.accounts.unsaved.v1";
  function readUnsaved() {
    try { const u = JSON.parse(sessionStorage.getItem(UNSAVED) || "null"); return u && session && u.user === session.id && Array.isArray(u.keys) ? u.keys : []; } catch (e) { return []; }
  }
  function writeUnsaved(keys) {
    try { if (keys.length) sessionStorage.setItem(UNSAVED, JSON.stringify({ user: session.id, keys })); else sessionStorage.removeItem(UNSAVED); } catch (e) {}
  }
  function noteUnsaved(key) {
    if (!session || applying || typeof key !== "string" || !STATE_PREFIX.test(key) || SKIP_KEY.test(key)) return;
    const keys = readUnsaved(); if (!keys.includes(key)) writeUnsaved([...keys, key]);
  }

  async function saveState(keepalive) {
    if (!session || applying) return;
    const state = collectState();
    for (const kept of [held, ownLook]) for (const [k, v] of Object.entries(kept)) { if (state[k] === v) delete state[k]; else delete kept[k]; }
    const sending = new Map(readUnsaved().map((k) => [k, state[k]]));
    const done = await cookieJson("/api/account/state", "PUT", { state }, keepalive);
    if (done.ok) writeUnsaved(readUnsaved().filter((k) => !sending.has(k) || (localStorage.getItem(k) ?? undefined) !== sending.get(k)));
  }

  function scheduleSave(immediateKey) {
    if (!session || applying || !accountKnown) return;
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
      const was = this === localStorage ? this.getItem(key) : null;
      setItem.call(this, key, value);
      if (this !== localStorage) return;
      if (was !== String(value)) { if (tracking) noteUnsaved(key); else if (!applying) early.add(String(key)); }
      scheduleSave(key);
    };
    proto.removeItem = function (key) {
      removeItem.call(this, key);
      if (this === localStorage) scheduleSave(key);
    };
    proto.__ckAccountsHooked = true;
  }

  function landingAuthPage() {
    const path = location.pathname.replace(/\/+$/, "") || "/";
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
    const got = await cookieJson("/api/account/state").catch(() => ({ ok: false }));
    const server = got.ok ? got.json.state || {} : {};
    const changed = [...new Set([...readUnsaved(), ...[...early].filter((k) => STATE_PREFIX.test(k) && !SKIP_KEY.test(k) && localStorage.getItem(k) !== local[k])])].filter((k) => localStorage.getItem(k) !== null);
    const unfinished = got.ok ? changed : [];
    if (changed.length) writeUnsaved(changed); // kept by name even when the account could not be read this time
    tracking = true;
    if (got.ok) applyState(Object.fromEntries(Object.entries(server).filter(([k]) => !unfinished.includes(k))), true);
    // No pop-up and no upload here. If the account could not be read, everything on the device is left alone.
    held = got.ok ? missingLocalKeys(server, local) : { ...local };
    for (const k of unfinished) delete held[k];
    ownLook = Object.fromEntries(Object.entries(local).filter(([k, v]) => KEEP_LOCAL_THEME.has(k) && k in server && server[k] !== v));
    if (got.ok && !Object.keys(held).length) { try { sessionStorage.removeItem(LOCAL_SNAP); } catch (e) {} }
    for (const k of unfinished) delete ownLook[k];
    accountKnown = got.ok;
    if (unfinished.length) scheduleSave();
    watchSettings();
  }

  function watchLogout() {
    if (window.__ckAccountsLogoutHook) return;
    const orig = window.fetch.bind(window);
    window.fetch = async (...args) => {
      const res = await orig(...args);
      const url = String(args[0] && args[0].url ? args[0].url : args[0] || "");
      if (url.includes("/api/auth/logout") && res.ok) {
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
    snapshotLocal();
    hookStorage();
    watchLogout();
    const sess = await cookieJson("/api/session");
    const path = location.pathname.replace(/\/+$/, "") || "/";
    const publicApp = path === "/challenge-center" || path === "/hub" || path === "/props"; // Props is read-only for guests
    const memberApp = path === "/dashboard" || path === "/index.html" || path === "/app";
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
