/* Slingshot basketball on the street arena (owner, 27 Dec 2026). Hold the ball, pull back, let go.
   Just for fun: it never touches coins, picks, levels or results, and nothing is saved.
   Every shot is decided only by the pull, the wind on the compass and the level the ball is on. The wind is picked at random
   between shots and is always shown before the player shoots. Level 1 is very hard and it gets easier up to Level 10.
   All distances are in hundredths of the picture's width, so a shot plays the same on every screen. */
(function (root) {
  const TALL = 100 * 530 / 968, G = 90, GUST = 0.7, POWER = 8.5, MAX = 14, SMALL = 0.42;
  const RIM = { x: 65.62, y: 7.15, half: 1.87, ball: 1.39, open: 0.75 }; // open: how far off centre a shot may be and still drop
  function clampPull(x, y) {
    const n = Math.hypot(x, y), k = n > MAX ? MAX / n : 1;
    return [x * k, y * k];
  }
  // The higher the member's level, the more a near miss is steered towards the rim: none at Level 1, most of the way at Level 10.
  const help = (level) => 0.86 * ((Math.max(1, Math.min(10, Number(level) || 1)) - 1) / 9) ** 0.8;
  // Wind blows towards `deg` on the screen (0 right, 90 down) at `speed` 3 to 20. It pushes the ball the whole way.
  const push = (wind) => (wind ? [Math.cos(wind.deg * Math.PI / 180) * wind.speed * GUST, Math.sin(wind.deg * Math.PI / 180) * wind.speed * GUST] : [0, 0]);
  const newWind = (roll = Math.random) => ({ deg: Math.floor(roll() * 16) * 22.5, speed: 3 + Math.floor(roll() * 18) });
  // Where a shot from (x, y) goes when the ball was pulled by [px, py].
  function shot(x, y, [px, py], level = 1, wind = null) {
    const [ax, ay] = push(wind), g = G + ay; // wind from below holds the ball up a little, wind from above presses it down
    let vx = -px * POWER; const up = py * POWER, high = y - Math.max(0, up) ** 2 / (2 * g);
    if (up <= 0 || high > RIM.y - 1.2) return { vx, up, ax, g, call: "miss", land: null, reach: Math.max(0.5, 1.6 * Math.max(0, up) / g) };
    const land = (up + Math.sqrt(up * up - 2 * g * (y - RIM.y))) / g, wide = x + vx * land + ax * land * land / 2 - RIM.x, off = wide * (1 - help(level));
    vx += (off - wide) / land;
    return { vx, up, ax, g, off, land, reach: land, call: Math.abs(off) <= RIM.open ? "in" : Math.abs(off) <= RIM.half + RIM.ball ? "rim" : "miss" };
  }
  const at = (x, y, s, t) => [x + s.vx * t + s.ax * t * t / 2, y - s.up * t + s.g * t * t / 2];
  const api = { newWind, push, help, RIM, MAX, POWER, G, clampPull, shot, at };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  function attach(stage, ball) {
    const NS = "http://www.w3.org/2000/svg", layer = (n) => { const d = document.createElement("div"); d.className = "sa-hoop sa-hoop-" + n; d.setAttribute("aria-hidden", "true"); return d; };
    const back = layer("back"), front = layer("front"), call = document.createElement("b"), sling = document.createElementNS(NS, "svg");
    call.className = "sa-call"; call.setAttribute("aria-hidden", "true");
    sling.setAttribute("class", "sa-sling"); sling.setAttribute("viewBox", `0 0 100 ${TALL}`); sling.setAttribute("aria-hidden", "true");
    stage.insertBefore(back, stage.querySelector(".sa-tag")); stage.append(front, sling, call);
    const toss = ball.querySelector(".sa-toss"), hint = document.createElement("i");
    hint.className = "sa-hint"; hint.textContent = "Hold, pull back, let go"; ball.append(hint);
    // The compass sits in the corner of the window, not on the picture, so it stays put when the court slides.
    const dial = document.createElement("div"); dial.className = "sa-wind"; dial.setAttribute("aria-hidden", "true");
    dial.innerHTML = '<div class="sa-dial"><s>N</s><s>E</s><s>S</s><s>W</s><i class="sa-needle"></i></div><b></b>';
    (stage.closest(".canvas-shell") || stage).append(dial);
    let wind = null, turn = 0;
    function blow() {
      wind = newWind();
      turn += ((wind.deg - turn) % 360 + 540) % 360 - 180; // the short way round
      dial.querySelector(".sa-needle").style.transform = `rotate(${turn}deg)`;
      dial.querySelector("b").textContent = "Wind " + wind.speed;
      dial.dataset.force = wind.speed > 14 ? "strong" : wind.speed > 8 ? "fresh" : "light";
    }
    blow();
    let held = null, busy = false, pull = [0, 0], home = [0, 0], timer = 0;
    const level = () => Number(ball.dataset.court) || 1;
    const unit = () => stage.offsetWidth / 100;
    const show = (x, y, size) => { toss.style.transform = `translate(${((x - home[0]) * unit()).toFixed(2)}px,${((y - home[1]) * unit()).toFixed(2)}px) scale(${size.toFixed(3)})`; };
    const say = (text, kind) => { call.textContent = text; call.dataset.kind = kind; call.classList.remove("is-on"); void call.offsetWidth; call.classList.add("is-on"); };
    function draw() {
      const [x, y] = [home[0] + pull[0], home[1] + pull[1]];
      show(x, y, 1);
      if (Math.hypot(...pull) < 1.5) { sling.replaceChildren(); return; }
      const out = [];
      for (const side of [-3.4, 3.4]) {
        const l = document.createElementNS(NS, "line"); l.setAttribute("x1", home[0] + side); l.setAttribute("y1", home[1] - 1); l.setAttribute("x2", x + side * 0.7); l.setAttribute("y2", y); out.push(l);
      }
      sling.replaceChildren(...out);
    }
    function rest() {
      busy = false; clearTimeout(timer); sling.replaceChildren(); toss.style.transform = ""; ball.classList.remove("is-held", "is-flying", "in-net");
    }
    function fly() {
      const x0 = home[0] + pull[0], y0 = home[1] + pull[1], s = shot(x0, y0, pull, level(), wind), begin = performance.now();
      busy = true; sling.replaceChildren(); ball.classList.remove("is-held"); ball.classList.add("is-flying");
      let turned = null; // what happens after the ball reaches the rim
      const step = (now) => {
        if (!busy) return;
        const t = (now - begin) / 1000;
        let x, y, size = 1 - (1 - SMALL) * Math.min(1, t / s.reach), over = false;
        if (s.land && t >= s.land && s.call !== "miss") {
          const u = t - s.land;
          if (!turned) {
            turned = { x: at(x0, y0, s, s.land)[0], vx: s.off < 0 ? -9 - 3 * Math.abs(s.off) : 9 + 3 * Math.abs(s.off), up: 20 - 3 * Math.abs(s.off) };
            if (s.call === "in") { ball.classList.add("in-net"); front.classList.add("is-swish"); back.classList.add("is-swish"); say("Swish!", "in"); }
            else say(Math.abs(s.off) < 1.6 ? "So close!" : "Off the rim", "rim");
          }
          if (s.call === "in") {
            const drop = u < 0.28 ? 13 * u : 3.64 + 13 * (u - 0.28) + 45 * (u - 0.28) ** 2;
            x = RIM.x + (turned.x - RIM.x) * Math.max(0, 1 - u * 6); y = RIM.y + drop; over = y > 17;
            if (y > 11.5) ball.classList.remove("in-net");
          } else { x = turned.x + turned.vx * u; y = RIM.y - turned.up * u + G * u * u / 2; over = u > 0.95; size = SMALL + 0.12 * u; }
        } else { [x, y] = at(x0, y0, s, t); over = t > s.reach + 0.45 || y > TALL + 4; }
        show(x, y, size);
        if (!over) { requestAnimationFrame(step); return; }
        ball.classList.add("is-back"); timer = setTimeout(() => { rest(); blow(); front.classList.remove("is-swish"); back.classList.remove("is-swish"); setTimeout(() => ball.classList.remove("is-back"), 40); }, 170);
      };
      requestAnimationFrame(step);
    }
    ball.addEventListener("pointerdown", (e) => {
      if (busy || held || e.button > 0) return;
      e.preventDefault();
      // The ball rests a little above its court, on the spot where it bounces.
      home = [(ball.offsetLeft) / unit(), ball.offsetTop / unit() - 0.46 * ball.offsetHeight / unit()];
      held = { id: e.pointerId, x: e.clientX, y: e.clientY }; pull = [0, 0]; hint.remove();
      ball.setPointerCapture(e.pointerId); ball.classList.add("is-held"); draw();
    });
    ball.addEventListener("pointermove", (e) => {
      if (!held || e.pointerId !== held.id) return;
      pull = clampPull((e.clientX - held.x) / unit(), (e.clientY - held.y) / unit()); draw();
    });
    const drop = (go) => (e) => {
      if (!held || e.pointerId !== held.id) return;
      held = null;
      if (go && Math.hypot(...pull) >= 1.5) fly(); else rest();
    };
    ball.addEventListener("pointerup", drop(true)); ball.addEventListener("pointercancel", drop(false));
    ball.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  root.CKStreetHoop = Object.assign(api, { attach });
})(typeof window !== "undefined" ? window : globalThis);
