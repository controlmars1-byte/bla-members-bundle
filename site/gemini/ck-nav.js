/* Court Kingz main menu: one-row desktop nav and a mobile hamburger drawer. */
(function () {
  // Flip to true to restore The Hub tab after the Hub view is fixed.
  const CK_HUB_TAB_VISIBLE = false;
  const LINKS = [
    { href: "/dashboard#/?member=court-kings", label: "Props", match: (path, hash) => !/view=scorecard/.test(hash || "") && (path === "/dashboard" || path === "/props") && (!hash || hash === "#" || /member=court-kings/.test(hash)) },
    { href: "/dashboard#/?member=court-kings&view=scorecard", label: "Top Prop Results", match: (path, hash) => (path === "/dashboard" || path === "/props") && /view=scorecard/.test(hash || "") },
    { href: "/challenge-center", label: "Challenge Center", match: (path, hash) => path === "/challenge-center" || ((path === "/dashboard" || path === "/index.html") && /member=challenges/.test(hash || "")) },
    { href: "/leaderboard", label: "Leaderboard", match: (path, hash) => path === "/leaderboard" || ((path === "/dashboard" || path === "/index.html") && /member=leaderboard/.test(hash || "")) },
    { href: "/bot", label: "Bot", match: (path) => path === "/bot" },
    { href: "/hub", label: "The Hub", match: (path) => path === "/hub" },
  ];

  const pathOf = () => (location.pathname.replace(/\/+$/, "") || "/props");
  let memberSignedIn = Boolean(window.CK_SESSION);
  let sessionReady = Boolean(window.CK_SESSION);

  function headers() {
    return [...document.querySelectorAll("header.ck-page-nav, header.ck-main-nav, #ck-public-nav")];
  }

  function barOf(header) {
    return header.querySelector(":scope > .ck-nav-bar") || header;
  }

  function isHomeNavLink(link) {
    if (!link || link.tagName !== "A") return false;
    if (link.matches("a.ck-page-brand, a.ck-public-brand, a.ck-site-brand, a.ck-brand-word")) return false;
    const href = (link.getAttribute("href") || "").trim();
    const path = (href.split("#")[0].split("?")[0].replace(/\/+$/, "") || "/");
    const homeHref = path === "/" || path === "/home" || path === "/landing" || path === "/landing.html";
    if (!homeHref) return false;
    const label = (link.textContent || "").replace(/\s+/g, " ").trim();
    return link.getAttribute("data-nav") === "home" || link.hasAttribute("data-ck-home-tab") || /^home$/i.test(label);
  }

  function isHubNavLink(link) {
    if (!link || link.tagName !== "A") return false;
    const href = (link.getAttribute("href") || "").trim();
    const path = (href.split("#")[0].split("?")[0].replace(/\/+$/, "") || "/");
    const label = (link.textContent || "").replace(/\s+/g, " ").trim();
    return path === "/hub" || link.getAttribute("data-nav") === "hub" || link.hasAttribute("data-ck-hub-tab") || /^(the hub|hub)$/i.test(label);
  }

  function setHubLinkVisible(link, visible) {
    link.setAttribute("data-ck-hub-tab", "");
    link.hidden = !visible;
    if (visible) {
      link.removeAttribute("aria-hidden");
      link.style.removeProperty("display");
    } else {
      link.setAttribute("aria-hidden", "true");
      link.style.setProperty("display", "none", "important");
    }
  }

  function syncHubTabs() {
    document.querySelectorAll("a").forEach((link) => {
      if (!isHubNavLink(link)) return;
      setHubLinkVisible(link, CK_HUB_TAB_VISIBLE);
    });
  }

  // Signed-out visitors read Props at /props; the member app at /dashboard needs sign-in.
  const guestHref = (href) => (sessionReady ? String(href || "").replace(/^\/dashboard(?=#\/\?member=court-kings)/, "/props") : href);

  function visibleLinks() {
    const links = memberSignedIn ? LINKS : LINKS.map((item) => ({ ...item, href: guestHref(item.href) }));
    return CK_HUB_TAB_VISIBLE ? links : links.filter((item) => item.href !== "/hub");
  }

  function setHomeLinkVisible(link, visible) {
    link.setAttribute("data-ck-home-tab", "");
    link.hidden = !visible;
    if (visible) {
      link.removeAttribute("aria-hidden");
      link.style.removeProperty("display");
    } else {
      link.setAttribute("aria-hidden", "true");
      link.style.setProperty("display", "none", "important");
    }
  }

  function syncSettingsTabs() {
    document.querySelectorAll("[data-ck-member-settings-tab]").forEach((link) => {
      link.hidden = !memberSignedIn;
      if (memberSignedIn) {
        link.removeAttribute("aria-hidden");
        link.style.removeProperty("display");
      } else {
        link.setAttribute("aria-hidden", "true");
        link.style.setProperty("display", "none", "important");
      }
    });
  }

  function syncHomeTabs() {
    document.documentElement.classList.toggle("ck-member-signed-in", memberSignedIn);
    headers().forEach((header) => {
      header.querySelectorAll("nav a").forEach((link) => {
        const rawHref = link.getAttribute("href") || "";
        if (!memberSignedIn) {
          const g = guestHref(rawHref);
          if (g !== rawHref) link.setAttribute("href", g);
        } else if (/^\/props(?=#\/\?member=court-kings)/.test(rawHref)) {
          link.setAttribute("href", rawHref.replace(/^\/props/, "/dashboard"));
        }
        if (!isHomeNavLink(link)) return;
        setHomeLinkVisible(link, false); // no Home tab for anyone (owner, 26 Dec 2026); the logo still leads home
      });
      const drawer = header.querySelector("[data-ck-nav-drawer]");
      if (!drawer) return;
      if ([...drawer.querySelectorAll("a")].some(isHomeNavLink)) drawer.innerHTML = drawerHtml();
    });
    syncSettingsTabs();
  }

  async function detectMember() {
    if (window.CK_SESSION) return true;
    try {
      if (window.CKProfile && typeof window.CKProfile.loadSession === "function") {
        return Boolean(await window.CKProfile.loadSession());
      }
      const res = await fetch("/api/session", { credentials: "same-origin" });
      return res.ok;
    } catch (e) {
      return false;
    }
  }

  function ensureResults(nav, header) {
    if (!nav) return;
    if ([...nav.querySelectorAll("a")].some((a) => /view=scorecard/.test(a.getAttribute("href") || "") || a.hasAttribute("data-ck-results-tab"))) return;
    const link = document.createElement("a");
    const target = memberSignedIn ? "/dashboard#/?member=court-kings&view=scorecard" : guestHref("/dashboard#/?member=court-kings&view=scorecard");
    link.href = target;
    link.setAttribute("data-ck-results-tab", "");
    const publicNav = header.id === "ck-public-nav";
    link.textContent = publicNav ? "ALL RESULTS" : "All Results";
    if (!publicNav && header.classList.contains("ck-main-nav") && !header.classList.contains("ck-page-nav")) {
      link.className = "hover:text-emerald-300 transition";
    }
    const propsLink = [...nav.querySelectorAll("a")].find((a) => {
      const h = a.getAttribute("href") || "";
      return /^\/(dashboard|props)#\/\?member=court-kings/.test(h) && !/view=scorecard/.test(h);
    });
    if (propsLink && propsLink.nextSibling) nav.insertBefore(link, propsLink.nextSibling);
    else if (propsLink) nav.appendChild(link);
    else nav.insertBefore(link, nav.firstChild);
  }

  function ensureSettings(nav, header) {
    if (!nav) return;
    if ([...nav.querySelectorAll("a")].some((a) => (a.getAttribute("href") || "").split("#")[0].split("?")[0] === "/settings" || a.hasAttribute("data-ck-member-settings-tab"))) return;
    const hub = CK_HUB_TAB_VISIBLE ? [...nav.querySelectorAll("a")].find((a) => /hub/i.test(a.textContent || "") || (a.getAttribute("href") || "") === "/hub") : null;
    const link = document.createElement("a");
    link.href = "/settings";
    link.setAttribute("data-ck-member-settings-tab", "");
    const publicNav = header.id === "ck-public-nav";
    link.textContent = publicNav ? "SETTINGS" : "Settings";
    if (!publicNav && header.classList.contains("ck-main-nav") && !header.classList.contains("ck-page-nav")) {
      link.className = "hover:text-emerald-300 transition";
    }
    if (hub) nav.insertBefore(link, hub);
    else nav.appendChild(link);
  }

  function ensureLeaderboard(nav, header) {
    if (!nav) return;
    if ([...nav.querySelectorAll("a")].some((a) => (a.getAttribute("href") || "") === "/leaderboard")) return;
    const hub = CK_HUB_TAB_VISIBLE ? [...nav.querySelectorAll("a")].find((a) => /hub/i.test(a.textContent || "") || (a.getAttribute("href") || "") === "/hub") : null;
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
    const hub = CK_HUB_TAB_VISIBLE ? [...nav.querySelectorAll("a")].find((a) => /hub/i.test(a.textContent || "") || (a.getAttribute("href") || "") === "/hub") : null;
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
    const wasOpen = drawer?.classList.contains("is-open");
    if (drawer) { drawer.classList.remove("is-open"); drawer.inert=true; drawer.setAttribute("aria-hidden","true"); }
    const scrim=header.querySelector("[data-ck-rail-scrim]"); if(scrim)scrim.hidden=true;
    const railLayer=header.querySelector("[data-ck-rail-layer]");
    if(railLayer?.open && typeof railLayer.close==="function")railLayer.close();
    if(wasOpen && document.documentElement.hasAttribute("data-ck-ui-theme")) toggle?.focus();
    if (toggle) toggle.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("ck-nav-open");
  }

  function openDrawer(header) {
    headers().forEach((other) => { if (other !== header) closeDrawer(other); });
    const drawer = header.querySelector("[data-ck-nav-drawer]");
    const toggle = header.querySelector("[data-ck-nav-toggle]");
    if (drawer) {
      if(document.documentElement.hasAttribute("data-ck-ui-theme")) drawer.innerHTML=drawerHtml();
      drawer.classList.add("is-open"); drawer.inert=false; drawer.setAttribute("aria-hidden","false");
    }
    const scrim=header.querySelector("[data-ck-rail-scrim]"); if(scrim)scrim.hidden=false;
    const railLayer=header.querySelector("[data-ck-rail-layer]");
    if(railLayer && !railLayer.open && typeof railLayer.showModal==="function")railLayer.showModal();
    if(document.documentElement.hasAttribute("data-ck-ui-theme")) {
      const railBrand = drawer?.querySelector(".ck-nav-rail-brand");
      if (railBrand) mountBrandSpin3d(railBrand, true);
      drawer?.querySelector("button,a")?.focus();
      window.CKNavBall3D?.mountAll?.();
    }
    if (toggle) toggle.setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("ck-nav-open");
  }

  function drawerHtml() {
    const path = pathOf();
    const hash = location.hash || "";
    const rail = document.documentElement.hasAttribute("data-ck-ui-theme");
    const links = [...visibleLinks()];
    if(rail && memberSignedIn) links.push({href:"/settings",label:"Settings",match:(p,h)=>p==="/settings"||p==="/info"||p==="/profile"||(p==="/dashboard"&&/member=settings/.test(h))}); // Profile is a tab inside Settings (owner, 27 Dec 2026).
    const itemsHtml = links.map((item, idx) => {
      const settingsActive = document.documentElement.hasAttribute("data-ck-settings-route");
      const on = (settingsActive ? item.href === "/settings" : item.match(path, hash)) ? " is-on" : "";
      const home = item.label === "Home" ? ' data-ck-home-tab=""' : "";
      const anchor = `<a class="ck-nav-drawer-link${on}" href="${item.href.replace(/&/g, "&amp;")}"${home}${on ? ' aria-current="page"' : ""}>${item.label}</a>`;
      return rail ? `<div class="ck-nav-drawer-item${on}" style="--ck-i:${idx}">${anchor}</div>` : anchor;
    }).join("");
    if (!rail) return itemsHtml;
    return `<div class="ck-nav-rail-top"><span class="ck-nav-rail-pill"><span class="ck-nav-rail-dot" aria-hidden="true"></span>COURT KINGZ</span><button type="button" class="ck-nav-rail-close" data-ck-rail-close aria-label="Close menu">Close ×</button></div><div class="ck-nav-rail-brand" aria-hidden="true"></div><div class="ck-nav-rail-links">${itemsHtml}</div>`;
  }

  function syncDesktopActive(header) {
    const nav = header.querySelector("nav:not([data-ck-nav-drawer])");
    if (!nav) return;
    const path = pathOf();
    const hash = location.hash || "";
    const settingsActive = document.documentElement.hasAttribute("data-ck-settings-route") || path === "/settings" || path === "/info" || path === "/profile" || (path === "/dashboard" && /member=settings/.test(hash));
    nav.querySelectorAll("a").forEach((a) => {
      const href = (a.getAttribute("href") || "").trim();
      const linkBase = href.split("#")[0].split("?")[0];
      if (linkBase === "/settings" || a.hasAttribute("data-ck-member-settings-tab")) {
        a.classList.toggle("is-on", settingsActive);
        if (settingsActive) a.setAttribute("aria-current", "page");
        else if (a.getAttribute("aria-current") === "page") a.removeAttribute("aria-current");
        return;
      }
      const hit = LINKS.find((item) => {
        const base = item.href.split("#")[0];
        if (base === "/dashboard") return (linkBase === "/dashboard" || linkBase === "/props") && (/view=scorecard/.test(item.href) === /view=scorecard/.test(href));
        return base === linkBase;
      });
      if (!hit) return;
      const on = !settingsActive && hit.match(path, hash);
      a.classList.toggle("is-on", on);
      if (on) a.setAttribute("aria-current", "page");
      else if (a.getAttribute("aria-current") === "page") a.removeAttribute("aria-current");
    });
  }

  function enhance(header) {
    if (header.dataset.ckNavBound === "1") return;
    header.dataset.ckNavBound = "1";
    const bar = barOf(header);
    const nav = bar.querySelector("nav") || header.querySelector("nav:not([data-ck-nav-drawer])");
    ensureResults(nav, header);
    ensureLeaderboard(nav, header);
    ensureBot(nav, header);
    ensureSettings(nav, header);
    syncSettingsTabs();
    syncDesktopActive(header);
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

    const rail = document.documentElement.hasAttribute("data-ck-ui-theme");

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
    if(rail){
      if(!drawer.id)drawer.id="ck-menu-"+headers().indexOf(header);
      toggle.setAttribute("aria-controls",drawer.id);
      drawer.inert=!drawer.classList.contains("is-open");
      drawer.setAttribute("aria-hidden",String(drawer.inert));
      if(!header.querySelector("[data-ck-rail-scrim]")){
        const scrim=document.createElement("div");scrim.className="ck-nav-rail-scrim";scrim.setAttribute("data-ck-rail-scrim","");scrim.hidden=true;scrim.setAttribute("aria-hidden","true");
        // A native modal top layer escapes app/header stacking contexts. Keep the drawer and
        // scrim inside the same header DOM so existing navigation handlers and aria-controls stay valid.
        const layer=document.createElement("dialog");
        if(typeof layer.showModal==="function"){
          layer.className="ck-nav-rail-layer";layer.setAttribute("data-ck-rail-layer","");layer.setAttribute("aria-label","Navigation menu");
          layer.append(scrim,drawer);header.append(layer);
          layer.addEventListener("cancel",event=>{event.preventDefault();closeDrawer(header);});
        } else header.append(scrim);
        scrim.addEventListener("click",()=>closeDrawer(header));
      }
    }
    toggle.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (drawer.classList.contains("is-open")) closeDrawer(header);
      else openDrawer(header);
    });
    drawer.addEventListener("click", (event) => {
      if (event.target.closest("a,[data-ck-rail-close]")) closeDrawer(header);
    });
    bindMenu3dPhysics(header);
  }

  function bindMenu3dPhysics(header) {
    const SEL = '.ck-nav-drawer-item, nav:not([data-ck-nav-drawer]) a[data-gfx^="nav-"], nav:not([data-ck-nav-drawer]) a[data-ck-results-tab], .ck-nav-toggle, .ck-nav-rail-close';
    const reduced = () => Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const setTilt = (el, ev) => {
      if (reduced()) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width));
      const py = Math.max(0, Math.min(1, (ev.clientY - r.top) / r.height));
      const rx = ((0.5 - py) * 16).toFixed(2) + "deg";
      const ry = ((px - 0.5) * 18).toFixed(2) + "deg";
      el.style.setProperty("--rx", rx);
      el.style.setProperty("--ry", ry);
      el.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
      el.style.setProperty("--my", (py * 100).toFixed(1) + "%");
    };
    const clearTilt = (el) => {
      el.classList.remove("is-pressed");
      el.style.setProperty("--rx", "0deg");
      el.style.setProperty("--ry", "0deg");
    };
    const spawnRipple = (el, ev) => {
      if (reduced() || el.tagName === "A") return;
      const r = el.getBoundingClientRect();
      const dot = document.createElement("span");
      dot.className = "ck-nav-ripple";
      dot.style.left = (ev.clientX - r.left) + "px";
      dot.style.top = (ev.clientY - r.top) + "px";
      el.appendChild(dot);
      setTimeout(() => dot.remove(), 540);
    };
    let activeEl = null;
    header.addEventListener("pointermove", (ev) => {
      const el = ev.target.closest(SEL);
      if (activeEl && activeEl !== el) clearTilt(activeEl);
      activeEl = el;
      if (el) setTilt(el, ev);
    }, { passive: true });
    header.addEventListener("pointerdown", (ev) => {
      const el = ev.target.closest(SEL);
      if (!el) return;
      activeEl = el;
      setTilt(el, ev);
      el.classList.add("is-pressed");
      spawnRipple(el, ev);
    }, { passive: true });
    for (const name of ["pointerup", "pointercancel", "pointerleave"]) {
      header.addEventListener(name, () => {
        if (activeEl) clearTilt(activeEl);
        activeEl = null;
      }, { passive: true });
    }
    if (!document.documentElement.dataset.ckToolbar3dBound) {
      document.documentElement.dataset.ckToolbar3dBound = "1";
      const TB_SEL = [
        ".cks-topbar .cks-top-right-tools > button",
        ".cks-topbar .cks-search-filter-row > .cks-search-wrap",
        ":is(.cks-filters-dialog,.cks-rail-filters) :is(.cks-btn,.cks-nav-btn,.cks-qs-chip,.cks-seg button,.cks-seg-btn,.cks-preset-btn):not([data-filter$='Signal'])",
      ].join(", ");
      let activeTb = null;
      document.addEventListener("pointermove", (ev) => {
        const el = ev.target && ev.target.closest ? ev.target.closest(TB_SEL) : null;
        if (activeTb && activeTb !== el) clearTilt(activeTb);
        activeTb = el;
        if (el) setTilt(el, ev);
      }, { passive: true });
      document.addEventListener("pointerdown", (ev) => {
        const el = ev.target && ev.target.closest ? ev.target.closest(TB_SEL) : null;
        if (!el) return;
        activeTb = el;
        setTilt(el, ev);
        if (el.tagName === "BUTTON") {
          el.classList.add("is-pressed");
          spawnRipple(el, ev);
        }
      }, { passive: true });
      for (const name of ["pointerup", "pointercancel"]) {
        document.addEventListener(name, () => {
          if (activeTb) clearTilt(activeTb);
          activeTb = null;
        }, { passive: true });
      }
    }
  }

  function ensureTiffanyAlerts() {
    if (document.querySelector('script[src^="/gemini/ck-tiffany-alerts.js"]')) return;
    const script = document.createElement("script");
    script.src = "/gemini/ck-tiffany-alerts.js?v=3d-bell-2";
    script.defer = true;
    document.head.appendChild(script);
  }

  function ensureBall3d() {
    if (window.CKNavBall3D) {
      window.CKNavBall3D.mountAll();
      return;
    }
    if (document.querySelector('script[src^="/gemini/ck-nav-ball3d.js"]')) return;
    const script = document.createElement("script");
    script.type = "module";
    script.src = "/gemini/ck-nav-ball3d.js?v=4";
    document.head.appendChild(script);
  }

  let brandSpinSeq = 0;
  function mountBrandSpin3d(host, isDrawer) {
    if (!host || host.querySelector("[data-ck-brand-spin3d]")) return;
    const gradId = "ckNavGold" + (++brandSpinSeq);
    const wrap = document.createElement("span");
    wrap.className = "ck-brand-spin3d" + (isDrawer ? " is-drawer" : "");
    wrap.setAttribute("data-ck-brand-spin3d", "1");
    wrap.setAttribute("aria-hidden", "true");
    wrap.innerHTML =
      '<svg class="ck-brand-spin3d-crown" viewBox="0 0 100 58" aria-hidden="true">' +
      '<defs><linearGradient id="' + gradId + '" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="#ffe794"/><stop offset="48%" stop-color="#d4a02d"/><stop offset="100%" stop-color="#7c540b"/>' +
      '</linearGradient></defs>' +
      '<path d="M12 44 L6 16 L28 31 L50 5 L72 31 L94 16 L88 44 Z" fill="url(#' + gradId + ')" stroke="#ffefaa" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<rect x="13" y="42" width="74" height="10" rx="4" fill="url(#' + gradId + ')" stroke="#624107" stroke-width="2"/>' +
      '<circle cx="50" cy="4" r="4" fill="#fff3be"/></svg>' +
      '<canvas class="ck-brand-spin3d-canvas" width="220" height="220" aria-hidden="true"></canvas>' +
      '<span class="ck-brand-spin3d-word">COURT<br>KINGZ</span>';
    host.appendChild(wrap);

    const canvas = wrap.querySelector("canvas");
    const ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
    if (!ctx) return;
    const size = 220, cx = 110, cy = 110, r = 82, tilt = 0.24, cosT = Math.cos(tilt), sinT = Math.sin(tilt);
    const proj = (lat, lon, rot) => {
      const a = lon + rot, x0 = Math.cos(lat) * Math.sin(a), y0 = Math.sin(lat), z0 = Math.cos(lat) * Math.cos(a);
      return { x: cx + x0 * r, y: cy - (y0 * cosT - z0 * sinT) * r, z: y0 * sinT + z0 * cosT };
    };
    const drawCurve = (pts, front) => {
      ctx.beginPath();
      let started = false;
      for (const p of pts) {
        if ((front && p.z >= 0) || (!front && p.z < 0)) {
          if (!started) { ctx.moveTo(p.x, p.y); started = true; } else ctx.lineTo(p.x, p.y);
        } else started = false;
      }
      ctx.stroke();
    };
    const draw = (rot) => {
      ctx.clearRect(0, 0, size, size);
      const aura = ctx.createRadialGradient(cx, cy, r * 0.72, cx, cy, r * 1.28);
      aura.addColorStop(0, "rgba(0,255,136,0.34)");
      aura.addColorStop(1, "rgba(0,255,136,0)");
      ctx.fillStyle = aura; ctx.beginPath(); ctx.arc(cx, cy, r * 1.28, 0, Math.PI * 2); ctx.fill();
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
      const body = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.36, 4, cx, cy, r * 1.05);
      body.addColorStop(0, "#243b30"); body.addColorStop(0.35, "#0d1b14"); body.addColorStop(1, "#020503");
      ctx.fillStyle = body; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      const curves = [];
      for (const b of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
        const pts = []; for (let i = 0; i <= 36; i++) pts.push(proj(-Math.PI / 2 + (i / 36) * Math.PI, b, rot)); curves.push(pts);
      }
      const eq = []; for (let i = 0; i <= 48; i++) eq.push(proj(0, (i / 48) * Math.PI * 2, rot)); curves.push(eq);
      for (const latOff of [0.46, -0.46]) {
        const rib = []; for (let i = 0; i <= 48; i++) rib.push(proj(latOff, (i / 48) * Math.PI * 2, rot)); curves.push(rib);
      }
      ctx.lineWidth = 2; ctx.strokeStyle = "rgba(0,255,136,0.16)"; curves.forEach((c) => drawCurve(c, false));
      ctx.lineWidth = 5; ctx.strokeStyle = "rgba(0,255,136,0.28)"; curves.forEach((c) => drawCurve(c, true));
      ctx.lineWidth = 2.2; ctx.strokeStyle = "#2bff99"; curves.forEach((c) => drawCurve(c, true));
      const shade = ctx.createRadialGradient(cx, cy + 3, 2, cx, cy + 3, r * 0.62);
      shade.addColorStop(0, "rgba(2,7,5,0.58)"); shade.addColorStop(1, "rgba(2,7,5,0)");
      ctx.fillStyle = shade; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
      ctx.lineWidth = 2.2; ctx.strokeStyle = "rgba(52,245,161,0.75)";
      ctx.beginPath(); ctx.arc(cx, cy, r - 1, 0, Math.PI * 2); ctx.stroke();
    };
    const reduce = Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    let angle = 0.42, raf = 0, last = 0;
    const tick = (now) => {
      if (reduce || document.hidden || !wrap.isConnected) { raf = 0; return; }
      if (now - last >= 33) { angle += 0.02; draw(angle); last = now; }
      raf = window.requestAnimationFrame(tick);
    };
    draw(angle);
    if (!reduce) {
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden && !raf && wrap.isConnected) { last = 0; raf = window.requestAnimationFrame(tick); }
      });
      raf = window.requestAnimationFrame(tick);
    }
  }

  function mountMemberBrandSpin3d(header) {
    if (!header || header.id !== "ck-public-nav") return;
    if (!document.documentElement.classList.contains("ck-member-nav")) return;
    const brand = header.querySelector(".ck-public-brand");
    if (brand) mountBrandSpin3d(brand, false);
  }

  function boot() {
    headers().forEach((h) => {
      enhance(h);
      mountMemberBrandSpin3d(h);
      syncDesktopActive(h);
    });
    syncHubTabs();
    if (sessionReady) syncHomeTabs();
    ensureTiffanyAlerts();
    ensureBall3d();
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
    if(event.key==="Tab" && document.documentElement.hasAttribute("data-ck-ui-theme")){
      const drawer= headers().map(h=>h.querySelector("[data-ck-nav-drawer].is-open")).find(Boolean);
      if(!drawer)return;
      const items=[...drawer.querySelectorAll("a[href],button:not([disabled])")];
      if(!items.length)return;
      const first=items[0],last=items[items.length-1];
      if(!drawer.contains(document.activeElement)||(event.shiftKey&&document.activeElement===first)||(!event.shiftKey&&document.activeElement===last)){
        event.preventDefault();(event.shiftKey?last:first).focus();
      }
    }
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 900) headers().forEach(closeDrawer);
  });

  window.addEventListener("hashchange",()=>{
    headers().forEach(header=>{closeDrawer(header);syncDesktopActive(header);const drawer=header.querySelector("[data-ck-nav-drawer]");if(drawer)drawer.innerHTML=drawerHtml();});
  });
  // Initial member header needs the existing enhanced menu and spinning brand before first paint.
  document.addEventListener("ck:member-nav-mounted", boot);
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

  const sessionCheck = detectMember().then((signedIn) => {
    memberSignedIn = signedIn;
    sessionReady = true;
    boot();
    syncHomeTabs();
    syncHubTabs();
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      boot();
      observeNav();
      sessionCheck.catch(() => {});
    });
  } else {
    boot();
    observeNav();
  }
})();
