(function () {
  const toggle = document.querySelector("[data-nav-toggle]");
  const menu = document.getElementById("mobile-nav");
  if (toggle && menu) {
    toggle.addEventListener("click", () => {
      const open = menu.classList.toggle("is-open");
      menu.hidden = !open;
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    menu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        menu.classList.remove("is-open");
        menu.hidden = true;
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  const setSignedIn = (on) => {
    document.querySelectorAll("[data-signed-out]").forEach((el) => { el.hidden = on; });
    document.querySelectorAll("[data-signed-in]").forEach((el) => { el.hidden = !on; });
    document.querySelectorAll("[data-notify]").forEach((el) => { el.hidden = !on; });
    document.querySelectorAll("[data-member-only]").forEach((el) => { el.hidden = !on; });
    document.querySelectorAll("[data-guest-only]").forEach((el) => { el.hidden = on; });
  };

  const renderNotes = (items) => {
    const list = document.querySelector("[data-notify-list]");
    const empty = document.querySelector("[data-notify-empty]");
    const badge = document.querySelector("[data-notify-badge]");
    if (!list || !empty || !badge) return;
    const rows = Array.isArray(items) ? items.slice(0, 8) : [];
    const unread = rows.filter((item) => item && item.unread).length;
    list.innerHTML = rows.map((item) => {
      const title = String(item.title || "Alert").replace(/[&<>"']/g, "");
      return `<li class="${item.unread ? "is-unread" : ""}">${title}</li>`;
    }).join("");
    empty.hidden = rows.length > 0;
    badge.hidden = unread < 1;
    badge.textContent = unread > 9 ? "9+" : String(unread);
  };

  const loadNotes = async () => {
    try {
      const res = await fetch("/api/notifications", { credentials: "same-origin" });
      if (!res.ok) {
        setSignedIn(false);
        renderNotes([]);
        return;
      }
      const json = await res.json().catch(() => ({}));
      renderNotes(json.items || []);
    } catch (e) {
      renderNotes([]);
    }
  };

  fetch("/api/session", { credentials: "same-origin" }).then((res) => {
    const signedIn = res.ok;
    setSignedIn(signedIn);
    if (signedIn) loadNotes();
    if (signedIn && /^#\//.test(location.hash || "") && (location.pathname.replace(/\/+$/, "") || "/") === "/") {
      location.replace("/dashboard" + location.search + location.hash);
    }
  }).catch(() => setSignedIn(false));

  document.querySelectorAll("[data-sign-out]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      btn.disabled = true;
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
  });

  const bell = document.querySelector("[data-notify]");
  const bellToggle = document.querySelector("[data-notify-toggle]");
  const bellPop = document.querySelector("[data-notify-pop]");
  if (bell && bellToggle && bellPop) {
    bellToggle.addEventListener("click", () => {
      const open = bellPop.hidden;
      bellPop.hidden = !open;
      bellToggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    document.addEventListener("click", (event) => {
      if (!bell.contains(event.target)) {
        bellPop.hidden = true;
        bellToggle.setAttribute("aria-expanded", "false");
      }
    });
  }
})();
