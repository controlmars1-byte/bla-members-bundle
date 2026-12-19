/* Court Kingz main menu: one-row desktop nav and a mobile hamburger drawer. */
(function () {
  const LINKS = [
    { href: "/", label: "Home", match: (path) => path === "/" || path === "/home" || path === "/landing" },
    { href: "/dashboard#/?member=court-kings", label: "Props", match: (path, hash) => (path === "/dashboard" || path === "/props") && (!hash || hash === "#" || /member=court-kings/.test(hash)) },
    { href: "/challenge-center", label: "Challenge Center", match: (path) => path === "/challenge-center" },
    { href: "/leaderboard", label: "Leaderboard", match: (path) => path === "/leaderboard" },
    { href: "/bot", label: "Bot", match: (path) => path === "/bot" },
    { href: "/hub", label: "The Hub", match: (path) => path === "/hub" },
  ];

  const pathOf = () => (location.pathname.replace(/\/+$/, "") || "/");

  function headers() {
    return [...document.querySelectorAll("header.ck-page-nav, header.ck-main-nav, #ck-public-nav")];
  }

  function barOf(header) {
    return header.querySelector(":scope > .ck-nav-bar") || header;
  }

  function ensureLeaderboard(nav, header) {
    if (!nav) return;
    if ([...nav.querySelectorAll("a")].some((a) => (a.getAttribute("href") || "") === "/leaderboard")) return;
    const hub = [...nav.querySelectorAll("a")].find((a) => /hub/i.test(a.textContent || "") || (a.getAttribute("href") || "") === "/hub");
    const link = document.createElement("a");
    link.href = "/leaderboard";
    const publicNav = header.id === "ck-public-nav";
    link.textContent = publicNav ? "LEADERBOARD" : "Leaderboard";
    if (!publicNav && header.classList.contains("ck-main-nav") && !header.classList.contains("ck-page-nav")) {
      link.className = "hover:text-emerald-300 transition";
    }
    if (hub) nav.insertBefore(link, hub);
    else nav.appendChild(link);
  }

  function ensureBot(nav, header) {
    if (!nav) return;
    if ([...nav.querySelectorAll("a")].some((a) => (a.getAttribute("href") || "") === "/bot")) return;
    const hub = [...nav.querySelectorAll("a")].find((a) => /hub/i.test(a.textContent || "") || (a.getAttribute("href") || "") === "/hub");
    const link = document.createElement("a");
    link.href = "/bot";
    const publicNav = header.id === "ck-public-nav";
    link.textContent = publicNav ? "BOT" : "Bot";
    if (!publicNav && header.classList.contains("ck-main-nav") && !header.classList.contains("ck-page-nav")) {
      link.className = "hover:text-emerald-300 transition";
    }
    if (hub) nav.insertBefore(link, hub);
    else nav.appendChild(link);
  }

  function closeDrawer(header) {
    const drawer = header.querySelector("[data-ck-nav-drawer]");
    const toggle = header.querySelector("[data-ck-nav-toggle]");
    if (drawer) drawer.classList.remove("is-open");
    if (toggle) toggle.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("ck-nav-open");
  }

  function openDrawer(header) {
    headers().forEach((other) => { if (other !== header) closeDrawer(other); });
    const drawer = header.querySelector("[data-ck-nav-drawer]");
    const toggle = header.querySelector("[data-ck-nav-toggle]");
    if (drawer) drawer.classList.add("is-open");
    if (toggle) toggle.setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("ck-nav-open");
  }

  function drawerHtml() {
    const path = pathOf();
    const hash = location.hash || "";
    return LINKS.map((item) => {
      const on = item.match(path, hash) ? " is-on" : "";
      return `<a class="ck-nav-drawer-link${on}" href="${item.href}">${item.label}</a>`;
    }).join("");
  }

  function enhance(header) {
    if (header.dataset.ckNavBound === "1") return;
    header.dataset.ckNavBound = "1";
    const bar = barOf(header);
    const nav = bar.querySelector("nav") || header.querySelector("nav:not([data-ck-nav-drawer])");
    ensureLeaderboard(nav, header);
    ensureBot(nav, header);
    header.classList.add("ck-main-nav");
    header.dataset.ckNavReady = "1";

    let actions = bar.querySelector("[data-nav-actions], .ck-public-actions, .ck-site-actions, .ck-nav-actions");
    if (!actions) {
      actions = document.createElement("div");
      actions.className = "ck-nav-actions";
      const extras = [...bar.children].filter((el) => el !== nav && !el.matches("a.ck-page-brand, a.ck-public-brand, a.ck-site-brand"));
      extras.forEach((el) => actions.appendChild(el));
      bar.appendChild(actions);
    }
    actions.classList.add("ck-nav-actions");

    if (!header.querySelector("[data-ck-nav-toggle]")) {
      const toggle = document.createElement("button");
      toggle.type = "button";
      toggle.className = "ck-nav-toggle";
      toggle.setAttribute("data-ck-nav-toggle", "");
      toggle.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-label", "Open menu");
      toggle.innerHTML = "<span aria-hidden=\"true\">☰</span>";
      actions.appendChild(toggle);
    }

    if (!header.querySelector("[data-ck-nav-drawer]")) {
      const drawer = document.createElement("nav");
      drawer.className = "ck-nav-drawer";
      drawer.setAttribute("data-ck-nav-drawer", "");
      drawer.setAttribute("aria-label", "Mobile");
      drawer.innerHTML = drawerHtml();
      header.appendChild(drawer);
    }

    const toggle = header.querySelector("[data-ck-nav-toggle]");
    const drawer = header.querySelector("[data-ck-nav-drawer]");
    if (!toggle || !drawer) return;
    toggle.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (drawer.classList.contains("is-open")) closeDrawer(header);
      else openDrawer(header);
    });
    drawer.addEventListener("click", (event) => {
      if (event.target.closest("a")) closeDrawer(header);
    });
  }

  function boot() {
    headers().forEach(enhance);
  }

  document.addEventListener("click", (event) => {
    headers().forEach((header) => {
      const drawer = header.querySelector("[data-ck-nav-drawer]");
      if (!drawer || !drawer.classList.contains("is-open")) return;
      if (header.contains(event.target)) return;
      closeDrawer(header);
    });
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") headers().forEach(closeDrawer);
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 900) headers().forEach(closeDrawer);
  });

  let bootTimer = 0;
  function scheduleBoot() {
    if (bootTimer) return;
    bootTimer = setTimeout(() => {
      bootTimer = 0;
      boot();
    }, 120);
  }
  const obs = new MutationObserver(() => scheduleBoot());
  function observeNav() {
    if (document.body) obs.observe(document.body, { childList: true, subtree: true });
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      boot();
      observeNav();
    });
  } else {
    boot();
    observeNav();
  }
})();
