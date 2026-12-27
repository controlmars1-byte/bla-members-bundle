/* Slingshot basketball on the street arena (owner, 27 Dec 2026). Hold the ball, pull back, let go.
   Just for fun. Players collect TOKENS, a game-only count that starts at zero. Tokens have no value and are not the website's Play Coins:
   the game never reads or changes coins, picks, levels or results, and never talks to the server. The count is kept in this browser only.
   Every shot is decided only by the pull, the wind on the compass and the level the ball is on. The wind is picked at random
   between shots and is always shown before the player shoots. Level 1 is very hard and it gets easier up to Level 10.
   All distances are in hundredths of the picture's width, so a shot plays the same on every screen. */
(function (root) {
  const TALL = 100 * 530 / 968, G = 90, GUST = 0.7, POWER = 8.5, MAX = 14, SMALL = 0.42;
  const RIM = { x: 65.62, y: 7.15, half: 1.87, ball: 1.39, open: 0.58, roll: 0.85 }; // open: this close is a swish; roll: this close still rolls in
  function clampPull(x, y) {
    const n = Math.hypot(x, y), k = n > MAX ? MAX / n : 1;
    return [x * k, y * k];
  }
  // The higher the member's level, the more a near miss is steered towards the rim: none at Level 1, most of the way at Level 10.
  const help = (level) => 0.72 * ((Math.max(1, Math.min(10, Number(level) || 1)) - 1) / 9) ** 0.8;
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
    return { vx, up, ax, g, off, land, reach: land, call: Math.abs(off) <= RIM.roll ? "in" : Math.abs(off) <= RIM.half + RIM.ball ? "rim" : "miss" };
  }
  const at = (x, y, s, t) => [x + s.vx * t + s.ax * t * t / 2, y - s.up * t + s.g * t * t / 2];

  // The painted square on the backboard. It lights up on every third shot, and only then is it generous.
  const SQUARE = { x: 65, half: 1.05, y: 5.2, tight: 0.4 };
  const TOKENS = { swish: 10, roll: 10, glass: 15, bank: 25, wall: 100, chest: 100 };
  // One part of the game opens with each ladder level (owner, 27 Dec 2026).
  const UNLOCKS = [[2, "blitz", "24-second Blitz"], [3, "trick", "Trick shot"], [4, "glass", "Bank shots"], [5, "fire", "On fire streaks"], [6, "wall", "Wall shots"], [7, "chest", "Chest jackpot"]];
  const opened = (level) => Object.fromEntries(UNLOCKS.map(([at, id]) => [id, level >= at]));
  const nextUnlock = (level) => UNLOCKS.find(([at]) => at > level) || null;
  const BLITZ = { seconds: 24, times: 10 }, TRICK = { times: 20 };
  // The wall with the chain-link fence on it: a ball going left can bounce off it, between its foot and its top, and come back to the hoop.
  const WALL = { x: 52, foot: (x) => 23.8 - 0.31 * x, top: (x) => 5.2 - 0.125 * (x - 42), back: 0.85, up: 0.95, open: 1 };
  // During a jackpot the chest is a target too, but only for a ball that has come off the right side of the rim.
  const CHEST = { x: 71, half: 3, y: 39.5 };
  const offRim = (s) => { const off = Math.abs(s.off); return { vx: Math.sign(s.off) * (3 + 3.2 * off), vy: -(20 - 3 * off) }; };
  // What happens to a shot, worked out in full before it is drawn: { kind, make, at } with the time it reaches the hoop or fence.
  function result(x, y, pull, level, wind, { lit = false, jackpot = false, glass = false, wall: walls = false } = {}) {
    const s = shot(x, y, pull, level, wind);
    if (s.land) {
      const off = Math.abs(s.off);
      if (off <= RIM.open) return { s, kind: "swish", make: true, t: s.land };
      const rise = s.up * s.up - 2 * s.g * (y - SQUARE.y), t = rise > 0 ? (s.up + Math.sqrt(rise)) / s.g : 0, miss = Math.abs(at(x, y, s, t)[0] - SQUARE.x);
      if ((glass || lit) && t && miss <= (lit ? SQUARE.half : SQUARE.tight)) return { s, kind: lit ? "bank" : "glass", make: true, t };
      if (off <= RIM.roll) return { s, kind: "roll", make: true, t: s.land };
      if (off <= RIM.half + RIM.ball) {
        const b = offRim(s), fall = (-b.vy + Math.sqrt(b.vy * b.vy + 2 * G * (CHEST.y - RIM.y))) / G;
        if (jackpot && Math.abs(RIM.x + s.off + b.vx * fall - CHEST.x) <= CHEST.half) return { s, kind: "chest", make: true, t: s.land, fall };
        return { s, kind: "brick", make: false, t: s.land };
      }
    }
    // A shot going left meets the wall. It comes back with most of its speed, and drops in only if the angle was right.
    for (let t = s.reach * 0.3; t < s.reach + 0.5; t += 1 / 240) {
      const [px, py] = at(x, y, s, t), vx = s.vx + s.ax * t;
      if (vx >= 0 || px > WALL.x || py > WALL.foot(px)) continue;
      if (py < WALL.top(px)) break; // over the top
      const bx = -vx * WALL.back, up = (s.up - s.g * t) * WALL.up;
      const path = (now) => { const u = now - t; return [px + bx * u + s.ax * u * u / 2, py - up * u + s.g * u * u / 2]; };
      const under = up * up - 2 * s.g * (py - RIM.y), u = under > 0 ? (up + Math.sqrt(under)) / s.g : 0, wall = { t, path };
      if (walls && u > 0.12 && Math.abs(path(t + u)[0] - RIM.x) <= WALL.open) return { s, kind: "wall", make: true, t: t + u, wall };
      if (t > s.reach * 0.62) return { s, kind: "fence", make: false, t };
      return { s, kind: "brick", make: false, t: t + Math.max(0.2, u), wall };
    }
    return { s, kind: "air", make: false, t: s.reach + 0.45 };
  }
  // Tokens and streaks. Three clean makes in a row, or any four, light the ball. Any miss puts it out.
  const newRun = (tokens = 0, best = 0) => ({ tokens, best, makes: 0, clean: 0, times: 1 });
  function count(run, kind, { fire = true, fixed = 0 } = {}) {
    const worth = TOKENS[kind];
    if (!worth) return { ...run, makes: 0, clean: 0, times: 1, won: 0, lit: false };
    const makes = run.makes + 1, clean = kind === "swish" || kind === "bank" || kind === "wall" ? run.clean + 1 : 0;
    const times = !fire ? 1 : run.times > 1 ? (makes >= 6 ? 3 : 2) : clean >= 3 || makes >= 4 ? 2 : 1;
    const won = worth * (fixed || times);
    return { tokens: run.tokens + won, best: Math.max(run.best, makes), makes, clean, times, won, lit: times > run.times };
  }
  const WORDS = { swish: "Swish", bank: "Bank!", glass: "Off glass", roll: "Shooter's roll", brick: "Brick", air: "Airball", fence: "Fence clang", wall: "Off the wall!", chest: "Jackpot!" };
  const BUZZ = { swish: 18, bank: [14, 30, 14], glass: 16, roll: [8, 40, 8, 40, 16], brick: [30], air: 0, fence: [12, 20, 12, 20, 12], wall: [14, 30, 14, 30, 14], chest: [20, 30, 20, 30, 40] };
  const api = { UNLOCKS, BLITZ, TRICK, opened, nextUnlock, newWind, push, help, RIM, SQUARE, TOKENS, WALL, CHEST, WORDS, MAX, POWER, G, clampPull, shot, at, result, newRun, count };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  function attach(stage, ball) {
    const NS = "http://www.w3.org/2000/svg", layer = (n, tag = "div") => { const d = document.createElement(tag); d.className = n; d.setAttribute("aria-hidden", "true"); return d; };
    const shell = stage.closest(".canvas-shell") || stage;
    const back = layer("sa-hoop sa-hoop-back"), front = layer("sa-hoop sa-hoop-front"), square = layer("sa-lit"), call = layer("sa-call", "b"), sling = document.createElementNS(NS, "svg");
    sling.setAttribute("class", "sa-sling"); sling.setAttribute("viewBox", `0 0 100 ${TALL}`); sling.setAttribute("aria-hidden", "true");
    const first = stage.querySelector(".sa-tag"); stage.insertBefore(back, first); stage.insertBefore(square, first); stage.append(front, sling); shell.append(call); // the words stay in the middle of the window when the court slides
    const toss = ball.querySelector(".sa-toss"), hint = document.createElement("i");
    hint.className = "sa-hint"; hint.textContent = "Hold, pull back, let go"; ball.append(hint);
    toss.prepend(layer("sa-flame", "i"));
    // The compass sits in the corner of the window, not on the picture, so it stays put when the court slides.
    const dial = layer("sa-wind");
    dial.innerHTML = '<div class="sa-dial"><s>N</s><s>E</s><s>S</s><s>W</s><i class="sa-needle"></i></div><b></b>';
    shell.append(dial);
    // The score has its own bar above the court, so it never covers a pick, a badge or the coins.
    const bar = layer("sa-score"); bar.removeAttribute("aria-hidden"); shell.before(bar);
    const KEY = "ck.hoop.v1", whole = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
    let kept = {}; try { kept = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { /* private window: starts from zero */ }
    let run = newRun(whole(kept.tokens), whole(kept.best)), wind = null, turn = 0, shots = 0, jackpot = 0, clock = 0, blitz = null, trick = null;
    const used = kept.used && typeof kept.used === "object" ? kept.used : {};
    const rank = () => Number(ball.dataset.own) || 1, can = () => opened(rank()), rung = () => `${ball.dataset.ladder || "none"}:${rank()}`;
    const badge = layer("sa-jackpot", "b"); stage.append(badge);
    // Three makes in a row open the chest for ten seconds.
    function open() {
      jackpot = performance.now() + 10000; clearInterval(clock); stage.classList.add("is-jackpot");
      const tick = () => { const left = Math.ceil((jackpot - performance.now()) / 1000); badge.textContent = `Jackpot ${Math.max(0, left)}`; if (left <= 0 && !busy) { clearInterval(clock); stage.classList.remove("is-jackpot"); } };
      tick(); clock = setInterval(tick, 250);
    }
    function tally() {
      const go = used[rung()] || {}, free = can(), ahead = nextUnlock(rank()), mine = ball.dataset.own;
      bar.innerHTML = `<div class="sa-line">${blitz ? `<strong>Blitz ${Math.max(0, Math.ceil((blitz.end - performance.now()) / 1000))}s</strong><em>10X</em><span>Won <b>${blitz.won.toLocaleString("en-US")}</b></span></div>` : trick ? `<strong>One shot: ${trick === "wall" ? "off the wall" : "off the lit square"}</strong><em>20X</em></div>` : `<span>In a row <b>${run.makes}</b></span><em>${run.times}X</em><span>Best <b>${run.best}</b></span></div>${mine && ((free.blitz && !go.b) || (free.trick && !go.t)) ? `<div class="sa-line">${free.blitz && !go.b ? '<button type="button" data-hoop="blitz">24s Blitz \u00b7 10X</button>' : ""}${free.trick && !go.t ? '<button type="button" data-hoop="trick">Trick shot \u00b7 20X</button>' : ""}</div>` : ""}${ahead ? `<small>${mine ? "" : "Join a ladder. "}Level ${ahead[0]} unlocks ${ahead[2]}</small>` : ""}`}`;
      root.CKStreetArena?.tokens?.(run.tokens);
      try { localStorage.setItem(KEY, JSON.stringify({ tokens: run.tokens, best: run.best, used: Object.fromEntries(Object.entries(used).slice(-30)) })); } catch { /* not kept */ }
      bar.dataset.times = ball.dataset.fire = run.times;
    }
    function next() {
      wind = newWind();
      turn += ((wind.deg - turn) % 360 + 540) % 360 - 180; // the short way round
      dial.querySelector(".sa-needle").style.transform = `rotate(${turn}deg)`;
      dial.querySelector("b").textContent = "Wind " + wind.speed;
      dial.dataset.force = wind.speed > 14 ? "strong" : wind.speed > 8 ? "fresh" : "light";
      square.classList.toggle("is-lit", trick === "bank" || (can().glass && !blitz && !trick && shots % 3 === 2));
    }
    // Each rung of the ladder gives one Blitz and one trick shot. Starting one uses it up.
    bar.addEventListener("click", (e) => {
      const what = e.target.closest("[data-hoop]")?.dataset.hoop;
      if (!what || busy || held || blitz || trick) return;
      const key = rung(); used[key] = { ...used[key], [what === "blitz" ? "b" : "t"]: 1 };
      if (what === "trick") { trick = opened(rank()).wall && new Date().getDate() % 2 ? "wall" : "bank"; tally(); next(); return; }
      blitz = { end: performance.now() + BLITZ.seconds * 1000, won: 0 }; ball.classList.add("is-blitz"); hop(); tally(); next();
      blitz.timer = setInterval(() => { if (!blitz) return; tally(); if (performance.now() >= blitz.end && !busy && !held) finish(); }, 250);
    });
    const hop = () => root.CKStreetArena?.hop?.(1 + Math.floor(Math.random() * rank()));
    function finish() {
      const won = blitz.won; clearInterval(blitz.timer); blitz = null; ball.classList.remove("is-blitz");
      say(`Time! +${won}`, "fire"); ball.dispatchEvent(new Event("ck:ball-rest")); root.CKStreetArena?.settle?.(); tally(); next();
    }
    // The ladder moved the ball: a new level means new parts of the game.
    ball.addEventListener("ck:seat", () => { if (!blitz && !trick) { tally(); next(); } });
    tally(); next();
    let held = null, busy = false, pull = [0, 0], home = [0, 0], timer = 0;
    const level = () => Number(ball.dataset.court) || 1;
    const unit = () => stage.offsetWidth / 100;
    const show = (x, y, size) => { toss.style.transform = `translate(${((x - home[0]) * unit()).toFixed(2)}px,${((y - home[1]) * unit()).toFixed(2)}px) scale(${size.toFixed(3)})`; };
    const again = (el, name) => { el.classList.remove(name); void el.getBoundingClientRect(); el.classList.add(name); };
    const say = (text, kind) => { call.textContent = text; call.dataset.kind = kind; again(call, "is-on"); };
    function draw() {
      const [x, y] = [home[0] + pull[0], home[1] + pull[1]];
      show(x, y, 1);
      if (Math.hypot(...pull) < 1.5) { sling.replaceChildren(); return; }
      sling.replaceChildren(...[-3.4, 3.4].map((side) => {
        const l = document.createElementNS(NS, "line"); l.setAttribute("x1", home[0] + side); l.setAttribute("y1", home[1] - 1); l.setAttribute("x2", x + side * 0.7); l.setAttribute("y2", y); return l;
      }));
    }
    function rest() {
      busy = false; clearTimeout(timer); sling.replaceChildren(); toss.style.transform = ""; ball.classList.remove("is-held", "is-flying", "in-net");
      ball.dispatchEvent(new Event("ck:ball-rest")); // a level won during the shot moves the ball now
    }
    const trail = [];
    function smoke(x, y, size) {
      trail.unshift([x, y, size]); trail.length = Math.min(trail.length, 14);
      sling.replaceChildren(...trail.map(([a, b, z], i) => { const c = document.createElementNS(NS, "circle"); c.setAttribute("cx", a); c.setAttribute("cy", b); c.setAttribute("r", (3 * z * (1 - i / 15)).toFixed(2)); c.setAttribute("opacity", (0.5 * (1 - i / 14)).toFixed(2)); return c; }).reverse());
    }
    function fly() {
      const x0 = home[0] + pull[0], y0 = home[1] + pull[1], lit = square.classList.contains("is-lit"), r = result(x0, y0, pull, level(), wind, { lit, jackpot: jackpot > performance.now(), glass: can().glass, wall: can().wall || trick === "wall" }), s = r.s, begin = performance.now(), hot = run.times > 1;
      busy = true; shots++; trail.length = 0; sling.replaceChildren(); ball.classList.remove("is-held"); ball.classList.add("is-flying");
      let after = null, last = 0, due = false; // the ball once it has met the rim, the glass or the fence
      function meet() {
        const [x, y] = r.wall ? r.wall.path(r.t) : at(x0, y0, s, r.t);
        after = r.kind === "chest" || (r.kind === "brick" && !r.wall) ? { x, y, ...offRim(s) } : r.kind === "fence" ? { x, y, vx: 5, vy: 3 } : { x, y, vx: r.wall ? 6 : 0, vy: 0 };
        after.floor = r.kind === "fence" ? WALL.foot(x) + 6 : 13.6; after.hops = 0;
        if (r.kind !== "chest") settle();
        else say("Off the rim…", "roll");
      }
      function settle() {
        const special = trick ? (r.kind === trick ? TRICK.times : 0) : blitz ? BLITZ.times : 0;
        if (trick && !special) run = { ...run, won: 0, lit: false }; // the one shot was not the one asked for
        else run = count(run, r.kind, { fire: can().fire, fixed: special });
        if (blitz) blitz.won += run.won;
        trick = null; tally();
        if (can().chest && !blitz && r.make && r.kind !== "chest" && run.makes > 0 && run.makes % 3 === 0) due = true;
        const fire = run.lit && !special ? (run.times === 3 ? "King fire! 3X" : "On fire! 2X") : "";
        say((fire || WORDS[r.kind]) + (run.won ? ` +${run.won}` : ""), fire ? "fire" : r.make ? (r.kind === "roll" || r.kind === "chest" ? "roll" : "make") : "miss");
        if (r.kind === "chest") { jackpot = 0; again(stage, "is-payout"); }
        else if (r.make) { ball.classList.add("in-net"); again(back, "is-swish"); again(front, "is-swish"); }
        if (r.kind === "fence") again(stage, "is-clang");
        try { if (BUZZ[r.kind]) navigator.vibrate?.(BUZZ[r.kind]); } catch { /* not allowed here */ }
      }
      const step = (now) => {
        if (!busy) return;
        const t = (now - begin) / 1000;
        let x, y, size = 1 - (1 - SMALL) * Math.min(1, t / s.reach), over = false;
        if (t < r.t) {
          if (r.wall && t >= r.wall.t) { if (!r.wall.met) { r.wall.met = true; again(stage, "is-clang"); try { navigator.vibrate?.(12); } catch { /* not allowed here */ } } [x, y] = r.wall.path(t); } else [x, y] = at(x0, y0, s, t);
          if (hot) smoke(x, y, size); last = t;
        }
        else {
          if (!after) { sling.replaceChildren(); meet(); }
          const u = t - r.t, dt = Math.min(0.05, t - last); last = t;
          if (r.kind === "air") { [x, y] = at(x0, y0, s, t); over = u > 0.25 || y > TALL + 4; }
          else if (r.kind === "chest") {
            after.vy += G * dt; after.x += after.vx * dt; after.y += after.vy * dt; x = after.x; y = Math.min(after.y, CHEST.y); size = SMALL + 0.36 * Math.min(1, u / r.fall);
            if (after.y >= CHEST.y) { settle(); over = true; }
          } else if (r.make) {
            // Off the glass the ball first drops to the rim; a roll goes round the iron before it falls.
            const wait = r.kind === "roll" ? 0.42 : r.kind === "swish" || r.kind === "wall" ? 0 : 0.12, v = u - wait;
            if (v < 0) {
              const p = u / wait;
              if (r.kind === "roll") { const a = Math.PI * 3 * p, w = 1.1 * (1 - p * 0.7) * (after.x < RIM.x ? -1 : 1); x = RIM.x + Math.cos(a) * w; y = RIM.y - 0.5 + Math.sin(a) * 0.35; }
              else { x = after.x + (RIM.x - after.x) * p; y = after.y + (RIM.y - after.y) * p; }
            } else {
              x = RIM.x + (r.kind === "swish" || r.kind === "wall" ? (after.x - RIM.x) * Math.max(0, 1 - v * 6) : 0);
              y = RIM.y + (v < 0.28 ? 13 * v : 3.64 + 13 * (v - 0.28) + 45 * (v - 0.28) ** 2); over = y > 17;
              if (y > 11.5) ball.classList.remove("in-net");
            }
            size = SMALL;
          } else {
            // Misses bounce down the steps twice, each hop one step lower and a little nearer.
            after.vy += G * dt; after.x += after.vx * dt; after.y += after.vy * dt;
            if (after.y > after.floor && after.vy > 0) { after.y = after.floor; after.vy *= -0.5; after.vx = after.vx * 0.8 + 2; after.hops++; after.floor += 4; }
            x = after.x; y = after.y; size = SMALL + 0.06 * after.hops; over = after.hops > 2 || u > 1.6;
          }
        }
        show(x, y, size);
        if (!over) { requestAnimationFrame(step); return; }
        ball.classList.add("is-back"); timer = setTimeout(() => { rest(); if (blitz && performance.now() >= blitz.end) finish(); else { if (blitz) hop(); next(); } if (due) open(); setTimeout(() => ball.classList.remove("is-back"), 40); }, 170);
      };
      requestAnimationFrame(step);
    }
    ball.addEventListener("pointerdown", (e) => {
      if (busy || held || e.button > 0 || (blitz && performance.now() >= blitz.end)) return;
      e.preventDefault();
      // The ball rests a little above its court, on the spot where it bounces.
      home = [(ball.offsetLeft) / unit(), ball.offsetTop / unit() - 0.46 * ball.offsetHeight / unit()];
      held = { id: e.pointerId, x: e.clientX, y: e.clientY }; pull = [0, 0]; hint.remove();
      ball.setPointerCapture(e.pointerId); ball.classList.add("is-held"); draw();
    });
    ball.addEventListener("pointermove", (e) => {
      if (!held || e.pointerId !== held.id) return;
      const move = [e.clientX - held.x, e.clientY - held.y], [mx, my] = root.CKStreetArena?.local?.(...move) || move;
      pull = clampPull(mx / unit(), my / unit()); draw();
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
