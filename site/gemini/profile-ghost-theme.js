/* COURT KINGZ /profile Interactive Ghost Basketball Shot Arcs Engine.
   - Renders translucent spinning Ghost Basketballs arcing into a glowing hoop both in the page background
     and inside EACH card (.ckmc-face Member Collector Card + every visible .ck-profile-edit-card).
   - Untouched ghost balls swish cleanly into the hoop with a swaying net and emerald/gold ripple.
   - Moving the cursor over or touching any flying ghost ball deflects it off track so it visibly misses.
   - Single shared rAF loop + per-card IntersectionObserver keeps GPU/CPU usage silky smooth on phones & desktop. */
(function () {
  "use strict";

  const CARD_SELECTOR = ".ckmc-face, .ck-profile-edit-card";
  const reduceMotion = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);

  const ptr = {
    active: false,
    clientX: -9999,
    clientY: -9999,
    vx: 0,
    vy: 0,
    lastT: 0,
  };

  function drawOrb(ctx, x, y, radius, inner, outer) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, radius);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawGhostBasketball(ctx, x, y, r, angle, alpha, gold, deflected) {
    if (alpha <= 0.015 || r < 2) return;
    const rgb = deflected ? "255,134,74" : gold ? "255,214,107" : "0,255,136";
    const coreRgb = deflected ? "255,218,185" : gold ? "255,244,205" : "186,255,224";

    ctx.save();
    ctx.translate(x, y);
    drawOrb(ctx, 0, 0, r * 2.05, `rgba(${rgb},${(alpha * 0.28).toFixed(3)})`, `rgba(${rgb},0)`);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.save();
    ctx.clip();

    const bodyGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.3, r * 0.1, 0, 0, r);
    bodyGrad.addColorStop(0, `rgba(${coreRgb},${(alpha * 0.32).toFixed(3)})`);
    bodyGrad.addColorStop(0.55, `rgba(${rgb},${(alpha * 0.12).toFixed(3)})`);
    bodyGrad.addColorStop(1, `rgba(${rgb},${(alpha * 0.40).toFixed(3)})`);
    ctx.fillStyle = bodyGrad;
    ctx.fillRect(-r, -r, r * 2, r * 2);

    // Classic basketball seams
    ctx.strokeStyle = `rgba(${coreRgb},${(alpha * 0.78).toFixed(3)})`;
    ctx.lineWidth = Math.max(0.9, r * 0.11);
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

    ctx.strokeStyle = `rgba(${coreRgb},${(alpha * 0.84).toFixed(3)})`;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function createArcScene(canvas, opts) {
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    const isCard = Boolean(opts.isCard);
    const isMemberCard = Boolean(opts.isMemberCard);
    const host = opts.host || null;

    let width = 0;
    let height = 0;
    let elapsed = (opts.seed || 0) * 1.7;
    let visible = true;
    let mx = 0;
    let my = 0;
    let netSway = 0;
    let netSwayVel = 0;

    const sparks = [];
    const swishes = [];

    const LANES = isCard
      ? [
          { sx: 0.06, sy: 0.90, lift: 0.32, gold: isMemberCard, scale: 1.0, depth: 1.0, speed: 0.23 },
          { sx: 0.26, sy: 0.94, lift: 0.28, gold: !isMemberCard, scale: 0.92, depth: 0.9, speed: 0.21 },
          { sx: 0.48, sy: 0.88, lift: 0.24, gold: true, scale: 0.86, depth: 0.85, speed: 0.25 },
        ]
      : [
          { sx: 0.04, sy: 0.86, lift: 0.28, gold: false, scale: 1.06, depth: 1.15, speed: 0.22 },
          { sx: 0.18, sy: 0.92, lift: 0.34, gold: true,  scale: 0.96, depth: 0.95, speed: 0.20 },
          { sx: 0.34, sy: 0.88, lift: 0.26, gold: false, scale: 1.10, depth: 1.22, speed: 0.23 },
          { sx: 0.52, sy: 0.90, lift: 0.24, gold: false, scale: 0.92, depth: 0.90, speed: 0.21 },
          { sx: 0.68, sy: 0.84, lift: 0.22, gold: true,  scale: 0.98, depth: 1.05, speed: 0.24 },
        ];

    const balls = LANES.map((lane, i) => ({
      lane,
      index: i,
      p: (i / LANES.length + (opts.seed || 0) * 0.19) % 1,
      state: "guided", // "guided" | "swish" | "deflected"
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      r: isCard ? 10 : 14,
      angle: i * 1.3 + (opts.seed || 0),
      spin: 2.3 + (i % 3) * 0.45,
      alpha: 0,
      swishT: 0,
      deflectT: 0,
      trail: [],
    }));

    function hoopPos() {
      const narrow = width < 640;
      const px = mx * (isCard ? 10 : 20) + Math.sin(elapsed * 0.36) * (isCard ? 6 : 10);
      const py = my * (isCard ? 6 : 12) + Math.cos(elapsed * 0.29) * (isCard ? 4 : 6);
      if (isCard) {
        return {
          hx: width * 0.84 + px * 0.45,
          hy: Math.max(44, Math.min(height * 0.24, 118)) + py * 0.45,
          px,
          py,
        };
      }
      return {
        hx: width * (narrow ? 0.84 : 0.90) + px * 0.5,
        hy: Math.min(height * 0.22, narrow ? 160 : 200) + py * 0.5,
        px,
        py,
      };
    }

    function arcPoints(lane, hoop) {
      const sx = lane.sx * width + hoop.px * lane.depth;
      const sy = Math.min(height * lane.sy, height - (isCard ? 16 : 28)) + hoop.py * lane.depth;
      const ex = hoop.hx;
      const ey = hoop.hy;
      const cx = (sx + ex) * 0.5;
      const cy = Math.min(sy, ey) - Math.max(isCard ? 48 : 90, height * lane.lift);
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

    function deflectBall(b, hoop, lx, ly) {
      if (b.state !== "guided") return;
      b.state = "deflected";
      b.deflectT = 0;

      const dx = b.x - lx;
      const dy = b.y - ly;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      const scaleV = isCard ? 0.72 : 1;
      let vx = (nx * 230 + Math.max(-340, Math.min(340, ptr.vx * 0.48))) * scaleV;
      let vy = (ny * 170 + Math.max(-280, Math.min(240, ptr.vy * 0.42)) - 90) * scaleV;

      // Guarantee deflection veers away from hoop so touched balls always miss
      const toHoopX = hoop.hx - b.x;
      const toHoopY = hoop.hy - b.y;
      const toHoopLen = Math.hypot(toHoopX, toHoopY) || 1;
      const align = (vx * toHoopX + vy * toHoopY) / toHoopLen;
      if (align > 50 * scaleV) {
        vx = (vx > 0 ? -Math.abs(vx) * 0.85 - 105 : vx - 120) * scaleV;
        vy -= 105 * scaleV;
      }
      if (Math.abs(vx) < 110 * scaleV) vx += (b.x <= hoop.hx ? -140 : 140) * scaleV;

      b.vx = vx;
      b.vy = vy;
      b.spin = (vx >= 0 ? 1 : -1) * 8.2;
      sparks.push({ x: b.x, y: b.y, t: 0 });
    }

    function drawHoop(hoop) {
      const { hx, hy } = hoop;
      const rimRx = isCard ? 12.5 : width < 640 ? 15 : 20;
      const rimRy = isCard ? 4.2 : width < 640 ? 5 : 6.5;

      drawOrb(ctx, hx, hy, isCard ? 54 : 150, isMemberCard ? "rgba(255,214,107,0.16)" : "rgba(0,255,136,0.15)", "rgba(0,255,136,0)");

      ctx.save();
      const bw = isCard ? 20 : width < 640 ? 26 : 36;
      const bh = isCard ? 28 : width < 640 ? 38 : 50;
      ctx.strokeStyle = isMemberCard ? "rgba(255,214,107,0.34)" : "rgba(0,255,136,0.28)";
      ctx.fillStyle = "rgba(0,255,136,0.03)";
      ctx.lineWidth = isCard ? 1.15 : 1.4;
      ctx.fillRect(hx + rimRx * 0.55, hy - bh * 0.68, bw, bh);
      ctx.strokeRect(hx + rimRx * 0.55, hy - bh * 0.68, bw, bh);

      ctx.strokeStyle = "rgba(255,214,107,0.36)";
      ctx.strokeRect(hx + rimRx * 0.78, hy - bh * 0.34, bw * 0.52, bh * 0.42);

      const sway = netSway * (isCard ? 5 : 8);
      ctx.strokeStyle = "rgba(186,255,224,0.26)";
      ctx.lineWidth = isCard ? 0.9 : 1.05;
      const netH = isCard ? 21 : 32;
      for (let k = -2; k <= 2; k++) {
        ctx.beginPath();
        ctx.moveTo(hx + k * (rimRx * 0.42), hy + rimRy * 0.5);
        ctx.quadraticCurveTo(hx + k * (rimRx * 0.28) + sway * 0.55, hy + netH * 0.55, hx + k * (rimRx * 0.22) + sway, hy + netH);
        ctx.stroke();
      }

      ctx.strokeStyle = "rgba(255,214,107,0.78)";
      ctx.lineWidth = isCard ? 1.85 : 2.2;
      ctx.beginPath();
      ctx.ellipse(hx, hy, rimRx, rimRy, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (isCard && host) {
        const rect = host.getBoundingClientRect();
        width = Math.max(0, Math.floor(rect.width));
        height = Math.max(0, Math.min(Math.floor(rect.height), 1200));
      } else {
        width = Math.max(1, Math.floor(window.innerWidth));
        height = Math.max(1, Math.floor(window.innerHeight));
      }
      if (!width || !height) return;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      step(0.001);
      draw();
    }

    function step(dt) {
      if (!width || !height) return;
      elapsed += dt;

      let localActive = false;
      let lx = -9999;
      let ly = -9999;
      let tx = 0;
      let ty = 0;

      if (ptr.active) {
        const rect = canvas.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          lx = ptr.clientX - rect.left;
          ly = ptr.clientY - rect.top;
          if (lx >= -24 && lx <= rect.width + 24 && ly >= -24 && ly <= rect.height + 24) {
            localActive = true;
            tx = (lx / rect.width - 0.5) * 2;
            ty = (ly / rect.height - 0.5) * 2;
          }
        }
      }

      mx += (tx - mx) * Math.min(1, dt * 5);
      my += (ty - my) * Math.min(1, dt * 5);

      netSwayVel += (-netSway * 38 - netSwayVel * 5.2) * dt;
      netSway += netSwayVel * dt;

      const hoop = hoopPos();
      const baseSize = isCard ? 10.5 : width < 640 ? 12.5 : 16.5;
      const hitPad = isCard ? 20 : 28;
      const maxAlpha = isCard ? (isMemberCard ? 0.52 : 0.46) : 0.56;

      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        const pts = arcPoints(b.lane, hoop);

        if (b.state === "guided") {
          b.p += dt * b.lane.speed;
          const [bx, by] = evalQuad(Math.min(1, b.p), pts);
          b.x = bx;
          b.y = by;
          b.r = (baseSize - Math.min(1, b.p) * (isCard ? 2.4 : 4)) * b.lane.scale;
          b.angle += dt * b.spin;
          const env = Math.sin(Math.min(1, b.p) * Math.PI);
          b.alpha = 0.14 + env * maxAlpha;

          b.trail.push({ x: b.x, y: b.y, r: b.r, a: b.angle });
          if (b.trail.length > 4) b.trail.shift();

          if (localActive && b.p > 0.05 && b.p < 0.92) {
            if (Math.hypot(b.x - lx, b.y - ly) <= b.r + hitPad) {
              deflectBall(b, hoop, lx, ly);
              continue;
            }
          }

          if (b.p >= 1) {
            b.state = "swish";
            b.swishT = 0;
            const [tanX, tanY] = evalQuadTangent(1, pts);
            b.vx = Math.max(-22, Math.min(22, tanX * 0.08));
            b.vy = Math.max(68, Math.min(135, Math.abs(tanY) * 0.25));
            netSwayVel += (b.vx >= 0 ? 1 : -1) * 4.0;
            swishes.push({ x: hoop.hx, y: hoop.hy, t: 0, gold: b.lane.gold });
          }
        } else if (b.state === "swish") {
          b.swishT += dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.vy += 240 * dt;
          b.angle += dt * 3;
          b.alpha = Math.max(0, maxAlpha * (1 - b.swishT / 0.52));
          if (b.swishT >= 0.52) resetBall(b);
        } else if (b.state === "deflected") {
          b.deflectT += dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.vy += 380 * dt;
          b.angle += dt * b.spin;
          b.alpha = Math.max(0, (maxAlpha + 0.2) * (1 - b.deflectT / 1.15));
          b.trail.push({ x: b.x, y: b.y, r: b.r, a: b.angle });
          if (b.trail.length > 4) b.trail.shift();
          if (b.deflectT >= 1.15 || b.y > height + 40 || b.x < -50 || b.x > width + 50) {
            resetBall(b);
          }
        }
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        sparks[i].t += dt;
        if (sparks[i].t >= 0.42) sparks.splice(i, 1);
      }
      for (let i = swishes.length - 1; i >= 0; i--) {
        swishes[i].t += dt;
        if (swishes[i].t >= 0.62) swishes.splice(i, 1);
      }
    }

    function draw() {
      if (!width || !height) return;
      ctx.clearRect(0, 0, width, height);

      const hoop = hoopPos();
      const rimRx = isCard ? 12.5 : width < 640 ? 15 : 20;
      const rimRy = isCard ? 4.2 : width < 640 ? 5 : 6.5;

      for (let i = 0; i < LANES.length; i++) {
        const lane = LANES[i];
        const pts = arcPoints(lane, hoop);
        ctx.save();
        ctx.setLineDash(isCard ? [4, 6] : [5, 8]);
        ctx.strokeStyle = lane.gold
          ? `rgba(255,214,107,${isCard ? "0.14" : "0.12"})`
          : `rgba(0,255,136,${isCard ? "0.14" : "0.13"})`;
        ctx.lineWidth = isCard ? 1.05 : 1.2;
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
          drawGhostBasketball(ctx, tr.x, tr.y, tr.r * (0.78 + frac * 0.16), tr.a, b.alpha * frac * 0.24, b.lane.gold, isDeflected);
        }
        drawGhostBasketball(ctx, b.x, b.y, b.r, b.angle, b.alpha, b.lane.gold, isDeflected);
      }

      for (let i = 0; i < swishes.length; i++) {
        const sw = swishes[i];
        const prog = sw.t / 0.62;
        const rgb = sw.gold ? "255,214,107" : "0,255,136";
        ctx.strokeStyle = `rgba(${rgb},${((1 - prog) * 0.56).toFixed(3)})`;
        ctx.lineWidth = isCard ? 1.4 : 1.7;
        ctx.beginPath();
        ctx.ellipse(sw.x, sw.y, rimRx + prog * (isCard ? 20 : 30), rimRy + prog * (isCard ? 8 : 12), 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      for (let i = 0; i < sparks.length; i++) {
        const sp = sparks[i];
        const prog = sp.t / 0.42;
        ctx.strokeStyle = `rgba(255,144,82,${((1 - prog) * 0.7).toFixed(3)})`;
        ctx.lineWidth = isCard ? 1.6 : 2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, (isCard ? 7 : 10) + prog * (isCard ? 18 : 28), 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    return {
      canvas,
      host,
      isCard,
      resize,
      step,
      draw,
      get visible() {
        return visible && (!host || (!host.hidden && host.isConnected));
      },
      set visible(v) {
        visible = Boolean(v);
      },
    };
  }

  const scenes = new Map();
  let seedCounter = 1;
  let rafId = 0;
  let lastTs = 0;
  let io = null;
  let ro = null;

  function mountCard(card) {
    if (!card || scenes.has(card)) return;
    let canvas = card.querySelector(":scope > .ck-card-ghost-canvas");
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.className = "ck-card-ghost-canvas";
      canvas.setAttribute("aria-hidden", "true");
      canvas.setAttribute("data-card-ghost-arc", "1");
      card.prepend(canvas);
    }
    const scene = createArcScene(canvas, {
      isCard: true,
      isMemberCard: card.classList.contains("ckmc-face"),
      host: card,
      seed: seedCounter++,
    });
    if (!scene) return;
    scenes.set(card, scene);
    scene.resize();
    if (io) io.observe(card);
    if (ro) ro.observe(card);
  }

  function scanCards() {
    // Prune detached cards (e.g. after member-card.js re-renders on spin)
    for (const [key, sc] of scenes.entries()) {
      if (sc.isCard && (!key.isConnected || !sc.canvas.isConnected)) {
        if (io) io.unobserve(key);
        if (ro) ro.unobserve(key);
        scenes.delete(key);
      }
    }
    document.querySelectorAll(CARD_SELECTOR).forEach(mountCard);
  }

  function tick(now) {
    if (reduceMotion || document.hidden) {
      rafId = 0;
      return;
    }
    const dt = lastTs ? Math.min(0.05, (now - lastTs) / 1000) : 0.016;
    lastTs = now;
    for (const sc of scenes.values()) {
      if (!sc.visible) continue;
      sc.step(dt);
      sc.draw();
    }
    rafId = window.requestAnimationFrame(tick);
  }

  function syncLoop() {
    if (!reduceMotion && !document.hidden) {
      if (!rafId) {
        lastTs = 0;
        rafId = window.requestAnimationFrame(tick);
      }
    } else if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function onPointer(e) {
    const now = performance.now();
    const dt = Math.max(0.008, (now - ptr.lastT) / 1000);
    if (ptr.active && dt < 0.25) {
      ptr.vx = (e.clientX - ptr.clientX) / dt;
      ptr.vy = (e.clientY - ptr.clientY) / dt;
    } else {
      ptr.vx = 0;
      ptr.vy = 0;
    }
    ptr.clientX = e.clientX;
    ptr.clientY = e.clientY;
    ptr.lastT = now;
    ptr.active = true;
  }

  function clearPointer() {
    ptr.active = false;
  }

  function init() {
    if (!document.body?.classList.contains("ck-profile-ghost-theme")) return;

    // 1. Page ambient Ghost Basketball Shot Arcs canvas
    let bg = document.querySelector(".ck-profile-ghost-bg");
    if (!bg) {
      bg = document.createElement("canvas");
      bg.className = "ck-profile-ghost-bg";
      bg.setAttribute("aria-hidden", "true");
      bg.setAttribute("data-profile-ghost-bg", "1");
      document.body.prepend(bg);
    }
    const bgScene = createArcScene(bg, { isCard: false, seed: 0 });
    if (bgScene) {
      scenes.set(bg, bgScene);
      bgScene.resize();
    }

    // 2. Observers for per-card visibility & resizing
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          const sc = scenes.get(entry.target);
          if (sc) sc.visible = entry.isIntersecting;
        }
      }, { threshold: 0.01 });
    }
    if ("ResizeObserver" in window) {
      ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const sc = scenes.get(entry.target);
          if (sc) sc.resize();
        }
      });
    }

    // 3. Attach Ghost Shot Arcs to the Member Collector Card and all Profile Hub cards
    scanCards();

    const main = document.querySelector("main.ck-profile-page-wrap");
    if (main && typeof MutationObserver !== "undefined") {
      new MutationObserver(() => {
        scanCards();
        for (const sc of scenes.values()) {
          if (sc.isCard) sc.resize();
        }
      }).observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
    }

    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("pointerleave", clearPointer, { passive: true });
    window.addEventListener("resize", () => {
      for (const sc of scenes.values()) sc.resize();
    }, { passive: true });
    document.addEventListener("visibilitychange", syncLoop);

    syncLoop();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
