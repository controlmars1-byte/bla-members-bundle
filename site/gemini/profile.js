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

  // The original cel-shaded player head: same photo source, team colours and ink filter as the Props board used before the painted portraits.
  const TEAM_COLORS = { ATL: "#C8102E", BOS: "#007A33", BKN: "#2A2E38", CHA: "#00788C", CHI: "#CE1141", CLE: "#860038", DAL: "#00538C", DEN: "#0E2240", DET: "#C8102E", GSW: "#1D428A", HOU: "#CE1141", IND: "#002D62", LAC: "#C8102E", LAL: "#552583", MEM: "#5D76A9", MIA: "#98002E", MIL: "#00471B", MIN: "#0C2340", NOP: "#0C2340", NYK: "#F58426", OKC: "#007AC1", ORL: "#0077C0", PHI: "#006BB6", PHX: "#1D1160", POR: "#E03A3E", SAC: "#5A2D81", SAS: "#3E4652", TOR: "#CE1141", UTA: "#002B5C", WAS: "#002B5C" };
  const CARTOON = `<filter id="ck-dp-cartoon" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceGraphic" stdDeviation="0.35" result="blur"></feGaussianBlur>
    <feColorMatrix in="blur" type="saturate" values="1.24" result="sat"></feColorMatrix>
    <feComponentTransfer in="sat" result="cel">
      <feFuncR type="discrete" tableValues="0.04 0.16 0.28 0.40 0.52 0.64 0.76 0.88 1"></feFuncR>
      <feFuncG type="discrete" tableValues="0.04 0.16 0.28 0.40 0.52 0.64 0.76 0.88 1"></feFuncG>
      <feFuncB type="discrete" tableValues="0.04 0.16 0.28 0.40 0.52 0.64 0.76 0.88 1"></feFuncB>
    </feComponentTransfer>
    <feConvolveMatrix in="SourceGraphic" order="3" kernelMatrix="0 -1 0 -1 4 -1 0 -1 0" preserveAlpha="false" result="edges"></feConvolveMatrix>
    <feColorMatrix in="edges" type="luminanceToAlpha" result="edgeAlpha"></feColorMatrix>
    <feComponentTransfer in="edgeAlpha" result="inkMask">
      <feFuncA type="discrete" tableValues="0 0 1 1 1"></feFuncA>
    </feComponentTransfer>
    <feMorphology in="inkMask" operator="dilate" radius="0.55" result="inkThick"></feMorphology>
    <feFlood flood-color="#12141a" flood-opacity="0.78" result="inkColor"></feFlood>
    <feComposite in="inkColor" in2="inkThick" operator="in" result="ink"></feComposite>
    <feComposite in="ink" in2="cel" operator="over" result="inked"></feComposite>
    <feComposite in="inked" in2="SourceGraphic" operator="in"></feComposite>
  </filter>`;
  function ensureCartoon() {
    if (document.getElementById("ck-dp-cartoon") || !document.body) return;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    svg.innerHTML = CARTOON;
    document.body.appendChild(svg);
  }
  function playerHtml(av) {
    if (!/^\d{1,12}$/.test(String(av.id)) || !TEAM_COLORS[av.team]) return "";
    ensureCartoon();
    return `<span class="ck-dp-player" style="--t:${TEAM_COLORS[av.team]}">${presetOf("crown").glyph}<img src="/api/court-kings/headshot?id=${av.id}" alt="" decoding="async" onerror="this.remove()" /></span>`;
  }

  function avatarHtml(avatar, name) {
    const av = avatar && typeof avatar === "object" ? avatar : { kind: "preset", id: "crown" };
    if (av.kind === "player") return playerHtml(av) || presetOf("crown").glyph;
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

  function ensureBall3d() {
    if (window.CKNavBall3D) {
      window.CKNavBall3D.mountAll();
      return;
    }
    if (document.querySelector('script[src^="/gemini/ck-nav-ball3d.js"]')) return;
    const script = document.createElement("script");
    script.type = "module";
    script.src = "/gemini/ck-nav-ball3d.js?v=5";
    document.head.appendChild(script);
  }

  function applyChip(session) {
    let mounted = false;
    document.querySelectorAll("[data-profile-chip]").forEach((chip) => {
      chip.hidden = !session;
      if (!session) return;
      chip.setAttribute("href", "/profile");
      const name = session.name || session.username || "Member";
      const nameEl = chip.querySelector("[data-profile-name]");
      if (nameEl) nameEl.textContent = name;
      // Owner rule: header chip shows a spinning 3D basketball + username only; profile pictures appear on Leaderboard & Profile Card.
      const dp = chip.querySelector("[data-profile-dp]");
      if (dp) {
        dp.classList.add("is-ball3d");
        if (!dp.querySelector("[data-ck-ball3d='profile']")) {
          dp.innerHTML = '<span class="ck-nav-ball3d ck-profile-ball3d" data-ck-ball3d="profile" data-ball-style="classic" data-ball-speed="1.35" aria-hidden="true"></span>';
        }
        mounted = true;
      }
    });
    if (mounted) ensureBall3d();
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
      const own = text === session.username || text === "@" + session.username || text === "Member";
      if (own) el.textContent = name;
      // Nobody else's row ever gets this member's picture.
      if (!own && text !== name) return;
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
    const starter = (opts && opts.starter) || (current && current.kind === "player" ? current : null);
    if (current && current.kind === "preset" && current.id) root.dataset.lastPreset = current.id;
    if (!root.dataset.lastPreset) root.dataset.lastPreset = "crown";
    const uploaded = Boolean(current && current.kind === "upload" && current.dataUrl);
    // Upload is the only way to change a picture: there is no list to pick from.
    root.innerHTML = compact ? `
        <div class="ck-dp-compact" data-dp-compact>
          <div class="ck-dp-preview-row">
            <span class="ck-avatar ck-dp-preview" data-dp-preview>${avatarHtml(current)}</span>
            <div class="ck-dp-actions">
              <label class="ck-upload-pill">Upload photo
                <input type="file" accept="image/png,image/jpeg,image/webp" data-avatar-upload />
              </label>
              <button type="button" class="ck-dp-clear" data-avatar-clear${uploaded ? "" : " hidden"}>Remove photo</button>
            </div>
          </div>
        </div>` : `
        <label class="ck-upload-label">Upload photo
          <input type="file" accept="image/png,image/jpeg,image/webp" data-avatar-upload />
        </label>`;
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
      const next = starter || { kind: "preset", id: lastPresetId(root, current) };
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
      const floating = document.getElementById("ck-float-profile");
      if (floating && headerHasProfile()) floating.remove(); // at once, so the two are never seen together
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
  let hooked = false; // once: signed up twice, it asked for everything twice
  const hookLive = () => {
    if (hooked || !window.CKLiveRefresh) return;
    hooked = true;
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
