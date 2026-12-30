/* COURT KINGZ 3D Challenge Lobby runtime controller.
   - Syncs real live tokens, best streak, official level, coins, and sound state into the 3D Lobby HUD & Milestones.
   - Wires all 3D Lobby rail buttons, square tiles, and game room cards to real live controls (no fake stats or stub actions).
   - Docks the real live .lc-chat panel cleanly in the right 3D Lobby column on desktop, and restores it inside .sa-arena on Full Screen or mobile. */
(function () {
  "use strict";

  const DESKTOP_BP = 1180;
  const HOOP_KEY = "ck.hoop.v1";

  const qs = (sel, root = document) => root.querySelector(sel);
  const qsa = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  // Written only when it really changes. A change wakes the watcher below, so writing the same thing again would keep it running for ever.
  const setText = (el, text) => { if (el && el.textContent !== text) el.textContent = text; };
  const setBar = (el, pct) => { if (el && el.style.getPropertyValue("--pct") !== pct) el.style.setProperty("--pct", pct); };
  const setClass = (el, name, on) => { if (el.classList.contains(name) !== on) el.classList.toggle(name, on); };
  const desktop = window.matchMedia(`(min-width: ${DESKTOP_BP}px)`);

  function readHoopStats() {
    let tokens = 0;
    let best = 0;
    let mute = false;
    try {
      const raw = JSON.parse(localStorage.getItem(HOOP_KEY) || "{}") || {};
      if (Number.isSafeInteger(raw.tokens) && raw.tokens >= 0) tokens = raw.tokens;
      if (Number.isSafeInteger(raw.best) && raw.best >= 0) best = raw.best;
      mute = raw.mute === true;
    } catch (_) {}

    // Also inspect live DOM score bar for immediate in-flight updates
    const score = qs(".sa-score");
    if (score) {
      const bestMatch = /Best\s+(\d+)/i.exec(score.textContent || "");
      if (bestMatch) best = Math.max(best, Number(bestMatch[1]) || 0);
      const soundBtn = qs('[data-hoop="sound"]', score);
      if (soundBtn) mute = soundBtn.getAttribute("aria-pressed") === "false";
    }
    return { tokens, best, mute };
  }

  function readOfficialLevel() {
    const ball = qs(".sa-ball");
    const own = Number(ball?.dataset?.own || 0);
    if (own >= 1 && own <= 10) return own;

    const status = qs("#hud-level-status")?.textContent || "";
    const statusMatch = /LEVEL\s+(\d+)/i.exec(status);
    if (statusMatch) return Math.min(10, Math.max(1, Number(statusMatch[1])));

    const settled = qs("#sa-settled-level")?.textContent || "";
    const settledMatch = /Level\s+(\d+)/i.exec(settled);
    if (settledMatch) return Math.min(10, Math.max(1, Number(settledMatch[1])));

    return 0;
  }

  function syncTelemetry() {
    const { tokens, best, mute } = readHoopStats();
    const level = readOfficialLevel();

    // Level HUD & Milestone
    const hudLevel = qs("[data-lobby-level-text]");
    setText(hudLevel, level ? `Level ${level} / 10` : "10 Levels");

    const achLevelVal = qs("[data-lobby-ach-level-val]");
    const achLevelBar = qs("[data-lobby-ach-level-bar]");
    setText(achLevelVal, level ? `${level} / 10` : "— / 10");
    setBar(achLevelBar, `${Math.min(100, Math.max(level ? 10 : 6, level * 10))}%`);

    // Hot Streak Milestone
    const achStreakVal = qs("[data-lobby-ach-streak-val]");
    const achStreakBar = qs("[data-lobby-ach-streak-bar]");
    setText(achStreakVal, `${best} / 10`);
    setBar(achStreakBar, `${Math.min(100, Math.max(best ? 10 : 4, best * 10))}%`);

    // Token Vault HUD & Milestone (target milestone next 1,000 tokens)
    const target = Math.max(1000, Math.ceil((tokens + 1) / 1000) * 1000);
    const pct = tokens > 0 ? Math.min(100, Math.max(6, Math.round((tokens / target) * 100))) : 4;
    const tokFormatted = tokens.toLocaleString("en-US");
    const targetFormatted = target.toLocaleString("en-US");

    qsa("[data-lobby-tokens-val]").forEach((el) => setText(el, tokFormatted));
    const hudTokBar = qs("[data-lobby-tokens-bar]");
    setBar(hudTokBar, `${pct}%`);

    const achTokVal = qs("[data-lobby-ach-tokens-val]");
    const achTokBar = qs("[data-lobby-ach-tokens-bar]");
    setText(achTokVal, `${tokFormatted} / ${targetFormatted}`);
    setBar(achTokBar, `${pct}%`);

    // Coins pill mirrors real #header-balance when visible
    const coinPill = qs("[data-lobby-coins-text]");
    const headerBal = qs("#header-balance")?.textContent?.trim() || "";
    const isGuest = document.documentElement.classList.contains("ck-guest");
    if (coinPill) {
      if (!isGuest && headerBal && headerBal !== "—") {
        setText(coinPill, `$${headerBal} Coins`);
      } else {
        setText(coinPill, isGuest ? "Free Play" : "Play Coins");
      }
    }

    // Sound pill mirrors real sound button
    const hudSound = qs('[data-lobby-action="sound"]');
    if (hudSound) {
      if (hudSound.getAttribute("aria-pressed") !== String(!mute)) hudSound.setAttribute("aria-pressed", String(!mute));
      setText(qs("span", hudSound), mute ? "Sound Off" : "Sound On");
    }
  }

  function syncChatDock() {
    const arena = qs(".sa-arena");
    const dock = qs("[data-lobby-chat-dock]");
    const slot = qs("[data-lobby-chat-slot]");
    if (!arena || !dock || !slot) return;

    const chat = qs(".lc-chat");
    const isFull = arena.classList.contains("is-full");
    const isDesktop = desktop.matches;
    const shouldDock = Boolean(chat && isDesktop && !isFull);

    if (shouldDock) {
      if (chat.parentElement !== slot) {
        slot.appendChild(chat);
      }
      setClass(dock, "has-live-chat", true);
      setClass(dock, "is-mobile-hidden", false);
    } else {
      if (chat && chat.parentElement === slot) {
        const anchor = qs(".lc-tab", arena) || qs(".sa-full", arena) || qs(".canvas-shell", arena);
        if (anchor) anchor.after(chat);
        else arena.appendChild(chat);
      }
      setClass(dock, "has-live-chat", false);
      // On mobile/tablet, avoid showing a redundant empty dock card when live chat is already visible inside .sa-arena
      setClass(dock, "is-mobile-hidden", Boolean(chat && !isDesktop));
    }
    placeLadderStatus();
  }

  function chatIsShowing(chat) {
    if (!chat || chat.hidden) return false;
    const style = getComputedStyle(chat);
    if (style.display === "none" || style.visibility === "hidden") return false;
    const box = chat.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  }

  // One status block follows the chat the member can actually see.
  let placingStatus = false;
  function placeLadderStatus() {
    if (placingStatus) return;
    const status = qs("[data-ladder-combined]");
    const dock = qs("[data-lobby-chat-dock]");
    const arena = qs(".sa-arena");
    const chat = qs(".lc-chat");
    if (!status || !dock) return;

    const chatInArena = Boolean(chat && arena && arena.contains(chat) && chatIsShowing(chat) && !desktop.matches);
    const anchor = chatInArena ? chat : dock;
    if (anchor.previousElementSibling === status) return;
    placingStatus = true;
    try { anchor.before(status); }
    finally { placingStatus = false; }
  }

  function setActiveNav(key) {
    qsa(".ck-lobby-nav-item[data-lobby-nav]").forEach((el) => {
      el.classList.toggle("is-active", el.dataset.lobbyNav === key);
    });
  }

  function scrollToTarget(sel) {
    const target = qs(sel);
    if (!target) return;
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function handleLobbyAction(action) {
    if (action === "all-games") {
      const btn = qs('.sa-score [data-hoop="games"]');
      if (btn) btn.click();
      else scrollToTarget(".sa-arena");
      setActiveNav("games");
      return;
    }
    if (action === "fullscreen") {
      const fullBtn = qs(".sa-arena .sa-full");
      if (fullBtn) fullBtn.click();
      else scrollToTarget(".canvas-shell");
      setActiveNav("straight-shot");
      return;
    }
    if (action === "sound") {
      const soundBtn = qs('.sa-score [data-hoop="sound"]');
      if (soundBtn) {
        soundBtn.click();
        setTimeout(syncTelemetry, 60);
      }
      return;
    }
    if (action === "arena") {
      scrollToTarget(".sa-arena");
      setActiveNav("arena");
      return;
    }
    if (action === "chest") {
      scrollToTarget("[data-ladder-picker]");
      setActiveNav("arena");
      return;
    }
    if (action === "picks") {
      scrollToTarget(".ladder-last-three");
      setActiveNav("picks");
      return;
    }
    if (action === "leaderboard") {
      scrollToTarget("[data-rocket-ladder-board]");
      setActiveNav("leaderboard");
      return;
    }
  }

  function bind3DTilt() {
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    qsa(".ck-lobby-tile, .ck-lobby-game-card").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        if (e.pointerType === "touch") return;
        const r = card.getBoundingClientRect();
        if (!r.width || !r.height) return;
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty("--rx", `${(-y * 8).toFixed(2)}deg`);
        card.style.setProperty("--ry", `${(x * 8).toFixed(2)}deg`);
      });
      card.addEventListener("pointerleave", () => {
        card.style.removeProperty("--rx");
        card.style.removeProperty("--ry");
      });
    });
  }

  function setupLobbyGhostArcs() {
    if (qs(".ck-lobby-ghost-canvas")) return;
    const canvas = document.createElement("canvas");
    canvas.className = "ck-lobby-ghost-canvas";
    canvas.setAttribute("aria-hidden", "true");
    document.body.prepend(canvas);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduceMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    let width = 0;
    let height = 0;
    let rafId = 0;
    let lastTs = 0;
    let elapsed = 0;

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
      { sx: 0.04, sy: 0.86, lift: 0.28, gold: false, scale: 1.05, depth: 1.15, speed: 0.22 },
      { sx: 0.18, sy: 0.92, lift: 0.34, gold: true,  scale: 0.95, depth: 0.95, speed: 0.20 },
      { sx: 0.34, sy: 0.88, lift: 0.26, gold: false, scale: 1.10, depth: 1.22, speed: 0.23 },
      { sx: 0.52, sy: 0.90, lift: 0.24, gold: false, scale: 0.92, depth: 0.90, speed: 0.21 },
      { sx: 0.68, sy: 0.84, lift: 0.22, gold: true,  scale: 0.98, depth: 1.05, speed: 0.24 },
    ];

    const balls = LANES.map((lane, i) => ({
      lane,
      index: i,
      p: i / LANES.length,
      state: "guided",
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      r: 14,
      angle: i * 1.25,
      spin: 2.3 + (i % 3) * 0.45,
      alpha: 0,
      swishT: 0,
      deflectT: 0,
      trail: [],
    }));

    const arena = qs(".sa-arena");
    let inView = true;
    function shouldRun() {
      const full = Boolean(qs(".sa-arena.is-full"));
      return !reduceMotion && !document.hidden && !full && inView;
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

    // The frame the hoop hangs on is measured a few times a second. Measuring it in every frame kept the phone busy.
    const slot = qs(".tb-slot");
    let hang = null;
    let hungAt = -1e9;
    function hangSpot(narrow) {
      const now = performance.now();
      if (hang && now - hungAt < 250) return hang;
      hungAt = now;
      let hx = width * (narrow ? 0.80 : 0.68);
      let hy = narrow ? 185 : 210;
      if (slot) {
        const sr = slot.getBoundingClientRect();
        const cr = canvas.getBoundingClientRect();
        if (sr.width > 0) {
          // Sit the glowing hoop right along the upper-right of the translucent Token Leaders frame
          hx = Math.min(width - (narrow ? 68 : 95), (sr.left - cr.left) + sr.width * (narrow ? 0.72 : 1.08));
          hy = Math.max(125, (sr.top - cr.top) + sr.height * (narrow ? 0.45 : 0.34));
        }
      }
      hang = { hx, hy };
      return hang;
    }

    function hoopPos() {
      const narrow = width < 640;
      const px = mx * 18 + Math.sin(elapsed * 0.36) * 10;
      const py = my * 10 + Math.cos(elapsed * 0.29) * 6;
      const { hx, hy } = hangSpot(narrow);
      return {
        hx: hx + px * 0.5,
        hy: hy + py * 0.5,
        px,
        py,
      };
    }

    function arcPoints(lane, hoop) {
      const narrow = width < 640;
      const sx = lane.sx * width * (narrow ? 0.82 : 0.68) + hoop.px * lane.depth;
      const sy = Math.min(height * 0.84, height - 30) + hoop.py * lane.depth;
      const ex = hoop.hx;
      const ey = hoop.hy;
      const cx = (sx + ex) * 0.5;
      const cy = Math.min(sy, ey) - Math.max(85, height * (narrow ? lane.lift * 0.9 : lane.lift * 0.78));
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
      b.spin = 2.3 + (b.index % 3) * 0.45;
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

      let vx = nx * 235 + Math.max(-340, Math.min(340, ptrVx * 0.5));
      let vy = ny * 175 + Math.max(-300, Math.min(240, ptrVy * 0.42)) - 95;

      const toHoopX = hoop.hx - b.x;
      const toHoopY = hoop.hy - b.y;
      const toHoopLen = Math.hypot(toHoopX, toHoopY) || 1;
      const align = (vx * toHoopX + vy * toHoopY) / toHoopLen;
      if (align > 60) {
        vx = vx > 0 ? -Math.abs(vx) * 0.85 - 110 : vx - 130;
        vy -= 115;
      }
      if (Math.abs(vx) < 120) vx += (b.x <= hoop.hx ? -150 : 150);

      b.vx = vx;
      b.vy = vy;
      b.spin = (vx >= 0 ? 1 : -1) * 8.2;
      sparks.push({ x: b.x, y: b.y, t: 0 });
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
      drawOrb(0, 0, r * 2.1, `rgba(${rgb},${(alpha * 0.28).toFixed(3)})`, `rgba(${rgb},0)`);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.save();
      ctx.clip();

      const bodyGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.1, 0, 0, r);
      bodyGrad.addColorStop(0, `rgba(${coreRgb},${(alpha * 0.3).toFixed(3)})`);
      bodyGrad.addColorStop(0.55, `rgba(${rgb},${(alpha * 0.11).toFixed(3)})`);
      bodyGrad.addColorStop(1, `rgba(${rgb},${(alpha * 0.38).toFixed(3)})`);
      ctx.fillStyle = bodyGrad;
      ctx.fillRect(-r, -r, r * 2, r * 2);

      ctx.strokeStyle = `rgba(${coreRgb},${(alpha * 0.76).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, r * 0.11);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
      ctx.moveTo(0, -r); ctx.lineTo(0, r);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(-r * 0.92, 0, r * 0.78, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.92, 0, r * 0.78, Math.PI * 0.58, Math.PI * 1.42);
      ctx.stroke();
      ctx.restore();

      ctx.strokeStyle = `rgba(${coreRgb},${(alpha * 0.82).toFixed(3)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function drawHoop(hoop) {
      const { hx, hy } = hoop;
      const narrow = width < 640;
      const rimRx = narrow ? 15 : 20;
      const rimRy = narrow ? 5 : 6.5;

      drawOrb(hx, hy, narrow ? 96 : 165, "rgba(0,255,136,0.14)", "rgba(0,255,136,0)");
      ctx.save();
      const bw = narrow ? 26 : 36;
      const bh = narrow ? 38 : 50;
      ctx.strokeStyle = "rgba(0,255,136,0.25)";
      ctx.fillStyle = "rgba(0,255,136,0.03)";
      ctx.lineWidth = 1.4;
      ctx.fillRect(hx + rimRx * 0.55, hy - bh * 0.68, bw, bh);
      ctx.strokeRect(hx + rimRx * 0.55, hy - bh * 0.68, bw, bh);
      ctx.strokeStyle = "rgba(255,214,107,0.32)";
      ctx.strokeRect(hx + rimRx * 0.78, hy - bh * 0.34, bw * 0.52, bh * 0.42);

      const sway = netSway * 8;
      ctx.strokeStyle = "rgba(186,255,224,0.24)";
      ctx.lineWidth = 1;
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(hx + k * (rimRx * 0.42), hy + rimRy * 0.5);
        ctx.quadraticCurveTo(hx + k * (rimRx * 0.28) + sway * 0.55, hy + 18, hx + k * (rimRx * 0.22) + sway, hy + 32);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,214,107,0.72)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(hx, hy, rimRx, rimRy, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function step(dt) {
      elapsed += dt;
      mx += (tx - mx) * Math.min(1, dt * 5);
      my += (ty - my) * Math.min(1, dt * 5);

      netSwayVel += (-netSway * 38 - netSwayVel * 5.2) * dt;
      netSway += netSwayVel * dt;

      const hoop = hoopPos();
      const narrow = width < 640;
      const baseSize = narrow ? 12.5 : 16.5;
      const hitPad = narrow ? 24 : 30;

      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        const pts = arcPoints(b.lane, hoop);

        if (b.state === "guided") {
          b.p += dt * b.lane.speed;
          const [bx, by] = evalQuad(Math.min(1, b.p), pts);
          b.x = bx;
          b.y = by;
          b.r = (baseSize - Math.min(1, b.p) * (narrow ? 3 : 4.5)) * b.lane.scale;
          b.angle += dt * b.spin;
          const env = Math.sin(Math.min(1, b.p) * Math.PI);
          b.alpha = 0.16 + env * 0.56;

          b.trail.push({ x: b.x, y: b.y, r: b.r, a: b.angle });
          if (b.trail.length > 5) b.trail.shift();

          if (ptrActive && b.p > 0.04 && b.p < 0.93) {
            if (Math.hypot(b.x - ptrX, b.y - ptrY) <= b.r + hitPad) {
              deflectBall(b, hoop);
              continue;
            }
          }

          if (b.p >= 1) {
            b.state = "swish";
            b.swishT = 0;
            const [tanX, tanY] = evalQuadTangent(1, pts);
            b.vx = Math.max(-26, Math.min(26, tanX * 0.08));
            b.vy = Math.max(80, Math.min(155, Math.abs(tanY) * 0.25));
            netSwayVel += (b.vx >= 0 ? 1 : -1) * 4.2;
            swishes.push({ x: hoop.hx, y: hoop.hy, t: 0, gold: b.lane.gold });
          }
        } else if (b.state === "swish") {
          b.swishT += dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.vy += 260 * dt;
          b.angle += dt * 3;
          b.alpha = Math.max(0, 0.65 * (1 - b.swishT / 0.55));
          if (b.swishT >= 0.55) resetBall(b);
        } else if (b.state === "deflected") {
          b.deflectT += dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.vy += 420 * dt;
          b.angle += dt * b.spin;
          b.alpha = Math.max(0, 0.8 * (1 - b.deflectT / 1.25));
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

      for (let i = 0; i < LANES.length; i++) {
        const lane = LANES[i];
        const pts = arcPoints(lane, hoop);
        ctx.save();
        ctx.setLineDash([5, 8]);
        ctx.strokeStyle = lane.gold ? "rgba(255,214,107,0.12)" : "rgba(0,255,136,0.13)";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(pts.sx, pts.sy);
        ctx.quadraticCurveTo(pts.cx, pts.cy, pts.ex, pts.ey);
        ctx.stroke();
        ctx.restore();
      }

      drawHoop(hoop);

      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        const isDeflected = b.state === "deflected";
        for (let k = 0; k < b.trail.length - 1; k++) {
          const tr = b.trail[k];
          const frac = (k + 1) / b.trail.length;
          drawGhostBasketball(tr.x, tr.y, tr.r * (0.78 + frac * 0.16), tr.a, b.alpha * frac * 0.22, b.lane.gold, isDeflected);
        }
        drawGhostBasketball(b.x, b.y, b.r, b.angle, b.alpha, b.lane.gold, isDeflected);
      }

      for (let i = 0; i < swishes.length; i++) {
        const sw = swishes[i];
        const prog = sw.t / 0.65;
        const rgb = sw.gold ? "255,214,107" : "0,255,136";
        ctx.strokeStyle = `rgba(${rgb},${((1 - prog) * 0.56).toFixed(3)})`;
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.ellipse(sw.x, sw.y, (narrow ? 15 : 20) + prog * 30, (narrow ? 5 : 6.5) + prog * 12, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let i = 0; i < sparks.length; i++) {
        const sp = sparks[i];
        const prog = sp.t / 0.45;
        ctx.strokeStyle = `rgba(255,144,82,${((1 - prog) * 0.68).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 10 + prog * 28, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      hang = null;
      let bandH = 620;
      if (slot) {
        const sr = slot.getBoundingClientRect();
        bandH = Math.max(520, Math.min(760, Math.round(sr.bottom + window.scrollY + 80)));
      }
      canvas.style.height = bandH + "px";
      width = Math.max(1, Math.floor(document.documentElement.clientWidth || window.innerWidth));
      height = bandH;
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
      tx = (x / Math.max(1, width) - 0.5) * 2;
      ty = (y / Math.max(1, height) - 0.5) * 2;
    }

    function clearPointer() {
      ptrActive = false;
      tx = 0;
      ty = 0;
    }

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

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("pointerleave", clearPointer, { passive: true });
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", syncLoop);

    if (arena && typeof MutationObserver !== "undefined") {
      new MutationObserver(syncLoop).observe(arena, { attributes: true, attributeFilter: ["class"] });
    }
    // Nobody sees the balls once the page is scrolled past them.
    if (typeof IntersectionObserver !== "undefined") {
      new IntersectionObserver((entries) => { inView = entries[entries.length - 1].isIntersecting; syncLoop(); }).observe(canvas);
    }

    resize();
    syncLoop();
  }

  function init() {
    document.addEventListener("click", (e) => {
      const trigger = e.target.closest?.("[data-lobby-action]");
      if (!trigger) return;
      const action = trigger.dataset.lobbyAction;
      if (!action) return;
      e.preventDefault();
      handleLobbyAction(action);
    });

    bind3DTilt();
    setupLobbyGhostArcs();
    syncTelemetry();
    syncChatDock();

    let queued = false;
    const scheduleSync = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        syncTelemetry();
        syncChatDock();
      });
    };

    const page = qs(".sa-page");
    if (page && typeof MutationObserver !== "undefined") {
      new MutationObserver(scheduleSync).observe(page, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["class", "data-own", "aria-pressed", "hidden"],
      });
    }
    if (typeof MutationObserver !== "undefined") {
      new MutationObserver(scheduleSync).observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }

    window.addEventListener("resize", scheduleSync, { passive: true });
    window.addEventListener("storage", (e) => {
      if (e.key === HOOP_KEY) scheduleSync();
    });
    setInterval(syncTelemetry, 3000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
