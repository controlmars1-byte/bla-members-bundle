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

  function landingAuthPage() {
    const path = location.pathname.replace(/\/+$/, "") || "/";
    return path === "/" || path === "/home" || path === "/landing" || path === "/sign-in" || path === "/signup" || path === "/login" || path === "/reset-password";
  }

  function ensureUi() {
    if ($("#ck-accounts") && $("#ck-accounts").dataset.ready === "1") return $("#ck-accounts");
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
          <p class="ck-acc-lead" data-acc-lead>Paid Whop members sign in here after checkout. This site never places bets.</p>
          <div class="ck-acc-tabs" role="tablist">
            <button type="button" class="is-on" data-mode="login" data-testid="account-login-tab">Sign In</button>
            <button type="button" data-mode="signup" data-testid="account-signup-tab">Create Account</button>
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
            <label data-signup-only hidden>Email <span>(the email used on Whop)</span>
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
            <p class="ck-acc-forgot-row" data-login-only>
              <button type="button" class="ck-acc-link" data-forgot-open data-testid="account-forgot">Forgot password?</button>
            </p>
            <button class="ck-acc-submit" type="submit" data-testid="account-submit">Sign in</button>
          </form>
          <form data-forgot-form hidden>
            <label>Whop email address
              <input name="resetEmail" type="email" autocomplete="email" required data-testid="account-reset-email" />
            </label>
            <button class="ck-acc-submit" type="submit" data-testid="account-reset-send">Send reset link</button>
            <p class="ck-acc-forgot-row">
              <button type="button" class="ck-acc-link" data-forgot-back>Back to Sign In</button>
            </p>
          </form>
          <p class="ck-acc-msg" data-forgot-ok hidden role="status">If an account matches that email, we've sent a password reset link. Check your inbox and spam folder.</p>
          <form data-create-password-form hidden>
            <label>Username
              <input name="lockedUsername" readonly disabled data-locked-username data-testid="account-locked-username" />
            </label>
            <label>Email
              <input name="lockedEmail" type="email" readonly disabled data-locked-email data-testid="account-locked-email" />
            </label>
            <p class="ck-acc-lock-note">Your username is locked and stays the same.</p>
            <label>New password
              <input name="newPassword" type="password" autocomplete="new-password" minlength="8" required data-testid="account-new-password" />
            </label>
            <label>Confirm password
              <input name="confirmPassword" type="password" autocomplete="new-password" minlength="8" required data-testid="account-confirm-password" />
            </label>
            <button class="ck-acc-submit" type="submit" data-testid="account-create-password">Create Password</button>
          </form>
          <p class="ck-acc-err" data-acc-err hidden role="alert"></p>
          <p class="ck-acc-foot">Passwords are stored as a salted hash. Your saved bets and settings stay with your account.</p>
          <p class="ck-acc-checkout" data-acc-checkout hidden>
            <a href="/membership/checkout/trial-24h" data-whop-checkout="trial-24h">Start 24-hour free trial</a>
            <a href="/membership/checkout/monthly" data-whop-checkout="monthly">Start monthly trial</a>
            <a href="/membership/checkout/season" data-whop-checkout="season">Join yearly season pass</a>
          </p>
        </div>
        <aside class="ck-acc-member" data-paid-membership data-testid="paid-membership">
          <p class="ck-acc-member-kicker">Paid membership</p>
          <h2>Join COURT KINGZ membership</h2>
          <p class="ck-acc-member-lead">Paid membership includes:</p>
          <ul class="ck-acc-member-benefits" data-membership-benefits>
            <li>AI's picks</li>
            <li>Access to the ladder challenge</li>
            <li>Coins</li>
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
          <p class="ck-acc-member-note">Choose one of the three plans above. Checkout opens on Whop. Virtual coins have no cash value. After you join, sign in with the same email.</p>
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
    return wrap;
  }

  function setMode(mode) {
    const wrap = ensureUi();
    wrap.dataset.mode = mode;
    const signup = mode === "signup";
    $("[data-acc-title]", wrap).textContent = signup ? "Create Account" : "Sign In";
    $("[data-acc-lead]", wrap).textContent = signup
      ? "Become a paid Whop member first, then create your Court Kingz account with the same email. This site never places bets."
      : "Paid Whop members sign in here after checkout. This site never places bets.";
    $("[data-testid=account-submit]", wrap).textContent = signup ? "Create account" : "Sign In";
    $("[name=email]", wrap).required = signup;
    wrap.querySelectorAll("[data-signup-only]").forEach((el) => { el.hidden = !signup; });
    wrap.querySelectorAll("[data-login-only]").forEach((el) => { el.hidden = signup; });
    wrap.querySelectorAll("[data-mode]").forEach((btn) => btn.classList.toggle("is-on", btn.dataset.mode === mode));
    const loginForm = $("[data-acc-form]", wrap);
    if (loginForm) loginForm.hidden = false;
    const forgotForm = $("[data-forgot-form]", wrap);
    if (forgotForm) forgotForm.hidden = true;
    const createForm = $("[data-create-password-form]", wrap);
    if (createForm) createForm.hidden = true;
    const forgotOk = $("[data-forgot-ok]", wrap);
    if (forgotOk) forgotOk.hidden = true;
    const tabs = $(".ck-acc-tabs", wrap);
    if (tabs) tabs.hidden = false;
    const login = $("[name=login]", wrap);
    login.required = !signup;
    login.closest("label").hidden = signup;
    $("[name=password]", wrap).autocomplete = signup ? "new-password" : "current-password";
    $("[name=displayName]", wrap).required = signup;
    $("[name=username]", wrap).required = false;
    $("[name=email]", wrap).required = signup;
    $("[data-acc-err]", wrap).hidden = true;
    if (!landingAuthPage()) {
      if (signup) history.replaceState(null, "", "/signup");
      else if (location.pathname.replace(/\/+$/, "") === "/signup") history.replaceState(null, "", "/sign-in");
    }
  }

  function authQueryMessage() {
    try {
      const params = new URLSearchParams(location.search || "");
      if (params.get("reason") === "membership") {
        return "Your Court Kingz Whop membership is cancelled or expired. Renew on Whop, then sign in again with the same email.";
      }
      if (params.get("receipt_id")) {
        return "Whop checkout is complete. Create your Court Kingz account with the same email, then choose a username and password.";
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

  function resetTokenFromUrl() {
    try {
      const params = new URLSearchParams(location.search || "");
      return String(params.get("reset_token") || params.get("token") || "").trim();
    } catch (e) {
      return "";
    }
  }

  function showForgotView() {
    const wrap = ensureUi();
    wrap.dataset.mode = "forgot";
    $("[data-acc-title]", wrap).textContent = "Reset your password";
    $("[data-acc-lead]", wrap).textContent = "Enter the email used on Whop. We will send a Create Password link if an account matches.";
    const tabs = $(".ck-acc-tabs", wrap);
    if (tabs) tabs.hidden = true;
    const loginForm = $("[data-acc-form]", wrap);
    if (loginForm) loginForm.hidden = true;
    const createForm = $("[data-create-password-form]", wrap);
    if (createForm) createForm.hidden = true;
    const forgotForm = $("[data-forgot-form]", wrap);
    if (forgotForm) forgotForm.hidden = false;
    showError("");
  }

  async function showCreatePasswordView(token) {
    const wrap = ensureUi();
    wrap.dataset.mode = "create-password";
    wrap.dataset.resetToken = token;
    $("[data-acc-title]", wrap).textContent = "Create Password";
    $("[data-acc-lead]", wrap).textContent = "Choose a new password for your COURT KINGZ account. Your username stays the same.";
    const tabs = $(".ck-acc-tabs", wrap);
    if (tabs) tabs.hidden = true;
    const loginForm = $("[data-acc-form]", wrap);
    if (loginForm) loginForm.hidden = true;
    const forgotForm = $("[data-forgot-form]", wrap);
    if (forgotForm) forgotForm.hidden = true;
    const forgotOk = $("[data-forgot-ok]", wrap);
    if (forgotOk) forgotOk.hidden = true;
    const createForm = $("[data-create-password-form]", wrap);
    if (createForm) createForm.hidden = false;
    showError("");
    const inspect = await cookieJson("/api/auth/reset-password?token=" + encodeURIComponent(token));
    if (!inspect.ok || !inspect.json.valid) {
      if (createForm) createForm.hidden = true;
      showError("This reset link is invalid or has expired.");
      return;
    }
    const userField = $("[data-locked-username]", wrap);
    const emailField = $("[data-locked-email]", wrap);
    if (userField) userField.value = inspect.json.username || "";
    if (emailField) emailField.value = inspect.json.email || "";
  }

  function showError(msg, membershipRequired) {
    const err = $("[data-acc-err]");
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
      const path = location.pathname.replace(/\/+$/, "") || "/";
      const receipt = (() => { try { return new URLSearchParams(location.search || "").get("receipt_id"); } catch (e) { return null; } })();
      setMode(path === "/signup" || receipt ? "signup" : "login");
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
      const btn = e.target.closest("button[data-mode]");
      if (btn) setMode(btn.dataset.mode);
      if (e.target.closest("[data-forgot-open]")) showForgotView();
      if (e.target.closest("[data-forgot-back]")) setMode("login");
    });
    const forgotForm = $("[data-forgot-form]", wrap);
    if (forgotForm) {
      forgotForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const send = $("[data-testid=account-reset-send]", wrap);
        if (send) send.disabled = true;
        showError("");
        try {
          const res = await cookieJson("/api/auth/forgot-password", "POST", {
            email: String(fd.get("resetEmail") || "").trim(),
          });
          const ok = $("[data-forgot-ok]", wrap);
          if (ok) {
            ok.hidden = false;
            ok.textContent = (res.json && res.json.message) || "If an account matches that email, we've sent a password reset link. Check your inbox and spam folder.";
          }
          if (!res.ok && res.status !== 200) {
            showError(res.json.error || "Could not send a reset link. Try again.");
          }
        } catch (err) {
          showError("Could not reach the server. Try again.");
        }
        if (send) send.disabled = false;
      });
    }
    const createForm = $("[data-create-password-form]", wrap);
    if (createForm) {
      createForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const password = String(fd.get("newPassword") || "");
        const confirmPassword = String(fd.get("confirmPassword") || "");
        const submit = $("[data-testid=account-create-password]", wrap);
        if (password.length < 8) {
          showError("Password must be at least 8 characters.");
          return;
        }
        if (password !== confirmPassword) {
          showError("Passwords do not match.");
          return;
        }
        if (submit) submit.disabled = true;
        showError("");
        try {
          const res = await cookieJson("/api/auth/reset-password", "POST", {
            token: wrap.dataset.resetToken || resetTokenFromUrl(),
            password,
            confirmPassword,
          });
          if (!res.ok) {
            showError(res.json.error || "Could not create that password.");
            if (submit) submit.disabled = false;
            return;
          }
          location.assign("/dashboard");
        } catch (err) {
          showError("Could not reach the server. Try again.");
          if (submit) submit.disabled = false;
        }
      });
    }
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
          showError(res.json.error || (mode === "signup" ? "Could not create that account." : "Could not sign in."), !!res.json.membershipRequired);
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
    const publicApp = path === "/challenge-center" || path === "/hub";
    const memberApp = path === "/dashboard" || path === "/props" || path === "/index.html" || path === "/app";
    const resetToken = resetTokenFromUrl();
    if (sess.ok) {
      session = sess.json;
      gateHeaderBell(true);
      if ((path === "/sign-in" || path === "/login" || path === "/signup" || path === "/reset-password") && !resetToken) {
        location.replace("/dashboard");
        return;
      }
      if (resetToken) {
        showGate(true);
        await showCreatePasswordView(resetToken);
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
      if (resetToken) {
        await showCreatePasswordView(resetToken);
        return;
      }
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
