/* COURT KINGZ — 3D Neon TV Mode & 3D Ladder Challenge Court Controller
   Enhances TV Mode with neon 3D broadcast styling and mounts the 3D Ladder Challenge
   Court View inside View 2 (.ck-tv-ladder-split):
   - Left: All live Ladder Challenge bets with progress & hit glow
   - Center: Unique 3D neon shot-chart-style basketball court where a 3D spinning
     basketball swoops into the hoop every time a Ladder Challenge bet gains a stat
   - Right: Shared live TV Watch & Scoreboard Box (.bla-tvb)
   - Sound Alert: Faint Coin chime OR Basketball Net Swoosh (Web Audio, user-consented only) */
(function (root) {
  const SOUND_KEY = "ck.tv3d.soundMode"; // 'swoosh' | 'coin' | 'off'
  const ZONES = [
    { id: "rim", label: "RIM", x: 0.5, y: 0.34, color: "#00e89a" },
    { id: "paint", label: "PAINT", x: 0.5, y: 0.52, color: "#22d3ee" },
    { id: "leftCorner", label: "L CORNER 3", x: 0.14, y: 0.44, color: "#ff4a4a" },
    { id: "rightCorner", label: "R CORNER 3", x: 0.86, y: 0.44, color: "#ff4a4a" },
    { id: "mid", label: "MID-RANGE", x: 0.28, y: 0.64, color: "#f4c968" },
    { id: "atb3", label: "ATB 3", x: 0.72, y: 0.78, color: "#a855f7" },
  ];

  let soundMode = "swoosh";
  let audioUnlocked = false;
  let audioCtx = null;

  try {
    const saved = root.localStorage && root.localStorage.getItem(SOUND_KEY);
    if (saved === "swoosh" || saved === "coin" || saved === "off") soundMode = saved;
  } catch {}

  function isTvMode() {
    const q = (location.search || "") + "&" + (location.hash || "").replace(/^[^?]*\?/, "&");
    return /[?&]tv=1(&|$)/.test(q) || Boolean(document.querySelector(".tv-frame, .tv-wrap, .ck-tv-ladder-split"));
  }

  function unlockAudioFromGesture() {
    audioUnlocked = true;
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
    } catch {}
  }

  function playStatAlertSound(modeOverride) {
    const mode = modeOverride || soundMode;
    if (mode === "off" || !audioUnlocked) return;
    try {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return;
      if (!audioCtx) audioCtx = new AC();
      if (audioCtx.state === "suspended") audioCtx.resume().catch(() => {});
      const now = audioCtx.currentTime;

      if (mode === "coin") {
        // Faint bright coin collect chime (B5 -> E6, gentle TV-friendly volume)
        const freqs = [987.77, 1318.51];
        freqs.forEach((freq, idx) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(freq, now + idx * 0.075);
          gain.gain.setValueAtTime(0.0001, now + idx * 0.075);
          gain.gain.exponentialRampToValueAtTime(0.085, now + idx * 0.075 + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.075 + 0.24);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now + idx * 0.075);
          osc.stop(now + idx * 0.075 + 0.26);
        });
      } else {
        // Basketball net swoosh (filtered noise sweep + soft rim pop)
        const dur = 0.28;
        const buf = audioCtx.createBuffer(1, Math.floor(audioCtx.sampleRate * dur), audioCtx.sampleRate);
        const ch = buf.getChannelData(0);
        for (let i = 0; i < ch.length; i++) {
          const t = i / ch.length;
          ch[i] = (Math.random() * 2 - 1) * Math.sin(t * Math.PI);
        }
        const noise = audioCtx.createBufferSource();
        noise.buffer = buf;
        const filter = audioCtx.createBiquadFilter();
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(1450, now);
        filter.frequency.exponentialRampToValueAtTime(420, now + dur);
        filter.Q.value = 1.6;
        const gain = audioCtx.createGain();
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.14, now + 0.045);
        gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
        noise.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        noise.start(now);
        noise.stop(now + dur + 0.02);
      }
    } catch {}
  }

  function create3DCourtRenderer(canvas, calloutEl) {
    const ctx = canvas.getContext("2d");
    let animId = 0;
    let swoops = [];
    let sparks = [];
    let netWave = 0;
    let activeZoneId = "rim";
    let calloutTimer = 0;

    function resize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, root.devicePixelRatio || 1);
      const w = Math.max(300, Math.round(rect.width * dpr));
      const h = Math.max(280, Math.round(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }

    function project(u, v, w, h) {
      // Trapezoidal 3D half-court perspective matching the Shot Chart aesthetic
      const topY = h * 0.25;
      const botY = h * 0.91;
      const y = topY + (botY - topY) * v;
      const spread = 0.6 + 0.4 * v;
      const x = w * 0.5 + (u - 0.5) * w * 0.86 * spread;
      return [x, y];
    }

    function launchSwoop(info) {
      const zone = ZONES.find((z) => z.id === info?.zone) || ZONES[Math.floor(Math.random() * ZONES.length)];
      activeZoneId = zone.id;
      swoops.push({
        t: 0,
        dur: 0.92,
        fromU: zone.x,
        fromV: zone.y,
        color: zone.color,
        swished: false,
        spin: 0,
        label: info?.label || "+1 STAT",
      });
      if (calloutEl) {
        calloutEl.textContent = "🏀 " + (info?.label || "STAT HIT · SWISH!");
        calloutEl.classList.add("is-show");
        clearTimeout(calloutTimer);
        calloutTimer = setTimeout(() => calloutEl.classList.remove("is-show"), 2600);
      }
      playStatAlertSound();
    }

    function drawCourt(w, h, now) {
      // Background neon glow
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.22, 10, w * 0.5, h * 0.55, w * 0.72);
      bg.addColorStop(0, "rgba(0, 232, 154, 0.16)");
      bg.addColorStop(0.5, "rgba(10, 17, 28, 0.92)");
      bg.addColorStop(1, "#04070d");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // 3D Hardwood / Graffiti Floor Slab
      const tl = project(0, 0, w, h);
      const tr = project(1, 0, w, h);
      const br = project(1, 1, w, h);
      const bl = project(0, 1, w, h);

      // Slab side bevel (3D thickness)
      ctx.beginPath();
      ctx.moveTo(bl[0], bl[1]);
      ctx.lineTo(br[0], br[1]);
      ctx.lineTo(br[0], br[1] + h * 0.045);
      ctx.lineTo(bl[0], bl[1] + h * 0.045);
      ctx.closePath();
      ctx.fillStyle = "#141c2b";
      ctx.fill();
      ctx.strokeStyle = "rgba(34, 211, 238, 0.45)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Main Court Surface
      const floorGrad = ctx.createLinearGradient(0, tl[1], 0, bl[1]);
      floorGrad.addColorStop(0, "#101b29");
      floorGrad.addColorStop(0.55, "#0b131e");
      floorGrad.addColorStop(1, "#080d14");
      ctx.beginPath();
      ctx.moveTo(tl[0], tl[1]);
      ctx.lineTo(tr[0], tr[1]);
      ctx.lineTo(br[0], br[1]);
      ctx.lineTo(bl[0], bl[1]);
      ctx.closePath();
      ctx.fillStyle = floorGrad;
      ctx.fill();
      ctx.strokeStyle = "rgba(0, 232, 154, 0.65)";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Glowing Paint / Key
      const kl1 = project(0.35, 0, w, h);
      const kr1 = project(0.65, 0, w, h);
      const kr2 = project(0.65, 0.48, w, h);
      const kl2 = project(0.35, 0.48, w, h);
      ctx.beginPath();
      ctx.moveTo(kl1[0], kl1[1]);
      ctx.lineTo(kr1[0], kr1[1]);
      ctx.lineTo(kr2[0], kr2[1]);
      ctx.lineTo(kl2[0], kl2[1]);
      ctx.closePath();
      ctx.fillStyle = "rgba(225, 6, 0, 0.22)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255, 74, 74, 0.78)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // 3-Point Neon Arc
      ctx.beginPath();
      for (let i = 0; i <= 32; i++) {
        const a = Math.PI * (0.08 + (i / 32) * 0.84);
        const u = 0.5 - Math.cos(a) * 0.44;
        const v = 0.06 + Math.sin(a) * 0.74;
        const [px, py] = project(u, v, w, h);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = "rgba(34, 211, 238, 0.8)";
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Glowing Shot-Chart Zone Nodes
      for (const z of ZONES) {
        const [zx, zy] = project(z.x, z.y, w, h);
        const isHot = z.id === activeZoneId;
        const pulse = isHot ? 1 + 0.14 * Math.sin(now * 0.008) : 1;
        ctx.beginPath();
        ctx.ellipse(zx, zy, w * 0.055 * pulse, h * 0.022 * pulse, 0, 0, Math.PI * 2);
        ctx.fillStyle = isHot ? "rgba(0, 232, 154, 0.26)" : "rgba(255, 255, 255, 0.05)";
        ctx.fill();
        ctx.strokeStyle = isHot ? "#00e89a" : "rgba(255, 255, 255, 0.18)";
        ctx.lineWidth = isHot ? 2 : 1;
        ctx.stroke();
      }

      // 3D Glass Backboard & Glowing Rim
      const hoopX = w * 0.5;
      const boardY = h * 0.14;
      const boardW = w * 0.22;
      const boardH = h * 0.12;
      const rimY = h * 0.235;
      const rimRx = w * 0.044;
      const rimRy = h * 0.014;

      // Support stanchion
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(hoopX, h * 0.04);
      ctx.lineTo(hoopX, boardY);
      ctx.stroke();

      // Glass backboard
      ctx.fillStyle = "rgba(186, 230, 253, 0.12)";
      ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(hoopX - boardW / 2, boardY, boardW, boardH, 6);
      ctx.fill();
      ctx.stroke();

      // Shooter's square
      ctx.strokeStyle = "#ff4a4a";
      ctx.lineWidth = 2;
      ctx.strokeRect(hoopX - boardW * 0.2, boardY + boardH * 0.36, boardW * 0.4, boardH * 0.42);

      // Animated Net (swishes when ball drops in!)
      const sway = Math.sin(now * 0.026) * netWave * w * 0.024;
      const netBottomY = rimY + h * 0.095;
      ctx.strokeStyle = "rgba(241, 245, 249, 0.78)";
      ctx.lineWidth = 1.4;
      for (let i = -3; i <= 3; i++) {
        const topX = hoopX + (i / 3) * rimRx * 0.92;
        const botX = hoopX + (i / 3) * rimRx * 0.52 + sway;
        ctx.beginPath();
        ctx.moveTo(topX, rimY);
        ctx.quadraticCurveTo((topX + botX) * 0.5 + sway * 0.5, (rimY + netBottomY) * 0.5, botX, netBottomY);
        ctx.stroke();
      }

      // Orange/Gold Rim
      ctx.beginPath();
      ctx.ellipse(hoopX, rimY, rimRx, rimRy, 0, 0, Math.PI * 2);
      ctx.strokeStyle = "#ff6b1a";
      ctx.lineWidth = 4;
      ctx.stroke();

      return { hoopX, rimY };
    }

    function draw3DBall(x, y, r, angle) {
      ctx.save();
      ctx.translate(x, y);
      // Neon trail glow
      const halo = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, r * 2.1);
      halo.addColorStop(0, "rgba(255, 160, 40, 0.55)");
      halo.addColorStop(1, "rgba(255, 160, 40, 0)");
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
      ctx.fill();

      // 3D Lit Sphere
      const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.34, r * 0.12, 0, 0, r);
      grad.addColorStop(0, "#ffb86c");
      grad.addColorStop(0.45, "#ea580c");
      grad.addColorStop(1, "#431407");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      // Spinning seams
      ctx.rotate(angle);
      ctx.strokeStyle = "rgba(18, 9, 4, 0.78)";
      ctx.lineWidth = Math.max(1.2, r * 0.11);
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.45, r, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    let lastTs = performance.now();
    function frame(now) {
      animId = requestAnimationFrame(frame);
      if (!canvas.isConnected) {
        cancelAnimationFrame(animId);
        return;
      }
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      resize();
      const w = canvas.width;
      const h = canvas.height;
      const { hoopX, rimY } = drawCourt(w, h, now);

      netWave = Math.max(0, netWave - dt * 1.9);

      // Update & draw swooping 3D basketballs
      for (let i = swoops.length - 1; i >= 0; i--) {
        const b = swoops[i];
        b.t += dt;
        const p = Math.min(1, b.t / b.dur);
        const [sx, sy] = project(b.fromU, b.fromV, w, h);
        const dropY = rimY + h * 0.14;
        let bx, by, scale;
        if (p < 0.78) {
          const u = p / 0.78;
          // Smooth parabolic 3D arc into the hoop
          bx = sx + (hoopX - sx) * u;
          const arcPeak = Math.min(sy, rimY) - h * 0.28;
          by = (1 - u) * (1 - u) * sy + 2 * (1 - u) * u * arcPeak + u * u * rimY;
          scale = 1.15 - 0.42 * u;
        } else {
          const u = (p - 0.78) / 0.22;
          bx = hoopX;
          by = rimY + (dropY - rimY) * u;
          scale = 0.73;
          if (!b.swished) {
            b.swished = true;
            netWave = 1.0;
            for (let k = 0; k < 18; k++) {
              const ang = (Math.PI * 2 * k) / 18 + Math.random() * 0.3;
              const spd = 45 + Math.random() * 120;
              sparks.push({
                x: hoopX,
                y: rimY + h * 0.03,
                vx: Math.cos(ang) * spd,
                vy: Math.sin(ang) * spd - 35,
                life: 1,
                color: k % 2 === 0 ? "#00e89a" : "#fde68a",
              });
            }
          }
        }
        b.spin += dt * 11;
        draw3DBall(bx, by, w * 0.032 * scale, b.spin);
        if (p >= 1) swoops.splice(i, 1);
      }

      // Idle orbiting court indicator ball when no swoop active
      if (!swoops.length) {
        const idleU = 0.5 + Math.sin(now * 0.0014) * 0.16;
        const idleV = 0.62 + Math.cos(now * 0.0014) * 0.06;
        const [ix, iy] = project(idleU, idleV, w, h);
        const hop = Math.abs(Math.sin(now * 0.0042)) * h * 0.045;
        draw3DBall(ix, iy - hop, w * 0.028, now * 0.004);
      }

      // Swish sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vy += 180 * dt;
        sp.life -= dt * 1.8;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = Math.max(0, sp.life);
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }

    animId = requestAnimationFrame(frame);
    return { launchSwoop, stop: () => cancelAnimationFrame(animId) };
  }

  let mountedHost = null;
  let courtCtrl = null;
  let pollTimer = 0;
  const lastStatMap = new Map();

  function collectDomLegs() {
    const out = [];
    document.querySelectorAll('[data-testid="live-leg-card"]').forEach((el, idx) => {
      const name = (el.querySelector(".l3-l-name")?.textContent || "").trim();
      const valText = (el.querySelector(".l3-gv")?.textContent || "").trim();
      const targetText = (el.querySelector(".l3-gt")?.textContent || "").replace("/", "").trim();
      const line = (el.querySelector(".l3-l-line")?.textContent || "").trim();
      const val = Number(valText);
      const target = Number(targetText);
      if (name) {
        out.push({
          id: "dom-" + idx + "-" + name,
          player: name,
          line: line || "Live Prop",
          value: Number.isFinite(val) ? val : 0,
          target: Number.isFinite(target) && target > 0 ? target : 1,
        });
      }
    });
    return out;
  }

  async function fetchLadderLegs() {
    const items = [];
    try {
      const [ladRes, picksRes] = await Promise.all([
        fetch("/api/ladder/official", { credentials: "same-origin", cache: "no-store" }).catch(() => null),
        fetch("/api/props/picks", { credentials: "same-origin", cache: "no-store" }).catch(() => null),
      ]);
      if (ladRes && ladRes.ok) {
        const lad = await ladRes.json().catch(() => null);
        const days = Array.isArray(lad?.days) ? lad.days : [];
        const activeDay = days.find((d) => String(d?.result || "").toUpperCase() === "PENDING") || days[days.length - 1];
        if (activeDay && Array.isArray(activeDay.legs)) {
          activeDay.legs.forEach((leg, idx) => {
            const target = Number(String(leg.line || "").replace(/[^0-9.]/g, "")) || 1;
            const cur = Number(leg.actual ?? leg.value ?? 0) || 0;
            items.push({
              id: "lad-" + (activeDay.day || 1) + "-" + idx + "-" + (leg.player || ""),
              level: activeDay.day || 1,
              player: leg.player || "Ladder Leg",
              line: `${leg.line || ""} ${leg.market || ""}`.trim(),
              value: cur,
              target,
              hit: cur >= target,
            });
          });
        }
      }
      if (picksRes && picksRes.ok) {
        const pd = await picksRes.json().catch(() => null);
        const picks = Array.isArray(pd?.picks) ? pd.picks : [];
        picks
          .filter((p) => p && (!p.status || p.status === "pending" || p.status === "open"))
          .slice(0, 6)
          .forEach((p, idx) => {
            const target = Number(p.line) || 1;
            const cur = Number(p.liveStat ?? p.actual ?? 0) || 0;
            const key = "pick-" + (p.id || idx);
            if (!items.some((x) => x.player === p.player && x.line.includes(String(p.line || "")))) {
              items.push({
                id: key,
                level: p.ladderLevel || null,
                player: p.player || "Tracked Leg",
                line: `${p.side === "under" ? "U" : "O"} ${p.line ?? ""} ${p.marketLabel || p.market || ""}`.trim(),
                value: cur,
                target,
                hit: cur >= target,
              });
            }
          });
      }
    } catch {}

    const domLegs = collectDomLegs();
    for (const d of domLegs) {
      const existing = items.find((x) => x.player.toLowerCase() === d.player.toLowerCase());
      if (existing) {
        existing.value = Math.max(existing.value, d.value);
        existing.hit = existing.value >= existing.target;
      } else {
        items.push({ ...d, hit: d.value >= d.target });
      }
    }
    return items;
  }

  function renderBetList(listEl, levelEl, legs) {
    const lvl = legs.find((x) => x.level)?.level;
    if (levelEl) levelEl.textContent = lvl ? `LEVEL ${lvl}` : "LIVE LADDER";

    if (!legs.length) {
      listEl.innerHTML = `<div class="ck-tv3d-bet-card"><div class="ck-tv3d-bet-player">No active Ladder bets live yet</div><div class="ck-tv3d-bet-meta"><span>Add a Ladder pick or hit Test Swoop to preview the 3D court</span></div></div>`;
      return;
    }

    const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    listEl.innerHTML = legs
      .map((leg) => {
        const pct = Math.max(0, Math.min(100, Math.round((leg.value / Math.max(0.5, leg.target)) * 100)));
        const prev = lastStatMap.has(leg.id) ? lastStatMap.get(leg.id) : leg.value;
        const gained = leg.value > prev;
        lastStatMap.set(leg.id, leg.value);
        if (gained && courtCtrl) {
          const delta = Math.round((leg.value - prev) * 10) / 10;
          courtCtrl.launchSwoop({
            label: `+${delta} · ${leg.player} (${leg.value}/${leg.target})`,
            zone: /3P/i.test(leg.line) ? "atb3" : /REB/i.test(leg.line) ? "paint" : "rim",
          });
        }
        return `
          <article class="ck-tv3d-bet-card ${leg.hit ? "is-hit" : ""} ${gained ? "is-pulse" : ""}" data-testid="tv3d-ladder-bet">
            <div class="ck-tv3d-bet-top">
              <span class="ck-tv3d-bet-player">${esc(leg.player)}</span>
              <span class="ck-tv3d-bet-stat">${leg.value} / ${leg.target}</span>
            </div>
            <div class="ck-tv3d-bet-meta">
              <span>${esc(leg.line)}</span>
              <span>${leg.hit ? "✓ HIT" : pct + "%"}</span>
            </div>
            <div class="ck-tv3d-bar"><i style="width:${pct}%"></i></div>
          </article>
        `;
      })
      .join("");
  }

  function mountLadderCourt(panel) {
    const split = panel.closest(".ck-tv-ladder-split");
    if (split) split.classList.add("has-3d-court");
    if (panel.querySelector("[data-ck-tv3d-stage]")) return;

    panel.innerHTML = `
      <section class="ck-tv3d-bets" aria-label="Ladder Challenge live bets" data-testid="tv3d-ladder-bets-pane">
        <div class="ck-tv3d-head">
          <span class="ck-tv3d-kicker"><span class="ck-tv3d-dot" aria-hidden="true"></span>Ladder Bets</span>
          <span class="ck-tv3d-level-pill" data-tv3d-level>LIVE LADDER</span>
        </div>
        <div class="ck-tv3d-bet-list" data-tv3d-bet-list></div>
      </section>
      <section class="ck-tv3d-court-wrap" data-ck-tv3d-stage data-testid="tv3d-ladder-court">
        <div class="ck-tv3d-court-bar">
          <h3 class="ck-tv3d-court-title">3D <span>LADDER COURT</span></h3>
          <div class="ck-tv3d-controls">
            <button type="button" class="ck-tv3d-ctrl-btn ${soundMode === "swoosh" ? "is-on" : ""}" data-tv3d-sound="swoosh" title="Basketball net swoosh alert on every stat">🔊 Swoosh</button>
            <button type="button" class="ck-tv3d-ctrl-btn ${soundMode === "coin" ? "is-on" : ""}" data-tv3d-sound="coin" title="Faint coin chime alert on every stat">🪙 Coin</button>
            <button type="button" class="ck-tv3d-ctrl-btn" data-tv3d-test-swoop>🏀 Test Swoop</button>
          </div>
        </div>
        <div class="ck-tv3d-canvas-box">
          <canvas class="ck-tv3d-canvas" data-tv3d-canvas aria-label="3D animated basketball court for live Ladder Challenge stat swoops"></canvas>
          <div class="ck-tv3d-callout" data-tv3d-callout role="status" aria-live="polite"></div>
        </div>
        <div class="ck-tv3d-court-foot">
          <span>3D ball swoops into the hoop on every live Ladder stat</span>
          <span data-tv3d-sound-label>Alert: ${soundMode === "coin" ? "Faint Coin" : soundMode === "off" ? "Muted" : "Net Swoosh"}</span>
        </div>
      </section>
    `;

    const canvas = panel.querySelector("[data-tv3d-canvas]");
    const callout = panel.querySelector("[data-tv3d-callout]");
    const listEl = panel.querySelector("[data-tv3d-bet-list]");
    const levelEl = panel.querySelector("[data-tv3d-level]");
    const soundLabel = panel.querySelector("[data-tv3d-sound-label]");

    if (courtCtrl) courtCtrl.stop();
    courtCtrl = create3DCourtRenderer(canvas, callout);
    mountedHost = panel;

    panel.querySelectorAll("[data-tv3d-sound]").forEach((btn) => {
      btn.addEventListener("click", () => {
        unlockAudioFromGesture();
        const picked = btn.getAttribute("data-tv3d-sound");
        soundMode = soundMode === picked ? "off" : picked;
        try { root.localStorage && root.localStorage.setItem(SOUND_KEY, soundMode); } catch {}
        panel.querySelectorAll("[data-tv3d-sound]").forEach((b) => {
          b.classList.toggle("is-on", b.getAttribute("data-tv3d-sound") === soundMode);
        });
        if (soundLabel) {
          soundLabel.textContent = "Alert: " + (soundMode === "coin" ? "Faint Coin" : soundMode === "off" ? "Muted" : "Net Swoosh");
        }
        if (soundMode !== "off") playStatAlertSound(soundMode);
      });
    });

    panel.querySelector("[data-tv3d-test-swoop]")?.addEventListener("click", () => {
      unlockAudioFromGesture();
      courtCtrl.launchSwoop({ label: "+2 PTS · LADDER STAT SWISH!", zone: "rim" });
    });

    const refresh = async () => {
      if (!panel.isConnected) return;
      const legs = await fetchLadderLegs();
      renderBetList(listEl, levelEl, legs);
    };
    void refresh();
    clearInterval(pollTimer);
    pollTimer = setInterval(refresh, 3000);
  }

  function sync() {
    const tv = isTvMode();
    document.documentElement.classList.toggle("ck-tv-neon-3d", tv);
    if (!tv) return;
    const panel = document.querySelector('[data-ck-ladder-panel="1"]');
    if (panel && panel !== mountedHost) {
      mountLadderCourt(panel);
    }
  }

  root.CKTv3DCourt = {
    triggerStatSwoop: (info) => courtCtrl && courtCtrl.launchSwoop(info),
    setSoundMode: (m) => {
      if (m === "swoosh" || m === "coin" || m === "off") soundMode = m;
    },
    getSoundMode: () => soundMode,
  };

  let raf = 0;
  function schedule() {
    if (raf) return;
    raf = requestAnimationFrame(() => {
      raf = 0;
      sync();
    });
  }

  if (typeof document !== "undefined") {
    const start = () => {
      schedule();
      window.addEventListener("hashchange", schedule);
      new MutationObserver(schedule).observe(document.body || document.documentElement, { childList: true, subtree: true });
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
    else start();
  }
})(typeof window !== "undefined" ? window : globalThis);
