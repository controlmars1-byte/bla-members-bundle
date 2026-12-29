/* COURT KINGZ — Landing Page & App Installer Controller (/signup and /install)
   Loads live real settled records for King Props & Queen Alts (never invented numbers),
   renders the interactive Ghost Basketball Shot Arcs canvas behind the frosted-glass stage,
   controls the pitch video, 4-screen mobile preview, guest Free Token carry-over pill,
   and smart PWA/QR app install tabs. */
(function () {
  let deferredPrompt = null;
  let liveDestination = "/";

  const installBtn = document.getElementById("ck-install-btn");
  const installBtnLabel = document.querySelector("[data-install-btn-label]");
  const statusEl = document.getElementById("ck-install-status");
  const detectedEl = document.querySelector("[data-install-detected]");
  const iosNonSafariEl = document.querySelector("[data-ios-nonsafari]");
  const copyBtn = document.querySelector("[data-copy-install-url]");
  const captionEl = document.querySelector("[data-preview-caption]");

  const PREVIEW_CAPTIONS = {
    "shot-charts": "3D Shot Charts — see where a player shoots and how the opponent defends those zones.",
    points: "Player Props — clear match-up, pace, minutes, and recent form details on every card.",
    queen: "Queen Alts — real settled results on safer alternate lines.",
    progress: "My Progress — Play Coins balance, weekly profit or loss, hits, misses, and strike rate.",
  };

  function detectEnvironment() {
    const ua = navigator.userAgent || "";
    const platform = navigator.platform || "";
    const maxTouch = navigator.maxTouchPoints || 0;
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (platform === "MacIntel" && maxTouch > 1);
    const isAndroid = /Android/i.test(ua);
    const isSafari = isIOS && /Safari/i.test(ua) && !/CriOS|FxiOS|OPiOS|EdgiOS|Instagram|FBAN|FBAV/i.test(ua);
    const isStandalone =
      Boolean(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) ||
      Boolean(window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true;

    return { isIOS, isAndroid, isSafari, isStandalone };
  }

  function showStatus(msg) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.hidden = !msg;
  }

  function activateTab(key) {
    document.querySelectorAll("[data-platform-tab]").forEach((tab) => {
      const on = tab.getAttribute("data-platform-tab") === key;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-selected", String(on));
    });
    document.querySelectorAll("[data-platform-panel]").forEach((panel) => {
      const on = panel.getAttribute("data-platform-panel") === key;
      panel.hidden = !on;
    });
  }

  function activatePreviewScreen(screen) {
    document.querySelectorAll("[data-preview-screen]").forEach((btn) => {
      const on = btn.getAttribute("data-preview-screen") === screen;
      btn.classList.toggle("is-active", on);
      btn.setAttribute("aria-pressed", String(on));
    });
    document.querySelectorAll("[data-screen-img]").forEach((img) => {
      const on = img.getAttribute("data-screen-img") === screen;
      img.classList.toggle("is-active", on);
    });
    if (captionEl && PREVIEW_CAPTIONS[screen]) {
      captionEl.textContent = PREVIEW_CAPTIONS[screen];
    }
  }

  // Truthful settled-record helpers matching GET /api/public/signal-records (no-store):
  // { from, to, king: { hits, misses, decided, hitRatePct, voids, pushes }, queen: { hits, misses, decided, hitRatePct, voids, pushes } }
  // Queen represents Queen Alt Lines only. Decided = hits + misses; voids/pushes excluded; null means unavailable. Never invent numbers.
  function readCount(v) {
    if (v === null || v === undefined || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? Math.trunc(n) : null;
  }

  function parseSignalStat(stat) {
    if (!stat || typeof stat !== "object") return null;
    const hits = readCount(stat.hits);
    const misses = readCount(stat.misses);
    const decidedRaw = readCount(stat.decided);
    const decided = hits !== null && misses !== null ? hits + misses : decidedRaw !== null ? decidedRaw : 0;
    const voids = readCount(stat.voids);
    const pushes = readCount(stat.pushes);
    const rateRaw = stat.hitRatePct === null || stat.hitRatePct === undefined ? null : Number(stat.hitRatePct);
    const pct = decided > 0 && Number.isFinite(rateRaw)
      ? Math.round(rateRaw * 10) / 10
      : decided > 0 && hits !== null
        ? Math.round((1000 * hits) / decided) / 10
        : null;
    if (decided <= 0 || hits === null || pct === null) {
      return { empty: true, hits: 0, misses: 0, decided: 0, voids, pushes, pct: null };
    }
    const safeMisses = misses !== null ? misses : Math.max(0, decided - hits);
    return { empty: false, hits, misses: safeMisses, decided, voids, pushes, pct };
  }

  function formatExcluded(parsed) {
    if (!parsed) return "";
    const parts = [];
    if (parsed.voids !== null) parts.push(`${parsed.voids} ${parsed.voids === 1 ? "void" : "voids"}`);
    if (parsed.pushes !== null && parsed.pushes > 0) parts.push(`${parsed.pushes} ${parsed.pushes === 1 ? "push" : "pushes"}`);
    if (parts.length) return parts.join(", ");
    if (parsed.voids === null && parsed.pushes === null) return "voids unavailable";
    return `${parsed.voids ?? 0} voids`;
  }

  function formatHeadline(label, parsed) {
    if (!parsed || parsed.empty) return `${label}: No settled picks yet`;
    return `${label}: ${parsed.pct}% (${parsed.hits} of ${parsed.decided})`;
  }

  function formatDetail(parsed, periodLabel) {
    if (!parsed || parsed.empty) {
      return periodLabel
        ? `0 decided (${periodLabel} ET) · live Results sync`
        : "Settled hits, misses, sample & voids load live";
    }
    const base = `${parsed.hits}H-${parsed.misses}M · ${parsed.decided} decided · ${formatExcluded(parsed)}`;
    return periodLabel ? `${base} · ${periodLabel} ET` : base;
  }

  async function loadLiveSignalRecords() {
    const kingEl = document.querySelector('[data-live-record="king"]');
    const queenEl = document.querySelector('[data-live-record="queen"]');
    const kingDetailEl = document.querySelector('[data-live-record-detail="king"]');
    const queenDetailEl = document.querySelector('[data-live-record-detail="queen"]');
    const metaEl = document.querySelector("[data-live-record-meta]");
    const cardMetaEl = document.querySelector("[data-live-record-card-meta]");
    const cardTermsEl = document.querySelector("[data-live-record-terms]");
    if (!kingEl && !queenEl && !cardMetaEl && !cardTermsEl) return;

    const termsTail = "Billed in USD; exact renewal dates and cancellation terms are disclosed before checkout. Existing paid subscriptions stay unchanged. Play Coins have no cash value; 18+ only; past results do not promise future results.";

    const paint = (rawKing, rawQueen, periodLabel, spanSentence, includesReplay = false) => {
      const k = parseSignalStat(rawKing);
      const q = parseSignalStat(rawQueen);
      if (kingEl) kingEl.textContent = formatHeadline("King Props", k);
      if (queenEl) queenEl.textContent = formatHeadline("Queen Alt Lines", q);
      if (kingDetailEl) kingDetailEl.textContent = formatDetail(k, periodLabel);
      if (queenDetailEl) queenDetailEl.textContent = formatDetail(q, periodLabel);
      if (metaEl) metaEl.textContent = spanSentence;

      const hasAny = Boolean((k && !k.empty) || (q && !q.empty));
      if (cardMetaEl) {
        cardMetaEl.textContent = hasAny
          ? `${periodLabel ? `${periodLabel} ET` : "Settled Results"}`
          : "Same source as Results";
      }
      if (cardTermsEl) {
        const fmtCard = (p) =>
          p && !p.empty
            ? `${p.pct}% (${p.hits}H-${p.misses}M, ${p.decided} decided, ${formatExcluded(p)})`
            : "no settled picks yet";
        const recordSummary = hasAny
          ? `King Props: ${fmtCard(k)}. Queen Alt Lines: ${fmtCard(q)}${periodLabel ? ` (${periodLabel} ET)` : ""}. `
          : "No settled King Props or Queen Alt Lines records are available yet — live hits, misses, decided sample, and voids populate automatically from Results. ";
        cardTermsEl.textContent = recordSummary + (includesReplay ? "King Props includes historical replays. " : "") + termsTail;
      }
    };

    try {
      const res = await fetch("/api/public/signal-records", { credentials: "same-origin", cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        const from = typeof d?.from === "string" ? d.from.trim() : "";
        const to = typeof d?.to === "string" ? d.to.trim() : "";
        const periodLabel = from && to && from !== to ? `${from} to ${to}` : to || from || "";
        const hasAny = (readCount(d?.king?.decided) || 0) > 0 || (readCount(d?.queen?.decided) || 0) > 0;
        if (hasAny) {
          const spanSentence = periodLabel
            ? `Settled ${periodLabel} ET · Past results do not promise future results.`
            : "Settled Results · Past results do not promise future results.";
          paint(d.king, d.queen, periodLabel, spanSentence + (d.kingIncludesReplay ? " King Props includes historical replays." : ""), d.kingIncludesReplay === true);
          return;
        }
        paint(d?.king, d?.queen, periodLabel, "No settled picks recorded yet · Past results do not promise future results.");
        return;
      }
    } catch {}
    paint(null, null, "", "Live settled results load automatically once slates finish · Past results do not promise future results.");
  }

  // Guest privacy rule: never display saved token balances or prior member data to guests.
  function clearGuestTokenPill() {
    const pill = document.getElementById("ck-guest-token-pill");
    if (pill) {
      pill.hidden = true;
      pill.textContent = "";
    }
  }

  // Browsers only allow autoplay without sound, so the clip starts muted. Turning sound on restarts it from the first word.
  function setupPitchVideo() {
    const box = document.querySelector("[data-pitch-video]");
    const video = box?.querySelector("video");
    if (!video) return;
    const heroVideo = box.closest(".ck-hero-video");
    const menu = document.querySelector(".ck-inst-header-actions");
    if (heroVideo && menu && typeof ResizeObserver !== "undefined") {
      const alignVideo = () => {
        const menuRect = menu.getBoundingClientRect();
        const columnRect = heroVideo.getBoundingClientRect();
        const offset = menuRect.width
          ? menuRect.left + menuRect.width / 2 - columnRect.left - columnRect.width / 2
          : 0;
        heroVideo.style.setProperty("--ck-menu-center-offset", `${offset}px`);
      };
      const observer = new ResizeObserver(alignVideo);
      observer.observe(menu);
      observer.observe(heroVideo);
      observer.observe(document.documentElement);
      alignVideo();
    }

    const playBtn = box.querySelector("[data-video-play]");
    const soundBtn = box.querySelector("[data-video-sound]");
    const soundLabel = box.querySelector("[data-video-sound-label]");
    let userPaused = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

    const play = () => video.play().catch(() => {});
    const paint = () => {
      box.classList.toggle("is-playing", !video.paused);
      playBtn.setAttribute("aria-label", video.paused ? "Play video" : "Pause video");
      soundBtn.setAttribute("aria-pressed", String(!video.muted));
      soundLabel.textContent = video.muted ? "Sound" : "Mute";
    };
    ["play", "pause", "volumechange"].forEach((name) => video.addEventListener(name, paint));

    playBtn.addEventListener("click", () => {
      userPaused = !video.paused;
      if (video.paused) play();
      else video.pause();
    });
    soundBtn.addEventListener("click", () => {
      video.muted = !video.muted;
      if (!video.muted) {
        video.currentTime = 0;
        userPaused = false;
        play();
      }
    });

    video.muted = true;
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) video.pause();
        else if (!userPaused) play();
      }, { threshold: 0.25 }).observe(box);
    } else if (!userPaused) play();
    paint();
  }

  // Interactive Ghost Basketball Shot Arcs background:
  // - Untouched translucent ghost basketballs arc cleanly into the glowing hoop with a swish ripple.
  // - Moving the cursor (or touching) a flying ghost ball instantly deflects it off track so it misses the hoop.
  // - Canvas height is capped so retina mobile GPUs stay well below texture limits and never stall.
  function setupWaveCanvas() {
    const canvas = document.getElementById("ck-wave-canvas");
    const host = canvas?.closest(".ck-top-atmosphere");
    if (!canvas || !host) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    let inView = true;
    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastTs = 0;
    let elapsed = 0;

    // Smooth parallax + live pointer velocity in canvas-local coordinates
    let mx = 0;
    let my = 0;
    let tx = 0;
    let ty = 0;
    let ptrActive = false;
    let ptrX = -9999;
    let ptrY = -9999;
    let ptrVx = 0;
    let ptrVy = 0;
    let ptrLastT = 0;

    const sparks = [];
    const swishes = [];
    let netSway = 0;
    let netSwayVel = 0;

    const LANES = [
      { sx: 0.05, sy: 0.88, lift: 0.30, gold: false, scale: 1.06, depth: 1.15, speed: 0.24 },
      { sx: 0.16, sy: 0.94, lift: 0.35, gold: true,  scale: 0.96, depth: 0.95, speed: 0.22 },
      { sx: 0.29, sy: 0.90, lift: 0.28, gold: false, scale: 1.12, depth: 1.25, speed: 0.25 },
      { sx: 0.44, sy: 0.93, lift: 0.26, gold: false, scale: 0.90, depth: 0.88, speed: 0.23 },
      { sx: 0.58, sy: 0.86, lift: 0.24, gold: true,  scale: 1.00, depth: 1.05, speed: 0.26 },
    ];

    const balls = LANES.map((lane, i) => ({
      lane,
      index: i,
      p: i / LANES.length,
      state: "guided", // "guided" | "swish" | "deflected"
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      r: 14,
      angle: i * 1.3,
      spin: 2.5 + (i % 3) * 0.45,
      alpha: 0,
      swishT: 0,
      deflectT: 0,
      trail: [],
    }));

    function shouldRun() {
      return !reduceMotion && inView && !document.hidden;
    }

    function syncLoop() {
      if (shouldRun()) {
        if (!rafId) {
          lastTs = 0;
          rafId = window.requestAnimationFrame(tick);
        }
      } else if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function hoopPos() {
      const narrow = width < 640;
      const px = mx * 22 + Math.sin(elapsed * 0.38) * 12;
      const py = my * 12 + Math.cos(elapsed * 0.31) * 7;
      return {
        hx: width * (narrow ? 0.82 : 0.86) + px * 0.55,
        hy: Math.min(height * 0.24, narrow ? 168 : 210) + py * 0.55,
        px,
        py,
      };
    }

    function arcPoints(lane, hoop) {
      const narrow = width < 640;
      const sx = lane.sx * width + hoop.px * lane.depth;
      const yFactor = narrow ? lane.sy : lane.sy * 0.76;
      const sy = Math.min(height * yFactor, height - 28) + hoop.py * lane.depth;
      const ex = hoop.hx;
      const ey = hoop.hy;
      const cx = (sx + ex) * 0.5;
      const cy = Math.min(sy, ey) - Math.max(92, height * (narrow ? lane.lift : lane.lift * 0.72));
      return { sx, sy, cx, cy, ex, ey };
    }

    function evalQuad(p, pts) {
      const inv = 1 - p;
      return [
        inv * inv * pts.sx + 2 * inv * p * pts.cx + p * p * pts.ex,
        inv * inv * pts.sy + 2 * inv * p * pts.cy + p * p * pts.ey,
      ];
    }

    function evalQuadTangent(p, pts) {
      const dx = 2 * (1 - p) * (pts.cx - pts.sx) + 2 * p * (pts.ex - pts.cx);
      const dy = 2 * (1 - p) * (pts.cy - pts.sy) + 2 * p * (pts.ey - pts.cy);
      return [dx, dy];
    }

    function resetBall(b) {
      b.state = "guided";
      b.p = 0;
      b.swishT = 0;
      b.deflectT = 0;
      b.spin = 2.4 + (b.index % 3) * 0.5;
      b.trail.length = 0;
    }

    function deflectBall(b, hoop) {
      if (b.state !== "guided") return;
      b.state = "deflected";
      b.deflectT = 0;

      const dx = b.x - ptrX;
      const dy = b.y - ptrY;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      // Combine cursor swipe velocity + radial knock-away so touch visibly shoves the ghost ball off track
      let vx = nx * 240 + Math.max(-360, Math.min(360, ptrVx * 0.52));
      let vy = ny * 180 + Math.max(-320, Math.min(260, ptrVy * 0.45)) - 95;

      // Guarantee the deflected trajectory veers away from the hoop and misses cleanly
      const toHoopX = hoop.hx - b.x;
      const toHoopY = hoop.hy - b.y;
      const toHoopLen = Math.hypot(toHoopX, toHoopY) || 1;
      const align = (vx * toHoopX + vy * toHoopY) / toHoopLen;
      if (align > 60) {
        // Steer sharply wide left or high-short so a touched ball never accidentally goes in
        vx = vx > 0 ? -Math.abs(vx) * 0.85 - 110 : vx - 130;
        vy -= 115;
      }
      if (Math.abs(vx) < 120) vx += (b.x <= hoop.hx ? -155 : 155);

      b.vx = vx;
      b.vy = vy;
      b.spin = (vx >= 0 ? 1 : -1) * 8.5;

      sparks.push({
        x: b.x,
        y: b.y,
        t: 0,
        gold: b.lane.gold,
      });
    }

    function drawOrb(x, y, radius, inner, outer) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
      g.addColorStop(0, inner);
      g.addColorStop(1, outer);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawGhostBasketball(x, y, r, angle, alpha, gold, deflected) {
      if (alpha <= 0.015 || r < 2) return;
      const rgb = deflected ? "255,134,74" : gold ? "255,214,107" : "0,255,136";
      const coreRgb = deflected ? "255,218,185" : gold ? "255,244,205" : "186,255,224";

      ctx.save();
      ctx.translate(x, y);

      drawOrb(0, 0, r * 2.15, `rgba(${rgb},${(alpha * 0.32).toFixed(3)})`, `rgba(${rgb},0)`);

      ctx.rotate(angle);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.save();
      ctx.clip();

      const bodyGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.1, 0, 0, r);
      bodyGrad.addColorStop(0, `rgba(${coreRgb},${(alpha * 0.34).toFixed(3)})`);
      bodyGrad.addColorStop(0.55, `rgba(${rgb},${(alpha * 0.13).toFixed(3)})`);
      bodyGrad.addColorStop(1, `rgba(${rgb},${(alpha * 0.42).toFixed(3)})`);
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(-r, -r, r * 2, r * 2);

      // Classic basketball seams (equator, meridian, curved side ribs)
      ctx.strokeStyle = `rgba(${coreRgb},${(alpha * 0.8).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, r * 0.11);
      ctx.lineCap = "round";

      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.moveTo(0, -r);
      ctx.lineTo(0, r);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-r * 0.92, 0, r * 0.78, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.92, 0, r * 0.78, Math.PI * 0.58, Math.PI * 1.42);
      ctx.stroke();

      ctx.restore();

      ctx.strokeStyle = `rgba(${coreRgb},${(alpha * 0.86).toFixed(3)})`;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function drawHoop(hoop) {
      const { hx, hy } = hoop;
      const narrow = width < 640;
      const rimRx = narrow ? 16 : 21;
      const rimRy = narrow ? 5.5 : 7;

      drawOrb(hx, hy, narrow ? 110 : 185, "rgba(0,255,136,0.16)", "rgba(0,255,136,0)");

      ctx.save();
      // Translucent glass backboard
      const bw = narrow ? 28 : 38;
      const bh = narrow ? 40 : 54;
      ctx.strokeStyle = "rgba(0,255,136,0.28)";
      ctx.fillStyle = "rgba(0,255,136,0.04)";
      ctx.lineWidth = 1.5;
      ctx.fillRect(hx + rimRx * 0.55, hy - bh * 0.68, bw, bh);
      ctx.strokeRect(hx + rimRx * 0.55, hy - bh * 0.68, bw, bh);
      // Inner shooter's square
      ctx.strokeStyle = "rgba(255,214,107,0.34)";
      ctx.strokeRect(hx + rimRx * 0.78, hy - bh * 0.34, bw * 0.52, bh * 0.42);

      // Ghost net with gentle sway on swish
      const sway = netSway * 9;
      ctx.strokeStyle = "rgba(186,255,224,0.28)";
      ctx.lineWidth = 1.1;
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(hx + k * (rimRx * 0.42), hy + rimRy * 0.5);
        ctx.quadraticCurveTo(
          hx + k * (rimRx * 0.28) + sway * 0.55,
          hy + (narrow ? 16 : 21),
          hx + k * (rimRx * 0.22) + sway,
          hy + (narrow ? 28 : 38)
        );
        ctx.stroke();
      }
      // Glowing crown-gold rim
      ctx.strokeStyle = "rgba(255,214,107,0.78)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(hx, hy, rimRx, rimRy, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function step(dt) {
      elapsed += dt;
      mx += (tx - mx) * Math.min(1, dt * 5);
      my += (ty - my) * Math.min(1, dt * 5);

      // Spring-damped net sway
      netSwayVel += (-netSway * 38 - netSwayVel * 5.2) * dt;
      netSway += netSwayVel * dt;

      const hoop = hoopPos();
      const narrow = width < 640;
      const baseSize = narrow ? 13 : 17.5;
      const hitPad = narrow ? 24 : 30;

      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        const pts = arcPoints(b.lane, hoop);

        if (b.state === "guided") {
          b.p += dt * b.lane.speed;
          const [bx, by] = evalQuad(Math.min(1, b.p), pts);
          b.x = bx;
          b.y = by;
          b.r = (baseSize - Math.min(1, b.p) * (narrow ? 3.5 : 5)) * b.lane.scale;
          b.angle += dt * b.spin;
          const env = Math.sin(Math.min(1, b.p) * Math.PI);
          b.alpha = 0.2 + env * 0.64;

          b.trail.push({ x: b.x, y: b.y, r: b.r, a: b.angle });
          if (b.trail.length > 5) b.trail.shift();

          // Check cursor/touch collision while ball is in mid-flight before entering the hoop
          if (ptrActive && b.p > 0.04 && b.p < 0.93) {
            const dist = Math.hypot(b.x - ptrX, b.y - ptrY);
            if (dist <= b.r + hitPad) {
              deflectBall(b, hoop);
              continue;
            }
          }

          // Untouched ball enters the hoop cleanly -> Swish!
          if (b.p >= 1) {
            b.state = "swish";
            b.swishT = 0;
            const [tanX, tanY] = evalQuadTangent(1, pts);
            b.vx = Math.max(-28, Math.min(28, tanX * 0.08));
            b.vy = Math.max(85, Math.min(160, Math.abs(tanY) * 0.26));
            netSwayVel += (b.vx >= 0 ? 1 : -1) * 4.5;
            swishes.push({ x: hoop.hx, y: hoop.hy, t: 0, gold: b.lane.gold });
          }
        } else if (b.state === "swish") {
          b.swishT += dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.vy += 260 * dt;
          b.angle += dt * 3.2;
          b.alpha = Math.max(0, 0.72 * (1 - b.swishT / 0.55));
          if (b.swishT >= 0.55) resetBall(b);
        } else if (b.state === "deflected") {
          b.deflectT += dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.vy += 420 * dt; // gravity drop off-course
          b.angle += dt * b.spin;
          b.alpha = Math.max(0, 0.85 * (1 - b.deflectT / 1.25));
          b.trail.push({ x: b.x, y: b.y, r: b.r, a: b.angle });
          if (b.trail.length > 5) b.trail.shift();
          if (b.deflectT >= 1.25 || b.y > height + 50 || b.x < -60 || b.x > width + 60) {
            resetBall(b);
          }
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        sparks[i].t += dt;
        if (sparks[i].t >= 0.45) sparks.splice(i, 1);
      }
      for (let i = swishes.length - 1; i >= 0; i--) {
        swishes[i].t += dt;
        if (swishes[i].t >= 0.65) swishes.splice(i, 1);
      }
    }

    function draw() {
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);

      const hoop = hoopPos();
      const narrow = width < 640;

      // Subtle dashed trajectory arcs leading cleanly into the hoop
      for (let i = 0; i < LANES.length; i++) {
        const lane = LANES[i];
        const pts = arcPoints(lane, hoop);
        ctx.save();
        ctx.setLineDash([5, 8]);
        ctx.strokeStyle = lane.gold ? "rgba(255,214,107,0.14)" : "rgba(0,255,136,0.15)";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(pts.sx, pts.sy);
        ctx.quadraticCurveTo(pts.cx, pts.cy, pts.ex, pts.ey);
        ctx.stroke();
        ctx.restore();
      }

      // Draw hoop behind swishing/guided balls
      drawHoop(hoop);

      // Draw ghost basketballs + phantom afterimage trails
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        const isDeflected = b.state === "deflected";
        for (let k = 0; k < b.trail.length - 1; k++) {
          const tr = b.trail[k];
          const frac = (k + 1) / b.trail.length;
          drawGhostBasketball(tr.x, tr.y, tr.r * (0.78 + frac * 0.16), tr.a, b.alpha * frac * 0.24, b.lane.gold, isDeflected);
        }
        drawGhostBasketball(b.x, b.y, b.r, b.angle, b.alpha, b.lane.gold, isDeflected);
      }

      // Swish ripples on untouched makes
      for (let i = 0; i < swishes.length; i++) {
        const sw = swishes[i];
        const prog = sw.t / 0.65;
        const rgb = sw.gold ? "255,214,107" : "0,255,136";
        ctx.strokeStyle = `rgba(${rgb},${((1 - prog) * 0.62).toFixed(3)})`;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(sw.x, sw.y, (narrow ? 16 : 21) + prog * 34, (narrow ? 5.5 : 7) + prog * 13, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Deflection rings where cursor knocked a ghost ball off course
      for (let i = 0; i < sparks.length; i++) {
        const sp = sparks[i];
        const prog = sp.t / 0.45;
        ctx.strokeStyle = `rgba(255,144,82,${((1 - prog) * 0.72).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 10 + prog * 30, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function resize() {
      const rect = host.getBoundingClientRect();
      const narrow = rect.width < 640;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = Math.max(1, Math.floor(rect.width));
      // Cap backing store height cleanly so retina phones never exceed GPU texture limits
      height = Math.max(420, Math.min(Math.floor(rect.height), narrow ? 920 : 1080));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      step(0.001);
      draw();
    }

    function onPointer(e) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x < -40 || x > rect.width + 40 || y < -40 || y > rect.height + 40) {
        ptrActive = false;
        tx = 0;
        ty = 0;
        return;
      }
      const now = performance.now();
      const dt = Math.max(0.008, (now - ptrLastT) / 1000);
      if (ptrActive && dt < 0.25) {
        ptrVx = (x - ptrX) / dt;
        ptrVy = (y - ptrY) / dt;
      } else {
        ptrVx = 0;
        ptrVy = 0;
      }
      ptrX = x;
      ptrY = y;
      ptrLastT = now;
      ptrActive = true;
      tx = (x / rect.width - 0.5) * 2;
      ty = (y / rect.height - 0.5) * 2;
    }

    function clearPointer() {
      ptrActive = false;
      tx = 0;
      ty = 0;
    }

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("pointerleave", clearPointer, { passive: true });

    function tick(now) {
      if (!shouldRun()) {
        rafId = 0;
        return;
      }
      const dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 0.016;
      lastTs = now;
      step(dt);
      draw();
      rafId = window.requestAnimationFrame(tick);
    }

    resize();
    if ("ResizeObserver" in window) {
      new ResizeObserver(resize).observe(host);
    } else {
      window.addEventListener("resize", resize);
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting;
        syncLoop();
      }, { threshold: 0.01 }).observe(host);
    }
    document.addEventListener("visibilitychange", syncLoop);
    syncLoop();
  }

  function setupWayCards() {
    const cards = document.querySelectorAll("[data-way-card]");
    cards.forEach((card) => {
      card.addEventListener("click", () => {
        cards.forEach((other) => {
          const on = other === card;
          other.classList.toggle("is-selected", on);
          other.setAttribute("aria-pressed", String(on));
        });
      });
    });
  }

  async function syncMemberSession() {
    const resetGuest = () => {
      liveDestination = "/";
      document.querySelectorAll("[data-launch-live], [data-open-board]").forEach((a) => {
        a.setAttribute("href", "/");
      });
    };
    try {
      const res = await fetch("/api/session", { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) {
        resetGuest();
        return;
      }
      const data = await res.json().catch(() => null);
      if (!data || data.authenticated === false || data.signedIn === false) {
        resetGuest();
        return;
      }
      liveDestination = "/dashboard#/?member=court-kings";
      document.querySelectorAll("[data-launch-live], [data-open-board]").forEach((a) => {
        a.setAttribute("href", liveDestination);
      });
      const authCta = document.querySelector("[data-auth-cta]");
      if (authCta) {
        authCta.textContent = "Open Dashboard";
        authCta.setAttribute("href", liveDestination);
      }
    } catch {
      resetGuest();
    }
  }

  const env = detectEnvironment();

  if (env.isStandalone) {
    if (detectedEl) detectedEl.textContent = "✓ INSTALLED · RUNNING IN APP MODE";
    if (installBtnLabel) installBtnLabel.textContent = "Open App";
  } else if (env.isIOS) {
    activateTab("ios");
    if (!env.isSafari && iosNonSafariEl) iosNonSafariEl.hidden = false;
  } else if (env.isAndroid) {
    activateTab("android");
  } else {
    activateTab("qr");
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event;
    if (installBtnLabel && !env.isStandalone) {
      installBtnLabel.textContent = "Install App (1-Tap)";
    }
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    if (installBtnLabel) installBtnLabel.textContent = "Open App";
    showStatus("COURT KINGZ was added to your Home Screen.");
  });

  installBtn?.addEventListener("click", async () => {
    if (detectEnvironment().isStandalone) {
      location.assign(liveDestination);
      return;
    }
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        deferredPrompt = null;
        if (choice && choice.outcome === "accepted") {
          showStatus("Installing COURT KINGZ to your Home Screen…");
        }
      } catch {}
      return;
    }
    if (env.isIOS) {
      activateTab("ios");
      showStatus(env.isSafari ? "Tap Share ↑ in Safari, then choose 'Add to Home Screen'." : "Open court-kingz.com in Safari, then tap Share ↑ → 'Add to Home Screen'.");
    } else if (env.isAndroid) {
      activateTab("android");
      showStatus("Tap Chrome's ⋮ menu and choose 'Install app'.");
    } else {
      activateTab("qr");
      showStatus("Scan the QR code below with your phone camera to add COURT KINGZ.");
    }
    document.getElementById("ck-install-steps")?.scrollIntoView({ behavior: "smooth", block: "center" });
  });

  document.querySelectorAll("[data-platform-tab]").forEach((tab) => {
    tab.addEventListener("click", () => activateTab(tab.getAttribute("data-platform-tab")));
  });

  document.querySelectorAll("[data-preview-screen]").forEach((btn) => {
    btn.addEventListener("click", () => activatePreviewScreen(btn.getAttribute("data-preview-screen")));
  });

  copyBtn?.addEventListener("click", async () => {
    const installUrl = location.origin + "/install";
    try {
      await navigator.clipboard.writeText(installUrl);
      copyBtn.textContent = "✓ Install Link Copied";
      setTimeout(() => {
        copyBtn.textContent = "Copy Install Link";
      }, 2400);
    } catch {
      showStatus("Install URL: " + installUrl);
    }
  });

  setupWaveCanvas();
  setupWayCards();
  setupPitchVideo();
  clearGuestTokenPill();
  void loadLiveSignalRecords();
  void syncMemberSession();
  window.addEventListener("pageshow", (event) => {
    clearGuestTokenPill();
    if (!event.persisted) return;
    void loadLiveSignalRecords();
    void syncMemberSession();
  });
})();
