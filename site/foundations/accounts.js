/* Native Court Kingz accounts: sign up, log in, log out, and per-user state sync. */
(function () {
  const STATE_PREFIX = /^(bla\.|npb\.|ck\.)/;
  const SKIP_KEY = /^ck\.board\.(slate|stats)Cache/;
  const LOCAL_SNAP = "ck.accounts.local-snap.v1";
  let applying = false;
  let saveTimer = 0;
  let session = null;
  let signupAvatar = { kind: "preset", id: "crown" };

  const $ = (sel, root) => (root || document).querySelector(sel);

  function cookieJson(path, method, body) {
    return fetch(path, {
      method: method || "GET",
      credentials: "same-origin",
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

  function applyState(state) {
    if (!state || typeof state !== "object") return;
    applying = true;
    try {
      for (const [key, val] of Object.entries(state)) {
        if (!STATE_PREFIX.test(key) || SKIP_KEY.test(key)) continue;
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

  async function saveState() {
    if (!session || applying) return;
    await cookieJson("/api/account/state", "PUT", { state: collectState() });
  }

  function scheduleSave() {
    if (!session || applying) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveState().catch(() => {}); }, 400);
  }

  function hookStorage() {
    const proto = Storage.prototype;
    if (proto.__ckAccountsHooked) return;
    const setItem = proto.setItem;
    const removeItem = proto.removeItem;
    proto.setItem = function (key, value) {
      setItem.call(this, key, value);
      if (this === localStorage) scheduleSave();
    };
    proto.removeItem = function (key) {
      removeItem.call(this, key);
      if (this === localStorage) scheduleSave();
    };
    proto.__ckAccountsHooked = true;
  }

  function ensureUi() {
    if ($("#ck-accounts")) return $("#ck-accounts");
    const wrap = document.createElement("div");
    wrap.id = "ck-accounts";
    wrap.className = "ck-acc";
    wrap.hidden = true;
    wrap.innerHTML = `
      <div class="ck-acc-shell">
      <div class="ck-acc-modes" data-control-modes>
        <p class="ck-acc-modes-kicker">Choose how you play</p>
        <h2>AI Control or Professional Mode</h2>
        <div class="ck-acc-mode-grid">
          <button type="button" class="ck-acc-mode is-on" data-control-mode="ai" aria-pressed="true">
            <span>AI Control Mode</span>
            <strong>Let AI Take Care of It</strong>
            <em>Hand control to COURT KINGZ AI to filter out trap/low-minute players, pick disciplined two-leg alt-lines, and prep your slips while you simply check updates and track your progress.</em>
          </button>
          <button type="button" class="ck-acc-mode" data-control-mode="pro" aria-pressed="false">
            <span>Professional Mode</span>
            <strong>Your Own Control</strong>
            <em>Keep full manual control — build your own singles, choose your own lines and players, and research your own stats directly inside the app.</em>
          </button>
        </div>
      </div>
      <div class="ck-acc-card" data-testid="account-gate">
        <div class="ck-acc-brand">
          <img src="/brand/ck-logo.png" alt="" width="34" height="35" />
          <div><strong>COURT KINGZ</strong><small>EVERY GAME HAS A KING</small></div>
        </div>
        <h1 data-acc-title>Sign In</h1>
        <p class="ck-acc-lead" data-acc-lead>Sign in to open your Court Kingz dashboard. Free to join. This site never places bets.</p>
        <div class="ck-acc-tabs" role="tablist">
          <button type="button" class="is-on" data-mode="login" data-testid="account-login-tab">Sign In</button>
          <button type="button" data-mode="signup" data-testid="account-signup-tab">Get Started</button>
        </div>
        <form data-acc-form>
          <label data-signup-only hidden>Display name
            <input name="displayName" autocomplete="nickname" maxlength="40" data-testid="account-display-name" />
          </label>
          <div data-signup-only hidden>
            <p class="ck-acc-lead">Choose your Avatar / DP</p>
            <div data-avatar-picker data-testid="account-avatar-picker"></div>
          </div>
          <label>Email or username
            <input name="login" autocomplete="username" data-testid="account-login" required />
          </label>
          <label data-signup-only hidden>Username <span>(optional if you use email)</span>
            <input name="username" autocomplete="username" maxlength="20" data-testid="account-username" />
          </label>
          <label data-signup-only hidden>Email <span>(optional if you use a username)</span>
            <input name="email" type="email" autocomplete="email" data-testid="account-email" />
          </label>
          <label data-signup-only hidden>Max stake % of port
            <select name="maxStakePct" data-testid="account-max-stake">
              <option value="1">1%</option>
              <option value="2" selected>2%</option>
              <option value="4">4%</option>
              <option value="5">5%</option>
            </select>
          </label>
          <label>Password
            <input name="password" type="password" autocomplete="current-password" minlength="8" required data-testid="account-password" />
          </label>
          <button class="ck-acc-submit" type="submit" data-testid="account-submit">Sign in</button>
        </form>
        <p class="ck-acc-err" data-acc-err hidden role="alert"></p>
        <p class="ck-acc-foot">Passwords are stored as a salted hash. Your saved bets and settings stay with your account.</p>
      </div>
      </div>`;
    document.body.appendChild(wrap);

    const sync = document.createElement("div");
    sync.id = "ck-accounts-sync";
    sync.className = "ck-acc-sync";
    sync.hidden = true;
    sync.innerHTML = `<p>This device has unsaved bets or settings. Add them to your account without replacing what is already saved?</p>
      <button type="button" class="is-primary" data-sync-yes>Add to my account</button>
      <button type="button" class="is-ghost" data-sync-no>Keep account data</button>`;
    document.body.appendChild(sync);
    return wrap;
  }

  function setMode(mode) {
    const wrap = ensureUi();
    wrap.dataset.mode = mode;
    const signup = mode === "signup";
    $("[data-acc-title]", wrap).textContent = signup ? "Get Started" : "Sign In";
    $("[data-acc-lead]", wrap).textContent = signup
      ? "Join free to research the Court Kingz props board. Tiffany AI tips are $9.99/month. This site never places bets."
      : "Sign in to open your Court Kingz dashboard. Free to join. This site never places bets.";
    $("[data-testid=account-submit]", wrap).textContent = signup ? "Join Free" : "Sign In";
    wrap.querySelectorAll("[data-signup-only]").forEach((el) => { el.hidden = !signup; });
    wrap.querySelectorAll("[data-mode]").forEach((btn) => btn.classList.toggle("is-on", btn.dataset.mode === mode));
    wrap.querySelectorAll("[data-control-mode]").forEach((btn) => {
      btn.onclick = () => {
        wrap.querySelectorAll("[data-control-mode]").forEach((other) => {
          const on = other === btn;
          other.classList.toggle("is-on", on);
          other.setAttribute("aria-pressed", on ? "true" : "false");
        });
      };
    });
    const login = $("[name=login]", wrap);
    login.required = !signup;
    login.closest("label").hidden = signup;
    $("[name=password]", wrap).autocomplete = signup ? "new-password" : "current-password";
    $("[name=displayName]", wrap).required = signup;
    $("[name=username]", wrap).required = false;
    $("[name=email]", wrap).required = false;
    $("[data-acc-err]", wrap).hidden = true;
    if (signup) history.replaceState(null, "", "/signup");
    else if (location.pathname.replace(/\/+$/, "") === "/signup") history.replaceState(null, "", "/sign-in");
  }

  function showError(msg) {
    const err = $("[data-acc-err]");
    err.hidden = !msg;
    err.textContent = msg || "";
  }

  function showGate(on) {
    const wrap = ensureUi();
    wrap.hidden = !on;
    document.documentElement.classList.toggle("ck-accounts-gate", on);
    if (on) setMode(location.pathname.replace(/\/+$/, "") === "/signup" ? "signup" : "login");
  }

  async function afterAuth() {
    const local = readSnap();
    const got = await cookieJson("/api/account/state");
    const server = got.ok ? got.json.state || {} : {};
    applyState(server);
    const missing = missingLocalKeys(server, local);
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
    scheduleSave();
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
    watchLogout();
    const wrap = $("#ck-accounts");
    wrap.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-mode]");
      if (btn) setMode(btn.dataset.mode);
    });
    $("[data-acc-form]", wrap).addEventListener("submit", async (e) => {
      e.preventDefault();
      const mode = wrap.dataset.mode || "login";
      const fd = new FormData(e.target);
      const password = String(fd.get("password") || "");
      showError("");
      const submit = $("[data-testid=account-submit]", wrap);
      submit.disabled = true;
      try {
        snapshotLocal();
        let res;
        if (mode === "signup") {
          res = await cookieJson("/api/auth/signup", "POST", {
            displayName: String(fd.get("displayName") || "").trim(),
            username: String(fd.get("username") || "").trim(),
            email: String(fd.get("email") || "").trim(),
            password,
            avatar: signupAvatar,
            maxStakePct: Number(fd.get("maxStakePct") || 2),
          });
        } else {
          res = await cookieJson("/api/auth/login", "POST", {
            login: String(fd.get("login") || "").trim(),
            password,
          });
        }
        if (!res.ok) {
          showError(res.json.error || (mode === "signup" ? "Could not create that account." : "Could not sign in."));
          submit.disabled = false;
          return;
        }
        location.assign("/dashboard");
      } catch (err) {
        showError("Could not reach the server. Try again.");
        submit.disabled = false;
      }
    });

    if (window.CKProfile) {
      window.CKProfile.renderPicker(wrap.querySelector("[data-avatar-picker]"), signupAvatar, (next) => { signupAvatar = next; });
    }
    const sess = await cookieJson("/api/session");
    const path = location.pathname.replace(/\/+$/, "") || "/";
    const publicApp = path === "/dashboard" || path === "/props" || path === "/challenge-center" || path === "/hub";
    if (sess.ok) {
      session = sess.json;
      gateHeaderBell(true);
      if (path === "/sign-in" || path === "/login" || path === "/signup") {
        location.replace("/dashboard");
        return;
      }
      showGate(false);
      await afterAuth();
    } else {
      session = null;
      gateHeaderBell(false);
      showGate(!publicApp);
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
