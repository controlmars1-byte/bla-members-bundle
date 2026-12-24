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
  const api = { COURTS, project, courtState, courtLabel, summary };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  const el = (name, attrs) => { const n = document.createElementNS(NS, name); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  let stage, svg, ball, strip, scroller, shown = null;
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
    ball.innerHTML = '<i class="sa-ripple"></i><i class="sa-shadow"></i><i class="sa-hop"><i class="sa-spin"></i></i>';
    stage.append(ball); scroller.append(stage); shell.prepend(scroller);
    strip = document.createElement("ol"); strip.className = "sa-strip"; strip.setAttribute("aria-label", "Ladder levels");
    for (let level = 1; level <= 10; level++) { const li = document.createElement("li"); li.dataset.step = level; li.textContent = level; strip.append(li); }
    shell.after(strip);
    img.src = "/art/ladder/street-steps.webp";
  }
  function place(node, [x, y]) {
    node.style.left = ((x - VIEW[0]) / VIEW[2] * 100).toFixed(2) + "%"; node.style.top = ((y - VIEW[1]) / VIEW[3] * 100).toFixed(2) + "%";
  }
  // On a phone the arena is wider than the screen, so keep the ball's court in view.
  function follow(smooth) {
    if (!scroller || !shown) return;
    const x = (centre(Math.max(1, shown.done || shown.level || 1))[0] - VIEW[0]) / VIEW[2];
    scroller.scrollTo({ left: x * stage.offsetWidth - scroller.clientWidth / 2, behavior: smooth ? "smooth" : "auto" });
  }
  let active = false;
  function render(next) {
    const shell = document.querySelector(".canvas-shell");
    if (!shell) return;
    if (!stage) { active = true; build(shell); }
    const state = { done: Math.max(0, Math.min(10, Number(next.done) || 0)), level: Number(next.level) || 0, status: next.status || "PENDING" };
    if (shown && shown.done === state.done && shown.level === state.level && shown.status === state.status) return;
    const moved = shown && shown.level && state.done > shown.done && shown.done > 0;
    shown = state;
    for (let level = 1; level <= 10; level++) {
      const kind = courtState(level, state);
      svg.querySelector(`[data-court="${level}"]`).dataset.state = kind;
      const tag = stage.querySelector(`[data-tag="${level}"]`); tag.dataset.state = kind; tag.textContent = courtLabel(level, state);
      const step = strip.children[level - 1]; step.dataset.state = kind;
      step.setAttribute("aria-label", `Level ${level}: ${{ hit: "won", pending: "pending", miss: "miss", future: "not reached" }[kind]}`);
    }
    stage.setAttribute("aria-label", "Street court with ten levels. " + summary(state));
    // The ball rests only on a court that has really been won.
    ball.hidden = state.done < 1;
    if (state.done) {
      ball.classList.toggle("sa-travel", !!moved);
      place(ball, centre(state.done));
      if (moved) setTimeout(() => ball.classList.remove("sa-travel"), 1100);
    }
    follow(!!moved);
  }
  root.CKStreetArena = Object.assign(api, { render, isActive: () => active });
  root.addEventListener("resize", () => follow(false));
})(typeof window !== "undefined" ? window : globalThis);
