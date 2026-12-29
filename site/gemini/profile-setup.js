/* First-time compact profile setup modal over the Props dashboard. */
(function () {
  const PATH = (location.pathname.replace(/\/+$/, "") || "/props");
  if (PATH !== "/dashboard" && PATH !== "/props" && PATH !== "/app" && PATH !== "/index.html") return;

  let avatar = { kind: "preset", id: "crown" };
  let saving = false;

  function overlay() {
    return document.getElementById("ck-profile-setup");
  }

  function ensureOverlay() {
    let el = overlay();
    if (el) return el;
    el = document.createElement("div");
    el.id = "ck-profile-setup";
    el.className = "ck-setup-overlay";
    el.hidden = true;
    el.setAttribute("data-testid", "profile-setup-modal");
    el.innerHTML = `
      <form class="ck-setup-card" data-setup-form>
        <p class="ck-setup-kicker">Court Kingz profile</p>
        <h2>Set up your profile</h2>
        <p class="ck-setup-lead">Choose the name other members will see. Upload your own photo now or later.</p>
        <label class="ck-setup-field">Display Name
          <input name="displayName" maxlength="40" required autocomplete="nickname" data-testid="setup-display-name" />
        </label>
        <p class="ck-setup-help">Permanent — once chosen, your display name cannot be changed.</p>
        <div class="ck-setup-field">DP
          <div data-avatar-picker data-testid="setup-avatar-picker"></div>
        </div>
        <button class="ck-setup-save" type="submit" data-testid="setup-save">Save &amp; Continue</button>
        <p class="ck-setup-status" data-setup-status hidden></p>
      </form>`;
    document.body.appendChild(el);
    const form = el.querySelector("[data-setup-form]");
    form.addEventListener("submit", onSave);
    return el;
  }

  function setStatus(msg, isErr) {
    const status = document.querySelector("[data-setup-status]");
    if (!status) return;
    status.hidden = !msg;
    status.textContent = msg || "";
    status.classList.toggle("is-err", Boolean(isErr));
  }

  function paintPicker() {
    if (!window.CKProfile) return;
    window.CKProfile.renderPicker(document.querySelector("#ck-profile-setup [data-avatar-picker]"), avatar, (next) => {
      avatar = next;
    }, { compact: true });
  }

  async function onSave(e) {
    e.preventDefault();
    if (saving) return;
    const form = e.target;
    const displayName = String(form.displayName.value || "").trim();
    if (!displayName) {
      setStatus("Enter a display name.", true);
      return;
    }
    saving = true;
    const btn = form.querySelector("[data-testid=setup-save]");
    if (btn) btn.disabled = true;
    setStatus("");
    try {
      const res = await fetch("/api/account/profile", {
        method: "PUT",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ displayName, avatar, completeSetup: true }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setStatus(json.error || "Could not save profile.", true);
        saving = false;
        if (btn) btn.disabled = false;
        return;
      }
      const session = await window.CKProfile.loadSession();
      window.CK_SESSION = session;
      if (session) window.CKProfile.applyChip(session);
      const el = overlay();
      if (el) el.hidden = true;
      document.documentElement.classList.remove("ck-profile-setup-open");
    } catch (err) {
      setStatus("Could not reach the server. Try again.", true);
      saving = false;
      if (btn) btn.disabled = false;
    }
  }

  async function boot() {
    if (!window.CKProfile) return;
    const session = window.CK_SESSION || await window.CKProfile.loadSession();
    if (!session) return;
    window.CK_SESSION = session;
    const roles = session.roles || [];
    if (roles.includes("admin")) return;
    if (session.profileSetupComplete !== false) return;
    // The post-sign-in welcome overlay is the single first-run setup. Skip this modal while that save is still open.
    try {
      const setup = await fetch("/api/account/welcome-setup", { credentials: "same-origin" }).then((r) => r.ok ? r.json() : null);
      if (setup && setup.done !== true) return;
    } catch (e) {}
    const el = ensureOverlay();
    const form = el.querySelector("[data-setup-form]");
    form.displayName.value = session.name && session.name !== "Member" ? session.name : "";
    avatar = session.avatar || { kind: "preset", id: "crown" };
    paintPicker();
    el.hidden = false;
    document.documentElement.classList.add("ck-profile-setup-open");
    form.displayName.focus();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
