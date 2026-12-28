/* STRAIGHT SHOT: slingshot basketball on the street arena (owner, 27 Dec 2026). Hold the ball, pull back, let go.
   Just for fun. Players collect TOKENS, a game-only count that starts at zero. Tokens have no value and are not the website's Play Coins:
   the game never reads or changes coins, picks, levels or results. token-board.js tells the site which shots were made, and the site adds up the tokens.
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
  const TOKENS = { swish: 10, roll: 10, glass: 15, bank: 25, wall: 100, chest: 100, step: 50, rebound: 50 };
  // Every ladder level has its own game (owner, 27 Dec 2026): [level, id, name, how to play, what it pays].
  const UNLOCKS = [
    [1, "play", "Straight Shot", "Hold the ball, pull back and let go. Check the wind first.", "10 tokens a basket."],
    [2, "blitz", "24-second Blitz", "Tap Start. You have 24 seconds, and the ball jumps to a new step after every shot.", "Your first go on each level pays 10X. After that it is 10 tokens a basket."],
    [3, "trick", "Trick shot", "Bounce the ball off the glowing step and into the hoop. The step changes every day.", "50 tokens. Your first try on each level pays 20X."],
    [4, "glass", "Bank shots", "Only shots off the lit square on the backboard count.", "25 tokens a basket."],
    [5, "fire", "On fire", "Three clean baskets in a row light the ball. After five the hoop slides and the wind gets strong. One miss puts it out.", "10 tokens, then 2X, then 3X."],
    [6, "wall", "Wall shots", "Only shots that bounce off the fence wall first count.", "100 tokens a basket."],
    [7, "chest", "Chest jackpot", "Every basket opens the chest for 10 seconds. Then drop the ball in off the right side of the rim.", "10 tokens a basket, 100 for the chest."],
    [8, "rebound", "Rebound shot", "When the ball comes off the rim, tap the court as it reaches the top of its bounce. One tap only.", "50 tokens a tip-in, 10 for a normal basket."],
    [9, "ghost", "Beat AI Tiffany", "Follow the ghost line and make her shot of the day.", "Your first try each day pays 10X. After that it is 10 tokens a basket."],
    [10, "money", "Money Ball", "Sink the crowned ball. Your first ball is crowned, then every fifth one.", "100X for the first one on each ladder, 10X for the others."],
  ];
  const opened = (level) => Object.fromEntries(UNLOCKS.map(([at, id]) => [id, level >= at]));
  const nextUnlock = (level) => UNLOCKS.find(([at]) => at > level) || null;
  // Games where only one kind of basket counts, and what the court says about the others.
  const NEED = { trick: [["step"], "Not off the step"], glass: [["bank", "glass"], "Off the glass only"], wall: [["wall"], "Off the wall only"] };
  const BLITZ = { seconds: 24, times: 10 }, TRICK = { times: 20 }, GHOST = { times: 10 }, STREET = { after: 5, slide: 2.6 }, TIP = { up: 22, g: 44, near: 3.4 }, MONEY = { times: 100, every: 5, later: 10 };
  // The step that glows today, never the one the ball is on. The same for everyone all day.
  const dayNumber = (d = new Date()) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const STEPS = { 3: [6, 5], 4: [6, 7], 5: [6, 7], 6: [7, 8], 7: [8, 6], 8: [7, 9], 9: [8, 7], 10: [8, 9] }; // only steps the ball can really come off from there
  const glowing = (day, own) => (STEPS[own] || STEPS[3])[day % 2];
  const dayWind = (day) => ({ deg: day * 5 % 16 * 22.5, speed: 3 + day * 7 % 10 });
  // The wall with the chain-link fence on it: a ball going left can bounce off it, between its foot and its top, and come back to the hoop.
  const WALL = { x: 52, foot: (x) => 23.8 - 0.31 * x, top: (x) => 5.2 - 0.125 * (x - 42), back: 0.85, up: 0.95, open: 1 };
  // During a jackpot the chest is a target too, but only for a ball that has come off the right side of the rim.
  const CHEST = { x: 71, half: 3, y: 39.5, lid: [91.2, 9.2] }; // lid: where the open chest is in the picture. The rest only decides how hard the bounce is to make.
  const offRim = (s) => { const off = Math.abs(s.off); return { vx: Math.sign(s.off) * (3 + 3.2 * off), vy: -(20 - 3 * off) }; };
  // What happens to a shot, worked out in full before it is drawn: { kind, make, at } with the time it reaches the hoop or fence.
  function result(x, y, pull, level, wind, { lit = false, jackpot = false, glass = false, wall: walls = false, step = null } = {}) {
    // A trick shot comes down on the glowing step first and has to bounce from there into the hoop. No help from the level here.
    if (step) {
      const s = shot(x, y, pull, 1, wind), drop = s.up * s.up - 2 * s.g * (y - step.y), t = s.up > 0 && drop > 0 ? (s.up + Math.sqrt(drop)) / s.g : 0;
      const [px] = at(x, y, s, t);
      if (t && Math.abs(px - step.x) <= step.half) {
        const bx = (s.vx + s.ax * t) * 0.82, up = (s.g * t - s.up) * 0.8, path = (now) => { const u = now - t; return [px + bx * u + s.ax * u * u / 2, step.y - up * u + s.g * u * u / 2]; };
        const under = up * up - 2 * s.g * (step.y - RIM.y + 1.2), u = under > 0 ? (up + Math.sqrt(up * up - 2 * s.g * (step.y - RIM.y))) / s.g : 0, wall = { t, path };
        const wide = u ? path(t + u)[0] - RIM.x : 99;
        if (Math.abs(wide) <= 2.4 + 1.6 * help(level)) return { s, kind: "step", make: true, t: t + u, wall: { t, path: (now) => { const [a, b] = path(now); return [a - wide * (now - t) / u, b]; } } };
        return { s, kind: "brick", make: false, t: t + Math.max(0.3, u), wall };
      }
    }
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
      if (walls && u > 0.12 && Math.abs(path(t + u)[0] - RIM.x) <= WALL.open + 1.8 * help(level)) return { s, kind: "wall", make: true, t: t + u, wall };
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
    const makes = run.makes + 1, clean = kind === "swish" || kind === "bank" || kind === "wall" || kind === "step" ? run.clean + 1 : 0;
    const times = !fire ? 1 : run.times > 1 ? (makes >= 6 ? 3 : 2) : clean >= 3 || makes >= 4 ? 2 : 1;
    const won = worth * (fixed || times);
    return { tokens: run.tokens + won, best: Math.max(run.best, makes), makes, clean, times, won, lit: times > run.times };
  }
  const WORDS = { swish: "Swish", bank: "Bank!", glass: "Off glass", roll: "Shooter's roll", brick: "Brick", air: "Airball", fence: "Fence clang", wall: "Off the wall!", chest: "Jackpot!", step: "Trick shot!", rebound: "Tipped in!" };
  const BUZZ = { swish: 18, bank: [14, 30, 14], glass: 16, roll: [8, 40, 8, 40, 16], brick: [30], air: 0, fence: [12, 20, 12, 20, 12], wall: [14, 30, 14, 30, 14], chest: [20, 30, 20, 30, 40], step: [14, 30, 14, 30, 30], rebound: [14, 30, 14] };
  const api = { offRim, UNLOCKS, BLITZ, TRICK, GHOST, STREET, TIP, MONEY, dayNumber, glowing, dayWind, opened, nextUnlock, NEED, newWind, push, help, RIM, SQUARE, TOKENS, WALL, CHEST, WORDS, MAX, POWER, G, clampPull, shot, at, result, newRun, count };
  if (typeof module !== "undefined" && module.exports) { module.exports = api; return; }

  function attach(stage, ball) {
    const NS = "http://www.w3.org/2000/svg", layer = (n, tag = "div") => { const d = document.createElement(tag); d.className = n; d.setAttribute("aria-hidden", "true"); return d; };
    const shell = stage.closest(".canvas-shell") || stage;
    const back = layer("sa-hoop sa-hoop-back"), front = layer("sa-hoop sa-hoop-front"), square = layer("sa-lit"), call = layer("sa-call", "b"), sling = document.createElementNS(NS, "svg");
    sling.setAttribute("class", "sa-sling"); sling.setAttribute("viewBox", `0 0 100 ${TALL}`); sling.setAttribute("aria-hidden", "true");
    const first = stage.querySelector(".sa-tag"); stage.insertBefore(back, first); stage.insertBefore(square, first); stage.append(front, sling); shell.append(call); // the words stay in the middle of the window when the court slides
    // AI Tiffany's shot of the day is drawn as a ghost line, and the net throws sparks when the ball drops in.
    const haunt = document.createElementNS(NS, "svg"); haunt.setAttribute("class", "sa-ghost"); haunt.setAttribute("viewBox", `0 0 100 ${TALL}`); haunt.setAttribute("aria-hidden", "true"); stage.append(haunt);
    const sparks = layer("sa-sparks"); stage.append(sparks);
    const clock24 = layer("sa-clock", "b"); stage.append(clock24);
    const toss = ball.querySelector(".sa-toss"), hint = document.createElement("i");
    hint.className = "sa-hint"; hint.textContent = "Hold, pull back, let go"; ball.append(hint);
    ball.querySelector(".sa-hop").prepend(layer("sa-flame", "i"));
    // The compass sits in the corner of the window, not on the picture, so it stays put when the court slides.
    const dial = layer("sa-wind");
    dial.removeAttribute("aria-hidden");
    dial.setAttribute("role", "button");
    dial.setAttribute("tabindex", "0");
    dial.setAttribute("aria-label", "Interactive wind compass: tap to check wind direction");
    dial.innerHTML = '<div class="sa-dial"><s>N</s><s>E</s><s>S</s><s>W</s><i class="sa-needle"></i></div><b></b>';
    shell.append(dial);
    const gust = layer("sa-gust");
    gust.innerHTML = "<i></i><i></i><i></i>";
    shell.append(gust);
    // The score has its own bar above the court, so it never covers a pick, a badge or the coins.
    const bar = layer("sa-score"); bar.removeAttribute("aria-hidden"); shell.before(bar);
    const KEY = "ck.hoop.v1", whole = (v) => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
    let kept = {}; try { kept = JSON.parse(localStorage.getItem(KEY) || "{}") || {}; } catch { /* private window: starts from zero */ }
    let run = newRun(whole(kept.tokens), whole(kept.best)), wind = null, turn = 0, shots = 0, jackpot = 0, clock = 0, blitz = null, one = null, slide = 0, mute = kept.mute === true;
    // Levels whose card the member has swiped away. Those never come back.
    const seen = new Set(Array.isArray(kept.cards) ? kept.cards.filter((n) => n >= 1 && n <= 10) : []);
    const used = kept.used && typeof kept.used === "object" ? kept.used : {};
    let game = Number(ball.dataset.own) || 1, sat = ""; // the game being played: the member's own level, or an earlier one they picked
    const rank = () => Number(ball.dataset.own) || 1, kind = () => UNLOCKS[game - 1][1], can = () => ({ [kind()]: true }), rung = () => `${ball.dataset.ladder || "none"}:${rank()}`;
    const today = () => "day:" + dayNumber(), street = () => can().fire && !blitz && !one && run.makes >= STREET.after;
    // Sounds are made here, not downloaded: a net, a rim, a chain-link fence and a jackpot.
    let ears = null;
    function hear(kind) {
      if (mute) return;
      try {
        ears = ears || new (root.AudioContext || root.webkitAudioContext)(); if (ears.state === "suspended") ears.resume();
        const now = ears.currentTime, fade = (from, loud, long) => { const g = ears.createGain(); g.gain.setValueAtTime(loud, from); g.gain.exponentialRampToValueAtTime(0.0001, from + long); g.connect(ears.destination); return g; };
        const tone = (hz, long, loud, type = "sine", wait = 0) => { const o = ears.createOscillator(); o.type = type; o.frequency.value = hz; o.connect(fade(now + wait, loud, long)); o.start(now + wait); o.stop(now + wait + long); };
        const hiss = (hz, long, loud) => { const b = ears.createBuffer(1, Math.ceil(ears.sampleRate * long), ears.sampleRate), d = b.getChannelData(0); let n = 7; for (let i = 0; i < d.length; i++) { n = n * 16807 % 2147483647; d[i] = n / 1073741824 - 1; } const s = ears.createBufferSource(), f = ears.createBiquadFilter(); s.buffer = b; f.type = "bandpass"; f.frequency.value = hz; f.Q.value = 0.8; s.connect(f); f.connect(fade(now, loud, long)); s.start(now); };
        if (kind === "bounce") tone(95, 0.16, 0.3);
        else if (kind === "brick") { tone(210, 0.22, 0.2, "triangle"); tone(530, 0.12, 0.06, "square"); }
        else if (kind === "fence") { [820, 1230, 1710, 2380].forEach((hz, i) => tone(hz, 0.5 - i * 0.07, 0.05, "square", i * 0.018)); hiss(3200, 0.3, 0.12); }
        else if (kind === "prize") [523, 659, 784, 1047].forEach((hz, i) => tone(hz, 0.3, 0.12, "triangle", i * 0.08));
        else if (kind === "wind") { tone(880, 0.09, 0.08, "triangle", 0); tone(1320, 0.14, 0.08, "sine", 0.05); hiss(1400, 0.28, 0.14); }
        else if (kind === "make") hiss(1900, 0.32, 0.35);
      } catch { /* no sound on this device */ }
    }
    const badge = layer("sa-jackpot", "b"); stage.append(badge);
    // Three makes in a row open the chest for ten seconds.
    function open() {
      jackpot = performance.now() + 10000; clearInterval(clock); stage.classList.add("is-jackpot");
      const tick = () => { const left = Math.ceil((jackpot - performance.now()) / 1000); badge.textContent = `Jackpot ${Math.max(0, left)}`; if (left <= 0 && !busy) { clearInterval(clock); stage.classList.remove("is-jackpot"); } };
      tick(); clock = setInterval(tick, 250);
    }
    const DEALS = { blitz: ["b", BLITZ.times], trick: ["t", TRICK.times], ghost: ["g", GHOST.times], money: ["m", MONEY.times] };
    const book = (id) => (id === "ghost" ? today() : rung()), spent = (id) => !!(used[book(id)] || {})[DEALS[id][0]];
    const note = (...e) => root.CKTokenBoard?.note?.(e); // tells the site what happened, never how many tokens
    const spend = (id) => { used[book(id)] = { ...used[book(id)], [DEALS[id][0]]: 1 }; };
    // Gets the next ball ready for the game being played.
    function arm() {
      one = null; haunt.replaceChildren(); stage.querySelector(".is-glow")?.classList.remove("is-glow"); ball.classList.remove("is-money");
      const id = kind(), big = DEALS[id] && !spent(id);
      if (id === "trick") { const n = glowing(dayNumber(), rank()), [x, y] = root.CKStreetArena.spot(n); one = { id, times: big ? TRICK.times : 1, big, step: { x, y: y - 2, half: 3 } }; stage.querySelector(`[data-court="${n}"]`)?.classList.add("is-glow"); }
      if (id === "ghost") { one = { id, times: big ? GHOST.times : 1, big, wind: dayWind(dayNumber()) }; trace(); }
      if (id === "money" && (big || shots % MONEY.every === MONEY.every - 1)) { one = { id, times: big ? MONEY.times : MONEY.later, big }; ball.classList.add("is-money"); }
    }
    const pic = (d) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`, horn = '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/>';
    const ICON = { ball: pic('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6c4 3.6 4 9.2 0 12.8M18.4 5.600c-4 3.6-4 9.2 0 12.8"/>'), list: pic('<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>'), on: pic(horn + '<path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11"/>'), off: pic(horn + '<path d="m16 9.500 5 5m0-5-5 5"/>') };
    function tally() {
      const left = blitz ? Math.max(0, Math.ceil((blitz.end - performance.now()) / 1000)) : 0, id = kind();
      const pays = blitz ? blitz.times : one ? one.times : run.times;
      const line = blitz ? `<strong>${left}s left</strong><em>${pays}X</em><span>Won <b>${blitz.won.toLocaleString("en-US")}</b></span>`
        : `${one?.big ? "<strong>First try</strong>" : one?.id === "money" ? "<strong>Crowned ball</strong>" : `<span>In a row <b>${run.makes}</b></span>`}<em>${pays}X</em><span>Best <b>${run.best}</b></span>`;
      const start = id === "blitz" && !blitz ? `<button type="button" data-hoop="blitz">Start ${spent("blitz") ? "again" : `\u00b7 ${BLITZ.times}X`}</button>` : "";
      const html = `<strong class="sa-name">${UNLOCKS[game - 1][2]}</strong><small>${ball.dataset.own ? `Level ${game} game` : "Join a ladder to unlock a new game on every level"}</small><div class="sa-line">${line}</div>${street() ? "<small>Five in a row: the hoop is moving</small>" : ""}${blitz ? "" : `<div class="sa-line sa-deals">${start}<a class="sa-lol" href="/game/index.html">${ICON.ball}<span>LOL NBA</span></a><button type="button" class="is-quiet" data-hoop="games">${ICON.list}<span>All games</span></button><button type="button" class="is-quiet" data-hoop="sound" aria-pressed="${!mute}">${mute ? ICON.off : ICON.on}<span>Sound ${mute ? "off" : "on"}</span></button></div>`}`;
      if (bar.dataset.html !== html) { bar.dataset.html = html; bar.innerHTML = html; }
      clock24.textContent = left; stage.classList.toggle("is-blitz", !!blitz);
      root.CKStreetArena?.tokens?.(run.tokens);
      const few = (o) => Object.fromEntries(Object.entries(o).slice(-30));
      try { localStorage.setItem(KEY, JSON.stringify({ tokens: run.tokens, best: run.best, used: few(used), cards: [...seen], mute })); } catch { /* not kept */ }
      bar.dataset.times = ball.dataset.fire = run.times;
    }
    // The rules pop up when a level is reached, and are listed with every game under All games, with the locked ones greyed out.
    const arena = shell.closest(".sa-arena") || shell, popup = document.createElement("div");
    popup.className = "sa-pop"; popup.hidden = true; popup.setAttribute("role", "dialog"); popup.setAttribute("aria-modal", "true"); popup.setAttribute("aria-labelledby", "sa-pop-title"); arena.append(popup);
    // One small see-through card for each new level. Swipe it left or right (or press the cross) and it is gone for good.
    let card = null;
    function levelCard(level) {
      card?.remove(); card = null;
      if (!level || seen.has(level)) return;
      const [, , name, how, pays] = UNLOCKS[level - 1], c = card = document.createElement("div");
      c.className = "sa-level"; c.setAttribute("role", "region"); c.setAttribute("aria-label", `Level ${level} unlocked`);
      c.innerHTML = `<button type="button" aria-label="Remove this card">\u2715</button><img class="sa-badge" src="/art/ladder/badge-${level}.webp" alt="" width="84" height="84" draggable="false"><small>Level ${level} unlocked</small><h2>${name}</h2><p>${how}</p><p class="sa-level-pays">${pays}</p><i aria-hidden="true">\u2190 Swipe to remove \u2192</i>`;
      shell.append(c);
      const gone = (way) => {
        if (card !== c) return;
        card = null; seen.add(level); note("c", level); tally(); c.classList.add("is-gone"); c.style.transform = `translate(calc(-50% + ${way * 130}%),-50%) rotate(${way * 24}deg)`; setTimeout(() => c.remove(), 320);
      };
      let from = null, move = 0;
      const place = () => { c.style.transform = move ? `translate(calc(-50% + ${move}px),-50%) rotate(${(move / 14).toFixed(1)}deg)` : ""; };
      c.querySelector("button").addEventListener("click", () => gone(1));
      c.addEventListener("pointerdown", (e) => { if (e.target.closest("button")) return; from = [e.pointerId, e.clientX, e.clientY]; try { c.setPointerCapture(e.pointerId); } catch { /* already let go */ } c.classList.add("is-held"); });
      c.addEventListener("pointermove", (e) => { if (!from || e.pointerId !== from[0]) return; const d = [e.clientX - from[1], e.clientY - from[2]]; move = (root.CKStreetArena?.local?.(...d) || d)[0]; place(); });
      const end = (e) => { if (!from || e.pointerId !== from[0]) return; from = null; c.classList.remove("is-held"); if (e.type === "pointerup" && Math.abs(move) > 70) gone(Math.sign(move)); else { move = 0; place(); } };
      c.addEventListener("pointerup", end); c.addEventListener("pointercancel", end);
    }
    function show10(level) {
      if (blitz || busy || held) return;
      const list = !level, [n, , name, how, pays] = UNLOCKS[(level || 1) - 1];
      popup.innerHTML = `<div class="sa-pop-card">${list ? `<h2 id="sa-pop-title">All games</h2><p>Tap a game to play it. The rules are under each name. Locked games open at the level shown.</p><ol class="sa-all">${UNLOCKS.map(([at, , title, rules, pay]) => `<li><button type="button" data-pop="${at}" ${at > rank() ? "disabled" : ""}><img src="/art/ladder/badge-${at}.webp" alt="" width="44" height="44"><b>${at}</b><span>${title}<small>${rules} ${pay}</small></span><i>${at > rank() ? `Level ${at}` : at === game ? "Playing" : "Play"}</i></button></li>`).join("")}</ol><button type="button" class="is-quiet" data-pop="close">Close</button>`
        : `<img class="sa-badge" src="/art/ladder/badge-${n}.webp" alt="" width="112" height="112"><small>Level ${n} game</small><h2 id="sa-pop-title">${name}</h2><h3>How to play</h3><p>${how}</p><h3>What it pays</h3><p>${pays}</p><button type="button" data-pop="play" data-level="${n}">Play</button><button type="button" class="is-quiet" data-pop="games">All games</button>`}</div>`;
      popup.hidden = false; popup.querySelector("button:not([disabled])").focus({ preventScroll: true });
    }
    function play(level) {
      game = Math.max(1, Math.min(rank(), level)); jackpot = 0; run = { ...run, makes: 0, clean: 0, times: 1 }; shots = 0; note("g", game, ball.dataset.ladder || ""); arm(); tally(); next();
    }
    const shut = () => { popup.hidden = true; bar.querySelector('[data-hoop="games"]')?.focus({ preventScroll: true }); };
    popup.addEventListener("click", (e) => {
      const b = e.target.closest("[data-pop]"); if (!b) { if (e.target === popup) shut(); return; }
      if (b.dataset.pop === "close") shut();
      else if (b.dataset.pop === "games") show10(0);
      else if (b.dataset.pop === "play") { if (Number(b.dataset.level) !== game) play(Number(b.dataset.level)); shut(); }
      else { play(Number(b.dataset.pop)); show10(game); }
    });
    popup.addEventListener("keydown", (e) => {
      if (e.key === "Escape") { e.stopPropagation(); shut(); return; }
      if (e.key !== "Tab") return;
      const all = [...popup.querySelectorAll("button:not([disabled])")], end = e.shiftKey ? all[0] : all[all.length - 1];
      if (document.activeElement === end) { e.preventDefault(); (e.shiftKey ? all[all.length - 1] : all[0]).focus(); }
    });
    const DIRS = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
    const compassDir = (deg) => DIRS[Math.round(((Number(deg) || 0) % 360 + 360) % 360 / 45) % 8];
    function next() {
      wind = one?.wind || (one?.step ? fair() : newWind()); if (street()) { wind.speed = Math.max(15, wind.speed); sway(); }
      turn += ((wind.deg - turn) % 360 + 540) % 360 - 180; // the short way round
      dial.querySelector(".sa-needle").style.transform = `rotate(${turn}deg)`;
      dial.querySelector("b").textContent = "Wind " + wind.speed;
      dial.dataset.force = wind.speed > 14 ? "strong" : wind.speed > 8 ? "fresh" : "light";
      dial.setAttribute("aria-label", `Wind ${wind.speed} blowing ${compassDir(wind.deg)}. Tap to preview wind gust.`);
      square.classList.toggle("is-lit", !!can().glass);
    }
    function pingCompass() {
      if (!wind) return;
      turn += 360;
      dial.querySelector(".sa-needle").style.transform = `rotate(${turn}deg)`;
      dial.classList.add("is-ping");
      clearTimeout(dial._pingT);
      dial._pingT = setTimeout(() => dial.classList.remove("is-ping"), 650);
      const deg = Number(wind.deg) || 0;
      const forceColor = wind.speed > 14 ? "#ff7a5c" : wind.speed > 8 ? "#ffd36b" : "#5dffb0";
      gust.style.setProperty("--w", forceColor);
      [...gust.children].forEach((barEl, idx) => {
        const offset = (idx - 1) * 18;
        barEl.style.transform = `translate(-50%,-50%) rotate(${deg}deg) translateY(${offset}px)`;
      });
      again(gust, "is-on");
      hear("wind");
      say(`Wind ${wind.speed} · ${compassDir(deg)}`, "roll");
    }
    dial.addEventListener("pointermove", (e) => {
      if (still) return;
      const r = dial.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
      const py = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
      dial.style.setProperty("--rx", ((0.5 - py) * 24).toFixed(1) + "deg");
      dial.style.setProperty("--ry", ((px - 0.5) * 24).toFixed(1) + "deg");
    }, { passive: true });
    dial.addEventListener("pointerdown", (e) => { e.stopPropagation(); dial.classList.add("is-pressed"); });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) {
      dial.addEventListener(ev, () => {
        dial.classList.remove("is-pressed");
        dial.style.setProperty("--rx", "0deg");
        dial.style.setProperty("--ry", "0deg");
      }, { passive: true });
    }
    dial.addEventListener("click", (e) => { e.stopPropagation(); pingCompass(); });
    dial.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pingCompass(); }
    });
    bar.addEventListener("click", (e) => {
      const what = e.target.closest("[data-hoop]")?.dataset.hoop;
      if (what === "sound") { mute = !mute; tally(); hear("make"); return; }
      if (!what || busy || held || blitz) return;
      if (what === "rules") { show10(game); return; }
      if (what === "games") { show10(0); return; }
      const times = spent("blitz") ? 1 : BLITZ.times; spend("blitz"); note("b");
      blitz = { end: performance.now() + BLITZ.seconds * 1000, won: 0, times }; ball.classList.add("is-blitz"); hop(); tally(); next();
      blitz.timer = setInterval(() => { if (!blitz) return; tally(); if (performance.now() >= blitz.end && !busy && !held) finish(); }, 250);
    });
    // A trick shot gets a wind it can really be made in. Every other shot takes the wind as it comes.
    function fair() {
      const [x, y] = spot(), list = [];
      for (const speed of [3, 6, 10]) for (let i = 0; i < 16; i++) {
        const w = { deg: i * 22.5, speed }; let ways = 0;
        for (let a = 2; a < 14; a += 0.4) for (let b = -10; b < 10; b += 0.2) if (Math.hypot(a, b) <= MAX && result(x + b, y + a, [b, a], level(), w, { step: one.step }).kind === "step") ways++;
        list.push([ways, w]);
      }
      return list.sort((p, q) => q[0] - p[0])[Math.floor(Math.random() * 6)][1];
    }
    // One real scoring shot from where the ball is, in today's wind.
    function trace() {
      const [x, y] = spot(), hits = [], strong = 8 + dayNumber() % 3 * 0.8;
      for (let a = strong; a < 13 && hits.length < 1; a += 0.4) { const row = []; for (let b = -9; b < 9; b += 0.05) if (Math.hypot(a, b) <= MAX && result(x + b, y + a, [b, a], level(), one.wind).kind === "swish") row.push(b); if (row.length) hits.push([row[row.length >> 1], a]); }
      if (!hits.length) return;
      const [b, a] = hits[0], s = shot(x + b, y + a, [b, a], level(), one.wind), line = document.createElementNS(NS, "path");
      line.setAttribute("d", "M" + Array.from({ length: 40 }, (_, i) => at(x + b, y + a, s, s.land * i / 39).map((n) => n.toFixed(2)).join(" ")).join("L")); haunt.replaceChildren(line);
    }
    // On a long streak the hoop slides from side to side. It stops the moment the ball is let go, so the shot is decided by what the player saw.
    let swaying = false;
    const still = root.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const slideTo = (n) => { slide = n; for (const part of [back, front, square, sparks]) part.style.translate = n ? `${n.toFixed(2)}cqw 0` : ""; };
    function sway() {
      if (swaying || still) return;
      swaying = true; const begin = performance.now();
      const move = (now) => {
        if (busy) { requestAnimationFrame(move); return; }
        if (!street()) { swaying = false; slideTo(0); return; }
        slideTo(Math.sin((now - begin) / 1100) * STREET.slide); requestAnimationFrame(move);
      };
      requestAnimationFrame(move);
    }
    const hop = () => root.CKStreetArena?.hop?.(1 + Math.floor(Math.random() * rank()));
    function finish() {
      const won = blitz.won; note("e"); clearInterval(blitz.timer); blitz = null; ball.classList.remove("is-blitz");
      say(`Time! +${won}`, "fire"); ball.dispatchEvent(new Event("ck:ball-rest")); root.CKStreetArena?.settle?.(); tally(); next();
    }
    // The site's own count is the real one. It follows the member to any phone or computer.
    api.adopt = (me) => {
      if (busy || held || blitz) return false;
      const same = (x) => JSON.stringify(Object.entries(x || {}).sort()); // nothing new: leave the court as it is
      if (run.tokens === whole(me.tokens) && run.best === whole(me.best) && same(used) === same(me.used) && (me.cards || []).every((n) => seen.has(n))) return true;
      run = { ...run, tokens: whole(me.tokens), best: whole(me.best) };
      for (const k of Object.keys(used)) delete used[k];
      Object.assign(used, me.used || {}); for (const n of me.cards || []) seen.add(n);
      if (card && seen.has(rank())) { card.remove(); card = null; }
      arm(); tally(); return true;
    };
    // The ladder moved the ball: a new level means new parts of the game.
    ball.addEventListener("ck:seat", () => {
      const own = Number(ball.dataset.own) || 0, id = ball.dataset.ladder, now = id + ":" + own;
      if (blitz || now === sat) return;
      sat = now;
      play(own || 1); // a new level starts on its own game
      levelCard(own);
    });
    let held = null, busy = false, pull = [0, 0], home = [0, 0], timer = 0;
    const level = () => Number(ball.dataset.court) || 1;
    const unit = () => stage.offsetWidth / 100;
    const spot = () => [ball.offsetLeft / unit(), ball.offsetTop / unit() - 0.46 * ball.offsetHeight / unit()];
    const show = (x, y, size) => { toss.style.transform = `translate(${((x - home[0]) * unit()).toFixed(2)}px,${((y - home[1]) * unit()).toFixed(2)}px) scale(${size.toFixed(3)})`; };
    const again = (el, name) => { el.classList.remove(name); void el.getBoundingClientRect(); el.classList.add(name); };
    const say = (text, kind) => { call.textContent = text; call.dataset.kind = kind; call.classList.toggle("is-long", text.length > 15); again(call, "is-on"); };
    function draw() {
      const [x, y] = [home[0] + pull[0], home[1] + pull[1]];
      show(x, y, 1); root.CKLadderCourt?.pull?.(...pull);
      if (Math.hypot(...pull) < 1.5) { sling.replaceChildren(); return; }
      sling.replaceChildren(...[-3.4, 3.4].map((side) => {
        const l = document.createElementNS(NS, "line"); l.setAttribute("x1", home[0] + side); l.setAttribute("y1", home[1] - 1); l.setAttribute("x2", x + side * 0.7); l.setAttribute("y2", y); return l;
      }));
    }
    function rest() {
      busy = false; clearTimeout(timer); sling.replaceChildren(); toss.style.transform = ""; ball.classList.remove("is-held", "is-flying", "in-net"); 
      ball.dispatchEvent(new Event("ck:ball-rest")); // a level won during the shot moves the ball now
    }
    let chance = null; // a missed ball in the air that can still be tipped in
    shell.addEventListener("pointerdown", (e) => { if (chance && !e.target.closest("button, .sa-wind")) { e.preventDefault(); chance(); } }, true);
    const trail = [];
    function smoke(x, y, size) {
      trail.unshift([x, y, size]); trail.length = Math.min(trail.length, 14);
      sling.replaceChildren(...trail.map(([a, b, z], i) => { const c = document.createElementNS(NS, "circle"); c.setAttribute("cx", a); c.setAttribute("cy", b); c.setAttribute("r", (3 * z * (1 - i / 15)).toFixed(2)); c.setAttribute("opacity", (0.5 * (1 - i / 14)).toFixed(2)); return c; }).reverse());
    }
    function fly() {
      const push0 = slide, x0 = home[0] + pull[0] - push0, y0 = home[1] + pull[1], lit = square.classList.contains("is-lit"), r = { ...result(x0, y0, pull, level(), wind, { lit, jackpot: jackpot > performance.now(), glass: !!can().glass, wall: !!can().wall, step: one?.step }) }, s = r.s, begin = performance.now(), can0 = kind(), hot = run.times > 1;
      busy = true; shots++; trail.length = 0; sling.replaceChildren(); ball.classList.remove("is-held"); ball.classList.add("is-flying");
      let after = null, last = 0, due = false, tip = can().rebound && r.kind === "brick" && !r.wall; // the ball once it has met the rim, the glass or the fence
      root.CKLadderCourt?.shot?.({ x: x0, y: y0, px: pull[0], py: pull[1], level: level(), wind, o: { lit, jackpot: jackpot > performance.now(), glass: !!can().glass, wall: !!can().wall, step: one?.step || null } });
      // Another player's ball knocked this one in the air. The site worked out where both go from here.
      api.knock = (b) => {
        if (!busy || after || (performance.now() - begin) / 1000 > r.t - 0.02) return false;
        const was = r.wall, before = (now) => (was && now >= was.t ? was.path(now) : at(x0, y0, s, now));
        r.wall = { t: was ? Math.min(was.t, b.t) : b.t, met: !!was?.met || !was, path: (now) => (now < b.t ? before(now) : root.CKLadderCourt.fall(b, now)) };
        Object.assign(r, { kind: b.kind, make: b.make, t: b.land, knocked: true }); tip = false;
        setTimeout(() => { hear("brick"); try { navigator.vibrate?.(20); } catch { /* not allowed here */ } }, Math.max(0, b.t * 1000 - (performance.now() - begin)));
        return true;
      };
      function meet() {
        const [x, y] = r.wall ? r.wall.path(r.t) : at(x0, y0, s, r.t);
        after = r.kind === "chest" || (r.kind === "brick" && !r.wall) ? { x, y, ...offRim(s) } : r.kind === "fence" ? { x, y, vx: 5, vy: 3 } : { x, y, vx: r.wall ? 6 : 0, vy: 0 };
        after.floor = r.kind === "fence" ? WALL.foot(x) + 6 : Math.max(13.6, r.wall ? y + 4 : 0); after.hops = 0;
        if (tip) {
          Object.assign(after, { vx: Math.sign(after.vx) * 3.4, vy: -TIP.up }); say("Tap it in!", "roll"); hear("brick"); ball.classList.add("is-loose");
          chance = () => {
            chance = null; ball.classList.remove("is-loose");
            if (Math.abs(after.vy) > TIP.near) { say(after.vy < 0 ? "Too soon" : "Too late", "miss"); return; }
            r.kind = "rebound"; r.make = true; r.t = last; after.vx = after.vy = 0; settle();
          };
        } else if (r.kind !== "chest") settle();
        else say("Off the rim…", "roll");
      }
      function settle() {
        const need = NEED[can0], lost = need && r.make && !need[0].includes(r.kind); // in some games only one kind of basket counts
        const deal = one, special = blitz ? blitz.times : one && one.times > 1 ? one.times : 0;
        note("s", r.kind, dayNumber()); if (deal?.big) spend(deal.id);
        if (lost) run = { ...run, won: 0, lit: false };
        else run = count(run, r.kind, { fire: can0 === "fire", fixed: special });
        if (blitz) blitz.won += run.won;
        tally();
        if (can0 === "chest" && r.make && r.kind !== "chest") due = true;
        const fire = run.lit && !special ? (run.times === 3 ? "King fire! 3X" : "On fire! 2X") : "";
        say((lost ? need[1] : fire || (deal && r.make ? { ghost: "Beat Tiffany!", money: "Money Ball!" }[deal.id] : "") || (r.knocked ? (r.make ? "Knocked in!" : "Knocked away!") : WORDS[r.kind])) + (run.won ? ` +${run.won}` : ""), lost ? "miss" : fire || (deal && r.make) ? "fire" : r.make ? (r.kind === "roll" || r.kind === "chest" ? "roll" : "make") : "miss");
        if (r.kind === "chest") { jackpot = 0; again(stage, "is-payout"); }
        else if (r.make) { ball.classList.add("in-net"); again(back, "is-swish"); again(front, "is-swish"); again(sparks, "is-on"); }
        hear(deal && run.won || r.kind === "chest" ? "prize" : r.make ? "make" : r.kind === "fence" ? "fence" : r.kind === "brick" ? "brick" : "");
        if (r.kind === "fence") again(stage, "is-clang");
        try { if (BUZZ[r.kind]) navigator.vibrate?.(BUZZ[r.kind]); } catch { /* not allowed here */ }
      }
      const step = (now) => {
        if (!busy) return;
        const t = (now - begin) / 1000;
        let x, y, size = 1 - (1 - SMALL) * Math.min(1, t / s.reach), over = false;
        if (t < r.t) {
          if (r.wall && t >= r.wall.t) { if (!r.wall.met) { r.wall.met = true; if (!one?.step) again(stage, "is-clang"); hear(one?.step ? "bounce" : "fence"); try { navigator.vibrate?.(12); } catch { /* not allowed here */ } } [x, y] = r.wall.path(t); } else [x, y] = at(x0, y0, s, t);
          if (hot) smoke(x + push0, y, size); last = t;
        }
        else {
          if (!after) { sling.replaceChildren(); meet(); }
          const u = t - r.t, dt = Math.min(0.05, t - last); last = t;
          if (r.kind === "air") { [x, y] = r.wall ? r.wall.path(t) : at(x0, y0, s, t); over = u > 0.25 || y > TALL + 4; }
          else if (r.kind === "chest") {
            const p = Math.min(1, u / r.fall); x = after.x + (CHEST.lid[0] - after.x) * p; y = after.y + (CHEST.lid[1] - after.y) * p - 24 * p * (1 - p); size = SMALL * (1 - 0.25 * p);
            if (p >= 1) { settle(); over = true; }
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
            if (tip && after.vy > 14 && !after.done) { after.done = true; chance = null; ball.classList.remove("is-loose"); settle(); }
            // Misses bounce down the steps twice, each hop one step lower and a little nearer.
            after.vy += (tip && !after.done ? TIP.g : G) * dt; after.x += after.vx * dt; after.y += after.vy * dt;
            if (after.y > after.floor && after.vy > 0) { after.y = after.floor; after.vy *= -0.5; after.vx = after.vx * 0.8 + 2; after.hops++; after.floor += 4; }
            x = after.x; y = after.y; size = SMALL + 0.06 * after.hops; over = after.hops > 2 || u > (tip ? 2.4 : 1.6);
          }
        }
        show(x + push0, y, size);
        if (!over) { requestAnimationFrame(step); return; }
        ball.classList.add("is-back"); timer = setTimeout(() => { rest(); if (blitz && performance.now() >= blitz.end) finish(); else { if (blitz) hop(); arm(); tally(); next(); } if (due) open(); setTimeout(() => ball.classList.remove("is-back"), 40); }, 170);
      };
      requestAnimationFrame(step);
    }
    ball.addEventListener("pointerdown", (e) => {
      if (busy || held || e.button > 0 || (blitz && performance.now() >= blitz.end)) return;
      e.preventDefault();
      // The ball rests a little above its court, on the spot where it bounces.
      home = spot();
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
      if (go && Math.hypot(...pull) >= 1.5) fly(); else { rest(); root.CKLadderCourt?.pull?.(0, 0); }
    };
    ball.addEventListener("pointerup", drop(true)); ball.addEventListener("pointercancel", drop(false));
    ball.addEventListener("contextmenu", (e) => e.preventDefault());
    const saved = root.CKTokenBoard?.saved?.(); if (saved) api.adopt(saved); // the site answered before the court was ready
    root.CKLadderCourt?.attach?.(stage, ball); // everyone else in this ladder
  }
  root.CKStreetHoop = Object.assign(api, { attach });
})(typeof window !== "undefined" ? window : globalThis);
