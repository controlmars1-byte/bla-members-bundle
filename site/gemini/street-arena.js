/* Rocket Ladder street arena (owner-approved design, 24 Dec 2026).
   Draws the ten courts, their real state and the bouncing ball over the street artwork.
   It only shows what the page already worked out from /api/ladder/official: it never decides a result. */
(function (root) {
  const NS = "http://www.w3.org/2000/svg";
  const VIEW = [5, 5, 968, 530];
  // Court corners in the artwork: left, back, right, front.
  const COURTS = [
    [[47, 431], [113, 411], [416, 502], [355, 527]], [[124, 392], [180, 374], [488, 459], [432, 483]],
    [[191, 355], [245, 338], [556, 418], [502, 442]], [[256, 321], [310, 305], [622, 379], [570, 401]],
    [[319, 288], [372, 271], [686, 340], [635, 362]], [[379, 254], [432, 239], [747, 304], [694, 326]],
    [[437, 223], [488, 208], [812, 271], [763, 287]], [[503, 194], [552, 179], [866, 237], [822, 251]],
    [[562, 167], [605, 152], [914, 205], [875, 219]], [[619, 142], [657, 129], [968, 175], [928, 190]],
  ];
  // Where a court point lands in the picture. u runs along the court, v from back to front, both 0 to 1.
  function project(level, u, v) {
    const [a, b, c, d] = COURTS[level - 1];
    return [0, 1].map((i) => (1 - v) * ((1 - u) * b[i] + u * c[i]) + v * ((1 - u) * a[i] + u * d[i]));
  }
  const centre = (level) => project(level, 0.5, 0.5);
  function line(level, points) {
    return "M" + points.map(([u, v]) => project(level, u, v).map((n) => n.toFixed(1)).join(" ")).join("L");
  }
  function arc(cx, cy, rx, ry, from, to) {
    return Array.from({ length: 25 }, (_, i) => { const t = (from + (to - from) * i / 24) * Math.PI; return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]; });
  }
  function courtPath(level) {
    const out = [line(level, [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]]), line(level, [[0.5, 0], [0.5, 1]]), line(level, arc(0.5, 0.5, 0.064, 0.24, 0, 2))];
    for (const s of [0, 1]) {
      const x = (n) => (s ? 1 - n : n);
      out.push(line(level, [[x(0), 0.34], [x(0.2), 0.34], [x(0.2), 0.66], [x(0), 0.66]]));
      out.push(line(level, arc(x(0.2), 0.5, s ? -0.055 : 0.055, 0.16, -0.5, 0.5)));
      out.push(line(level, [[x(0), 0.08], [x(0.15), 0.08], ...arc(x(0.15), 0.5, s ? -0.17 : 0.17, 0.42, -0.5, 0.5), [x(0), 0.92]]));
    }
    return out.join("");
  }
  // state: { done: last verified winning court (0 to 10), level: the court being played, status: PENDING | MISS | REPLAY }
  function courtState(level, state) {
    if (level <= state.done) return "hit";
    if (level === state.level) return state.status === "MISS" ? "miss" : "pending";
    return "future";
  }
  function courtLabel(level, state) {
    const kind = courtState(level, state);
    if (kind === "pending") return `LEVEL ${level} \u2022 ${state.status === "REPLAY" ? "REPLAY" : "PENDING"}`;
    if (kind === "miss") return `L${level} \u2022 MISS`;
    return kind === "hit" && level === state.done ? `L${level} \u2022 HIT` : `L${level}`;
  }
  function summary(state) {
    if (!state.level) return "Ladder progress is unavailable right now.";
    const won = state.done ? `Level${state.done > 1 ? "s 1 to " + state.done : " 1"} won.` : "No levels won yet.";
    return state.done >= 10 ? "All ten levels won." : `${won} Level ${state.level} is ${courtState(state.level, state) === "miss" ? "a miss" : "pending"}.`;
  }
  // The published picks, shortened to fit a court: "TATUM 4+ 2PM". Thresholds are never changed, and a level without a published pick stays empty.
  const MARKETS = { points: "PTS", rebounds: "REB", assists: "ASS", steals: "STL", blocks: "BLK", "points + rebounds + assists": "PRA", "points + rebounds": "PR", "points + assists": "PA", "rebounds + assists": "RA", "double-double": "DBL-DBL", "made two-pointers": "2PM", "made three-pointers": "3PM", "three-pointers made": "3PM" };
  function courtProps(official) {
    const out = {};
    for (const day of (official && !official.locked && Array.isArray(official.days) && official.days) || []) {
      const legs = (day.legs || []).filter((l) => l && typeof l === "object" && l.player && l.market);
      if (!legs.length || !(day.day >= 1 && day.day <= 10)) continue;
      const parts = legs.slice(0, 2).map((l) => {
        const names = String(l.player).replace(/\s+(jr|sr|ii|iii|iv)\.?$/i, "").trim().split(/\s+/), line = String(l.line ?? "").trim();
        return [names[names.length - 1], [/^yes$/i.test(line) ? "" : line, MARKETS[String(l.market).toLowerCase()] || l.market].filter(Boolean).join(" ")];
      });
      out[day.day] = { lines: parts.map((p) => p.join(" ")), split: parts.length === 1 ? parts[0] : null, full: legs.map((l) => [l.player, l.line, l.market].filter(Boolean).join(" ")).join(" and ") };
    }
    return out;
  }
  // Where the words may go: left of the ball on its own court, right of it on the court above, otherwise everything before the level badge.
  const wordZone = (level, done) => (level === done ? [0.05, 0.39] : level === done + 1 ? [0.46, 0.72] : [0.07, 0.8]);
  function wordLayout(level, done, prop) {
    const lines = prop.split && (level === done || level === done + 1) ? prop.split : prop.lines; // beside the ball there is only room for name over pick
    const [a, b, c, d] = COURTS[level - 1], [from, to] = wordZone(level, done), dx = c[0] - b[0], dy = c[1] - b[1], long = Math.hypot(dx, dy);
    const deep = (a[1] + (b[0] - a[0]) * (d[1] - a[1]) / (d[0] - a[0])) - b[1]; // how tall the court looks at one spot
    const need = Math.max(...lines.map((t) => [...t].reduce((n, ch) => n + (ch === " " ? 0.26 : /[.'\u2019]/.test(ch) ? 0.25 : /[MW]/i.test(ch) ? 0.73 : 0.57), 0)));
    const size = Math.min(deep * (lines.length > 1 ? 0.6 : 0.95), (to - from) * long * 0.96 / need), at = project(level, (from + to) / 2, 0.5);
    return { lines, size, slope: [dx / long, dy / long], rows: lines.map((_, i) => [at[0], at[1] + (i - (lines.length - 1) / 2) * size * 0.8]) };
  }
  // The neon digits, in the order of their sheet, and how much width each takes, in percent of the chest picture.
  const DIGITS = "0123456789,", WIDE = [5.2, 4.6, 4.7, 4.8, 5.2, 4.9, 5.05, 4.8, 5, 5.1, 2.6], CELL = [7.44, 15.4], PLATE = [58.14, 77.2, 30], RISE = -0.189;
  // Centres an amount on the chest's black plate, along the plate's slope. Long numbers shrink to fit.
  function coinDigits(text) {
    const chars = [...text].map((ch) => DIGITS.indexOf(ch));
    if (!/^\d[\d,]*$/.test(text)) return [];
    const total = chars.reduce((n, i) => n + WIDE[i], 0), fit = Math.min(1, PLATE[2] / total);
    let x = -total / 2;
    return chars.map((i) => { const mid = (x + WIDE[i] / 2) * fit; x += WIDE[i]; return { i, dx: mid, dy: mid * RISE, fit }; });
  }
  // The ball changes as the member climbs (owner, 27 Dec 2026): black paint splatter first, then the classic orange, green from the middle, gold on the last level.
  const skin = (level) => (level >= 10 ? "gold" : level >= 5 ? "green" : level >= 3 ? "classic" : "black");
  const api = { skin, coinDigits, COURTS, project, courtState, courtLabel, summary, courtProps, wordLayout };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  const el = (name, attrs) => { const n = document.createElementNS(NS, name); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  let own = 0; // the member's level on the ladder they are looking at, 0 when they are in none
  let ladder = ""; // which ladder that is
  const seatOf = (state) => own || state.done;
  let stage, svg, ball, scroller, treasure, shown = null;
  function build(shell) {
    scroller = document.createElement("div"); scroller.className = "sa-scroll"; scroller.tabIndex = 0;
    stage = document.createElement("div"); stage.className = "sa-stage"; stage.setAttribute("role", "img");
    const img = new Image(); img.className = "sa-art"; img.alt = ""; img.decoding = "async";
    img.onload = () => { shell.classList.add("sa-on"); follow(false); };
    img.onerror = () => { shell.classList.remove("sa-on"); active = false; };
    svg = el("svg", { viewBox: VIEW.join(" "), preserveAspectRatio: "none", "aria-hidden": "true" });
    for (let level = 10; level >= 1; level--) {
      const g = el("g", { "data-court": level, class: "sa-court" });
      g.append(el("path", { class: "sa-floor", d: line(level, [[0, 0], [1, 0], [1, 1], [0, 1]]) + "Z" }), el("path", { class: "sa-lines", d: courtPath(level) }));
      svg.append(g);
    }
    stage.append(img, svg);
    for (let level = 1; level <= 10; level++) {
      const tag = document.createElement("span"); tag.className = "sa-tag"; tag.dataset.tag = level;
      place(tag, project(level, 0.9, 0.55)); stage.append(tag);
    }
    ball = document.createElement("div"); ball.className = "sa-ball"; ball.hidden = true;
    ball.innerHTML = '<i class="sa-ripple"></i><i class="sa-shadow"></i><i class="sa-toss"><i class="sa-hop"><i class="sa-spin"></i></i></i>';
    stage.append(ball); scroller.append(stage); shell.prepend(scroller);
    treasure = document.createElement("div"); treasure.className = "sa-coins"; treasure.hidden = true; treasure.dataset.amount = ""; treasure.setAttribute("aria-hidden", "true");
    stage.append(treasure);
    root.CKStreetHoop?.attach(stage, ball);
    paintTokens();
    fullScreen(shell);
    img.src = "/art/ladder/street-steps-3.webp";
  }
  // The treasure shows the game's own tokens. It has nothing to do with the website's Play Coins.
  let held = 0;
  function tokens(n) { held = Number.isSafeInteger(n) && n >= 0 ? n : 0; if (treasure) paintTokens(); }
  function paintTokens() {
    const text = held.toLocaleString("en-US"), digits = coinDigits(text);
    if (treasure.dataset.amount !== text) {
      treasure.dataset.amount = text;
      treasure.replaceChildren(...digits.map(({ i, dx, dy, fit }) => {
        const d = document.createElement("i");
        d.style.cssText = `left:${(PLATE[0] + dx - CELL[0] * fit / 2).toFixed(2)}%;top:${(PLATE[1] + dy - CELL[1] * fit / 2).toFixed(2)}%;width:${(CELL[0] * fit).toFixed(3)}%;height:${(CELL[1] * fit).toFixed(3)}%;background-position:${(i / 10 * 100).toFixed(3)}% 0`;
        return d;
      }));
    }
  }
  function place(node, [x, y]) {
    node.style.left = ((x - VIEW[0]) / VIEW[2] * 100).toFixed(2) + "%"; node.style.top = ((y - VIEW[1]) / VIEW[3] * 100).toFixed(2) + "%";
  }
  // Full screen: the court fills the phone (turned sideways when the phone is upright). A swipe up, the X or Escape goes back to the page with the boxes underneath.
  // Swiping up is safe: every shot is pulled down, so a missed grab at the ball never closes the game.
  let full = false;
  const turned = () => full && root.innerHeight > root.innerWidth;
  function fullScreen(shell) {
    const arena = shell.closest(".sa-arena"), button = document.createElement("button"), tip = document.createElement("span");
    button.type = "button"; button.className = "sa-full"; tip.className = "sa-tip"; tip.textContent = "Swipe up to go back";
    const paint = () => { button.textContent = full ? "\u2715" : "Play full screen"; button.setAttribute("aria-label", full ? "Close full screen" : "Play full screen"); };
    const enterFs = () => {
      try {
        const req = arena.requestFullscreen || arena.webkitRequestFullscreen;
        if (typeof req === "function") {
          const p = req.call(arena, { navigationUI: "hide" });
          if (p && typeof p.catch === "function") p.catch(() => {});
        }
      } catch (_) {}
    };
    const exitFs = () => {
      try {
        if (document.fullscreenElement || document.webkitFullscreenElement) {
          const ex = document.exitFullscreen || document.webkitExitFullscreen;
          if (typeof ex === "function") {
            const p = ex.call(document);
            if (p && typeof p.catch === "function") p.catch(() => {});
          }
        }
      } catch (_) {}
    };
    const set = (on) => {
      if (on === full) return;
      full = on;
      // Use native Fullscreen API (when supported) + popover top layer so mobile browsers hide URL/nav bars edge-to-edge.
      if (on) {
        if (arena.showPopover) { arena.setAttribute("popover", "manual"); arena.showPopover(); }
        arena.classList.add("is-full");
        enterFs();
        tip.classList.remove("is-on"); void tip.offsetWidth; tip.classList.add("is-on");
      } else {
        arena.classList.remove("is-full");
        if (arena.hasAttribute("popover")) { arena.hidePopover(); arena.removeAttribute("popover"); }
        exitFs();
      }
      document.documentElement.classList.toggle("sa-lock", on);
      arena.classList.toggle("is-turned", turned());
      paint(); follow(false); button.focus({ preventScroll: true });
    };
    button.addEventListener("click", () => set(!full));
    document.addEventListener("fullscreenchange", () => {
      if (full && !document.fullscreenElement && !arena.matches(":popover-open")) set(false);
      else if (full) arena.classList.toggle("is-turned", turned());
    });
    document.addEventListener("keydown", (e) => { if (full && e.key === "Escape" && !document.querySelector(".sa-pop:not([hidden])")) set(false); });
    root.addEventListener("resize", () => arena.classList.toggle("is-turned", turned()));
    let from = null;
    arena.addEventListener("pointerdown", (e) => { from = full && !e.target.closest("button,.sa-ball,.sa-pop,.sa-level,.lc-chat") ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
    const end = (e) => {
      if (!from || e.pointerId !== from.id) return;
      const [x, y] = local(e.clientX - from.x, e.clientY - from.y); from = null;
      if (y < -70 && Math.abs(y) > Math.abs(x) * 1.3) set(false);
    };
    arena.addEventListener("pointerup", end); arena.addEventListener("pointercancel", () => { from = null; });
    paint(); shell.after(button);
  }
  // A finger's movement on the screen, seen from the court.
  const local = (x, y) => (turned() ? [y, -x] : [x, y]);
  // On a phone the arena is wider than the screen, so keep the ball's court in view.
  function follow(smooth) {
    if (!scroller || !shown) return;
    const x = (centre(Math.max(1, seatOf(shown) || shown.level || 1))[0] - VIEW[0]) / VIEW[2];
    let left = x * stage.offsetWidth - scroller.clientWidth / 2;
    // Low levels sit far left: slide over as far as the ball allows, so the treasure is in view too.
    if (treasure && !treasure.hidden) left = Math.max(left, Math.min(0.84 * stage.offsetWidth - scroller.clientWidth, x * stage.offsetWidth - 48));
    scroller.scrollTo({ left, behavior: smooth ? "smooth" : "auto" });
  }
  function news(text, state) {
    const shell = stage.closest(".canvas-shell"), n = document.createElement("div");
    shell.querySelector(".sa-news")?.remove();
    n.className = "sa-news"; n.dataset.state = state; n.setAttribute("role", "status"); n.textContent = text;
    shell.append(n); setTimeout(() => n.remove(), 4300);
  }
  function paintProps(state) {
    stage.querySelectorAll(".sa-prop").forEach((n) => n.remove());
    for (const [level, prop] of Object.entries(state.props)) {
      const { lines, size, slope, rows } = wordLayout(Number(level), seatOf(state), prop);
      lines.forEach((text, i) => {
        const word = document.createElement("span"); word.className = "sa-prop"; word.dataset.prop = level; word.textContent = text;
        place(word, rows[i]); word.style.fontSize = (size / VIEW[2] * 100).toFixed(3) + "cqw";
        // Follows the long side of its court and leans back a little, like paint on the ground.
        word.style.transform = `translate(-50%,-50%) matrix(${slope[0].toFixed(4)},${slope[1].toFixed(4)},-0.2,0.86,0,0)`;
        stage.append(word);
      });
    }
  }
  let active = false;
  function render(next) {
    const shell = document.querySelector(".canvas-shell");
    if (!shell) return;
    if (!stage) { active = true; build(shell); }
    const state = { done: Math.max(0, Math.min(10, Number(next.done) || 0)), level: Number(next.level) || 0, status: next.status || "PENDING", props: next.props || {} };
    const words = JSON.stringify(state.props);
    if (shown && shown.done === state.done && shown.level === state.level && shown.status === state.status && shown.words === words) return;
    const moved = shown && shown.level && state.done > shown.done && shown.done > 0;
    // A result that lands while the page is open slides in at the foot of the court and never stops a shot.
    if (shown && shown.level) {
      const said = (level) => (state.props[level] || shown.props[level] || { full: "" }).full;
      if (state.done > shown.done) news(`Level ${state.done} hit${said(state.done) ? ": " + said(state.done) : ""}`, "hit");
      else if (state.status === "MISS" && shown.status !== "MISS") news(`Level ${state.level} missed${said(state.level) ? ": " + said(state.level) : ""}`, "miss");
    }
    shown = { ...state, words };
    paintProps(state);
    for (let level = 1; level <= 10; level++) {
      const kind = courtState(level, state);
      svg.querySelector(`[data-court="${level}"]`).dataset.state = kind;
      const tag = stage.querySelector(`[data-tag="${level}"]`); tag.dataset.state = kind; tag.textContent = courtLabel(level, state);
    }
    stage.setAttribute("aria-label", "Street court with ten levels. " + summary(state) + Object.entries(state.props).map(([level, p]) => ` Level ${level}: ${p.full}.`).join(""));
    sitBall(state, !!moved);
  }
  // The ball waits on the member's own level in the ladder they are looking at. In no ladder, it rests on the last court that has really been won.
  function sitBall(state, moved) {
    // Never pull the ball out of a member's hand: a new level waits until the shot is over.
    if (ball.matches(".is-held,.is-flying,.is-blitz")) { ball.addEventListener("ck:ball-rest", () => sitBall(shown, false), { once: true }); return; }
    const seat = seatOf(state);
    ball.hidden = seat < 1;
    treasure.hidden = ball.hidden;
    if (seat) {
      ball.dataset.court = seat; ball.dataset.own = own || ""; ball.dataset.skin = skin(seat); ball.dataset.ladder = ladder;
      ball.classList.toggle("sa-travel", moved);
      place(ball, centre(seat));
      if (moved) setTimeout(() => ball.classList.remove("sa-travel"), 1100);
    }
    follow(moved);
    ball.dispatchEvent(new Event("ck:seat"));
  }
  // The Blitz sends the ball to other steps, and settle brings it home.
  function hop(level) { ball.dataset.court = level; place(ball, centre(level)); }
  const settle = () => { if (shown) sitBall(shown, false); };
  function seat(level, id = "") {
    const next = Math.max(0, Math.min(10, Math.floor(Number(level)) || 0));
    if (next === own && id === ladder) return;
    own = next; ladder = next ? id : "";
    if (shown && stage) { paintProps(shown); sitBall(shown, !ball.hidden); }
  }
  root.CKStreetArena = Object.assign(api, { render, seat, hop, settle, tokens, local, spot: (level) => centre(level).map((n, i) => (n - VIEW[i]) / VIEW[2] * 100), isActive: () => active });
  root.addEventListener("resize", () => follow(false));
})(typeof window !== "undefined" ? window : globalThis);
