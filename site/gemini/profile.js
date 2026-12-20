/* Universal Court Kingz member identity: display name + Avatar/DP. */
(function () {
  const PRESETS = [
    { id: "crown", label: "Crown", glyph: "👑" },
    { id: "basketball", label: "Basketball", glyph: "🏀" },
    { id: "hoop", label: "Hoop", glyph: "🎯" },
    { id: "king", label: "King", glyph: "🤴" },
    { id: "court", label: "Court", glyph: "🏟️" },
    { id: "flame", label: "Flame", glyph: "🔥" },
    { id: "star", label: "Star", glyph: "⭐" },
    { id: "trophy", label: "Trophy", glyph: "🏆" },
  ];

  function presetOf(id) {
    return PRESETS.find((p) => p.id === id) || PRESETS[0];
  }

  function avatarHtml(avatar, name) {
    const av = avatar && typeof avatar === "object" ? avatar : { kind: "preset", id: "crown" };
    if (av.kind === "upload" && av.dataUrl) {
      return `<img src="${String(av.dataUrl).replace(/"/g, "")}" alt="" />`;
    }
    return presetOf(av.id).glyph;
  }

  function paintAvatar(el, avatar, name) {
    if (!el) return;
    el.innerHTML = avatarHtml(avatar, name);
  }

  async function loadSession() {
    try {
      const res = await fetch("/api/session", { credentials: "same-origin" });
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      return null;
    }
  }

  function applyChip(session) {
    document.querySelectorAll("[data-profile-chip]").forEach((chip) => {
      chip.hidden = !session;
      if (!session) return;
      chip.setAttribute("href", "/profile");
      const name = session.name || session.username || "Member";
      const nameEl = chip.querySelector("[data-profile-name]");
      if (nameEl) nameEl.textContent = name;
      paintAvatar(chip.querySelector("[data-profile-dp]"), session.avatar, name);
    });
    document.querySelectorAll("[data-signed-in]").forEach((el) => { el.hidden = !session; });
    document.querySelectorAll("[data-signed-out]").forEach((el) => { el.hidden = !!session; });
    document.querySelectorAll("[data-notify]").forEach((el) => { el.hidden = !session; });
    document.querySelectorAll("[data-wallet-pill]").forEach((el) => { el.hidden = !session; });
  }

  function headerHasProfile() {
    return Boolean(
      document.querySelector("#ck-public-nav, header.ck-main-nav, header.ck-page-nav, .mb-top, [data-profile-chip]:not(#ck-float-profile)")
    );
  }

  function ensureFloatingChip(session) {
    if (!session || headerHasProfile()) {
      document.getElementById("ck-float-profile")?.remove();
      return;
    }
    let chip = document.getElementById("ck-float-profile");
    if (!chip) {
      chip = document.createElement("a");
      chip.id = "ck-float-profile";
      chip.className = "ck-profile-chip ck-float-profile";
      chip.href = "/profile";
      chip.setAttribute("data-profile-chip", "");
      chip.innerHTML = `<span class="ck-profile-dp" data-profile-dp></span><span class="ck-profile-name" data-profile-name></span>`;
      document.body.appendChild(chip);
    }
    applyChip(session);
  }

  function identityMap(session) {
    const map = new Map();
    if (session) {
      const keys = [session.name, session.username, session.email].filter(Boolean);
      keys.forEach((k) => map.set(String(k).toLowerCase(), session));
    }
    return map;
  }

  function decorateAuthors(session) {
    if (!session) return;
    const name = session.name || "Member";
    document.querySelectorAll(".fm-author, .fm-who, .lc-who, .lb-member b, [data-author-name]").forEach((el) => {
      const text = (el.textContent || "").trim();
      if (!text) return;
      if (text === session.username || text === "@" + session.username || text === "Member") {
        el.textContent = name;
      }
      const host = el.closest(".fm-card, .fm-reply, .lc-msg, .lb-row, li") || el.parentElement;
      if (host && !host.querySelector("[data-ck-author-dp]")) {
        const dp = document.createElement("span");
        dp.className = "ck-avatar";
        dp.setAttribute("data-ck-author-dp", "");
        paintAvatar(dp, session.avatar, name);
        host.insertBefore(dp, host.firstChild);
      }
    });
  }

  function lastPresetId(root, current) {
    if (current && current.kind === "preset" && current.id) return current.id;
    return (root && root.dataset.lastPreset) || "crown";
  }

  function renderPicker(root, current, onChange, opts) {
    if (!root) return;
    const compact = Boolean(opts && opts.compact);
    const selected = current && current.kind === "preset" ? current.id : current && current.kind === "upload" ? "upload" : "crown";
    if (current && current.kind === "preset" && current.id) root.dataset.lastPreset = current.id;
    if (!root.dataset.lastPreset) root.dataset.lastPreset = "crown";
    const preview = current && current.kind === "upload" && current.dataUrl
      ? `<img src="${String(current.dataUrl).replace(/"/g, "")}" alt="" />`
      : presetOf(selected === "upload" ? root.dataset.lastPreset : selected).glyph;
    const grid = `
      <div class="ck-avatar-grid${compact ? " ck-avatar-grid-compact" : ""}" data-avatar-grid>
        ${PRESETS.map((p) => `<button type="button" class="ck-avatar-pick${selected === p.id ? " is-on" : ""}" data-avatar-preset="${p.id}" title="${p.label}" aria-label="${p.label}">${p.glyph}</button>`).join("")}
      </div>`;
    if (compact) {
      root.innerHTML = `
        <div class="ck-dp-compact" data-dp-compact>
          <div class="ck-dp-preview-row">
            <span class="ck-avatar ck-dp-preview" data-dp-preview>${preview}</span>
            <div class="ck-dp-actions">
              <label class="ck-upload-pill">Upload photo
                <input type="file" accept="image/png,image/jpeg,image/webp" data-avatar-upload />
              </label>
              <button type="button" class="ck-dp-clear" data-avatar-clear${selected === "upload" ? "" : " hidden"}>Remove photo</button>
            </div>
          </div>
          ${grid}
        </div>`;
    } else {
      root.innerHTML = `
        ${grid}
        <label class="ck-upload-label">Upload photo
          <input type="file" accept="image/png,image/jpeg,image/webp" data-avatar-upload />
        </label>`;
    }
    root.querySelectorAll("[data-avatar-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = { kind: "preset", id: btn.dataset.avatarPreset };
        renderPicker(root, next, onChange, opts);
        onChange(next);
      });
    });
    root.querySelector("[data-avatar-upload]")?.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const next = { kind: "upload", dataUrl: String(reader.result || "") };
        if (compact) renderPicker(root, next, onChange, opts);
        onChange(next);
      };
      reader.readAsDataURL(file);
    });
    root.querySelector("[data-avatar-clear]")?.addEventListener("click", () => {
      const next = { kind: "preset", id: lastPresetId(root, current) };
      renderPicker(root, next, onChange, opts);
      onChange(next);
    });
  }

  window.CKProfile = { PRESETS, avatarHtml, paintAvatar, loadSession, renderPicker, applyChip };

  async function boot() {
    const session = await loadSession();
    window.CK_SESSION = session;
    applyChip(session);
    ensureFloatingChip(session);
    decorateAuthors(session);
    let decorateTimer = 0;
    const obs = new MutationObserver(() => {
      if (decorateTimer) return;
      decorateTimer = setTimeout(() => {
        decorateTimer = 0;
        ensureFloatingChip(session);
        decorateAuthors(session);
      }, 150);
    });
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
  const hookLive = () => {
    if (!window.CKLiveRefresh) return;
    window.CKLiveRefresh.register(async () => {
      const session = await loadSession();
      window.CK_SESSION = session;
      applyChip(session);
      ensureFloatingChip(session);
    });
  };
  hookLive();
  document.addEventListener("DOMContentLoaded", hookLive);
})();
