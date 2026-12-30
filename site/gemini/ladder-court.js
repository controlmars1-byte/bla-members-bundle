/* The shared court and the ladder chat (owner, 28 Dec 2026). Everyone in the same Ladder Challenge plays on one court, each with their own ball.
   The site passes shots between players and decides when two balls in the air knock into each other, so every player sees the same thing.
   The chat box only exists on the page while the site says this member may read it. Nothing here touches Coins, picks or levels. */
(function (root) {
  const SMALL = 0.42, BALL = 3.3, REACH = 1.35;
  const H = () => root.CKStreetHoop;
  // One shot, worked out the same way for the site and for every player. Times are in seconds after `at`.
  function flight(shot) {
    const h = H(), r = h.result(shot.x, shot.y, [shot.px, shot.py], shot.level, shot.wind, shot.o), s = r.s;
    const pos = (t) => (r.wall && t >= r.wall.t ? r.wall.path(t) : h.at(shot.x, shot.y, s, t));
    return { shot, at: shot.at, r, pos, land: r.t, reach: s.reach, end: shot.at + r.t * 1000, size: (t) => 1 - (1 - SMALL) * Math.min(1, t / s.reach) };
  }
  // Where a knocked ball goes next: falling freely, into the hoop, onto the rim or past it.
  function after(x, y, vx, vy, t) {
    const { RIM, G } = H(), space = vy * vy + 2 * G * (RIM.y - y), u = space > 0 ? (-vy + Math.sqrt(space)) / G : 0;
    const off = u > 0.04 ? Math.abs(x + vx * u - RIM.x) : 99, kind = off <= RIM.roll * 1.3 ? "roll" : off <= RIM.half + RIM.ball ? "brick" : "air";
    return { t, x, y, vx, vy, kind, make: kind === "roll", land: t + (kind === "air" ? 0.45 : u) };
  }
  const fall = (b, t) => { const u = t - b.t; return [b.x + b.vx * u, b.y + b.vy * u + H().G * u * u / 2]; };
  // The first moment two balls touch on the way to the hoop, or null. Never at the start, when both leave the same court.
  function clash(a, b, from = 0) {
    const last = Math.min(a.end, b.end) - 40;
    for (let T = Math.max(from, a.at + a.reach * 300, b.at + b.reach * 300); T < last; T += 5) {
      const ta = (T - a.at) / 1000, tb = (T - b.at) / 1000, p = a.pos(ta), q = b.pos(tb), dx = p[0] - q[0], dy = p[1] - q[1], gap = Math.hypot(dx, dy);
      if (gap > (a.size(ta) + b.size(tb)) * BALL * REACH) continue;
      const speed = (f, t) => { const m = f.pos(t - 0.004), n = f.pos(t); return [(n[0] - m[0]) / 0.004, (n[1] - m[1]) / 0.004]; };
      const va = speed(a, ta), vb = speed(b, tb), n = gap > 0.2 ? [dx / gap, dy / gap] : [1, 0], close = (va[0] - vb[0]) * n[0] + (va[1] - vb[1]) * n[1];
      if (close > 6) continue; // already moving apart
      const j = Math.max(8, -close * 0.92);
      return { time: T, a: after(p[0], p[1], va[0] + n[0] * j, va[1] + n[1] * j, ta), b: after(q[0], q[1], vb[0] - n[0] * j, vb[1] - n[1] * j, tb) };
    }
    return null;
  }
  const api = { flight, clash, fall, after };
  root.CKLadderCourt = api;
  if (typeof document === "undefined") return;

  // Balls on the same step stand beside each other. Your own ball always keeps the middle.
  const SPOTS = [[0.3, 0.5], [0.7, 0.5], [0.16, 0.5], [0.84, 0.5], [0.4, 0.15], [0.6, 0.15], [0.23, 0.15], [0.77, 0.15]];
  let stage, ball, shell, socket = null, wanted = null, joined = null, tries = 0, clock = 0, best = 1e9, shots = 0, mine = null, pulled = 0, wait = 0, running = false;
  const peers = new Map(), text = (v) => document.createTextNode(String(v ?? ""));
  const make = (name, cls, ...kids) => { const n = document.createElement(name); if (cls) n.className = cls; n.append(...kids); return n; };
  const send = (m) => { if (socket?.readyState === 1) socket.send(JSON.stringify(m)); };
  const server = () => Date.now() + clock;
  const ladderOf = () => { const id = ball?.dataset.ladder || ""; if (/^own@/.test(id)) return "own"; const m = /^follow:(.+)@[^@]*$/.exec(id); return m ? m[1] : ""; };

  /* ---- the other players' balls ---- */
  const pill = make("span", "lc-count"); pill.setAttribute("role", "status"); pill.hidden = true;
  function seatAll() {
    const used = {};
    for (const p of [...peers.values()].sort((a, b) => a.n - b.n)) {
      const i = used[p.at] = (used[p.at] ?? -1) + 1, [u, v] = SPOTS[i % SPOTS.length], arena = root.CKStreetArena;
      const [x, y] = arena.project(p.at, u, v); p.home = [(x - 5) / 9.68, (y - 5) / 9.68];
      p.el.style.left = p.home[0].toFixed(2) + "cqw"; p.el.style.top = p.home[1].toFixed(2) + "cqw"; p.el.dataset.skin = p.skin;
    }
    pill.hidden = !peers.size; pill.textContent = `${peers.size + 1} on this court`;
  }
  function meet(c) {
    let p = peers.get(c.n);
    if (!p) {
      p = { n: c.n }; p.toss = make("i", "sa-toss", make("i", "sa-hop", make("i", "sa-spin")));
      p.el = make("div", "sa-rival", make("i", "sa-shadow"), p.toss, make("b", "", text(c.name))); p.el.setAttribute("aria-hidden", "true");
      stage.append(p.el); peers.set(c.n, p);
    }
    Object.assign(p, { at: c.at, skin: c.skin }); seatAll();
  }
  function gone(n) { const p = peers.get(n); if (!p) return; p.el.remove(); peers.delete(n); seatAll(); }
  const clear = () => { for (const n of [...peers.keys()]) gone(n); pill.hidden = true; };
  const move = (p, x, y, size = 1) => { const u = stage.offsetWidth / 100; p.toss.style.transform = `translate(${((x - p.home[0]) * u).toFixed(1)}px,${((y - p.home[1] + 2.4) * u).toFixed(1)}px) scale(${size.toFixed(3)})`; };
  function rest(p) { p.fly = null; p.el.classList.remove("is-flying", "in-net"); p.el.classList.add("is-back"); p.toss.style.transform = ""; setTimeout(() => p.el.classList.remove("is-back"), 60); }
  function frame() {
    let busy = false; const { RIM, G, offRim } = H();
    for (const p of peers.values()) {
      const f = p.fly; if (!f) continue;
      const t = (server() - f.at) / 1000, b = f.bump, end = b ? b.land : f.land, kind = b ? b.kind : f.r.kind, good = b ? b.make : f.r.make, u = t - end;
      const where = (now) => (b && now >= b.t ? fall(b, now) : f.pos(now));
      let xy, size = f.size(Math.max(0, t));
      if (t < end) {
        xy = where(Math.max(0, t));
        const ease = Math.max(0, 1 - t / (f.reach * 0.4)); xy = [xy[0] + (p.home[0] - f.shot.x + f.shot.px) * ease, xy[1] + (p.home[1] - 2.4 - f.shot.y + f.shot.py) * ease]; // leaves from where it stands on this screen
      } else if (good) { const [x] = where(end), d = Math.min(1, u * 8); xy = [x + (RIM.x - x) * d, RIM.y + (u < 0.28 ? 13 * u : 3.64 + 13 * (u - 0.28) + 45 * (u - 0.28) ** 2)]; size = SMALL; p.el.classList.toggle("in-net", xy[1] < 11.5); }
      else if (kind === "air" || kind === "fence") xy = where(t);
      else { const [x, y] = where(end), k = f.r.s.off && !b ? offRim(f.r.s) : { vx: 6, vy: -10 }; xy = [x + k.vx * u, y + k.vy * u + G * u * u / 2]; }
      if (u > (good ? 0.6 : 0.8) || xy[1] > 58) { rest(p); continue; }
      p.el.classList.add("is-flying"); move(p, xy[0], xy[1], size); busy = true;
    }
    if (busy) requestAnimationFrame(frame); else running = false;
  }
  const start = () => { if (!running) { running = true; requestAnimationFrame(frame); } };
  function spark(x, y) { const s = make("i", "lc-clash"); s.style.left = x + "cqw"; s.style.top = y + "cqw"; stage.append(s); setTimeout(() => s.remove(), 500); }

  /* ---- what the game tells us ---- */
  api.shot = (s) => { mine = { k: ++shots }; send({ t: "shot", k: shots, at: server(), ...s }); };
  api.pull = (x, y) => { const now = Date.now(); if (!peers.size || (now - pulled < 110 && (x || y))) return; pulled = now; send({ t: "pull", x: +x.toFixed(2), y: +y.toFixed(2) }); };
  api.attach = (st, bl) => {
    stage = st; ball = bl; shell = stage.closest(".canvas-shell") || stage; shell.append(pill);
    ball.addEventListener("ck:seat", look);
    new MutationObserver(sit).observe(ball, { attributes: true, attributeFilter: ["data-court", "data-skin"] });
    look();
  };
  let sat = "";
  function sit() { const at = Number(ball.dataset.court) || 0, now = at + ball.dataset.skin; if (!joined || !at || now === sat) return; sat = now; send({ t: "sit", at, skin: ball.dataset.skin }); }
  function look() {
    const guest = document.documentElement.classList.contains("ck-guest"), next = guest ? null : ladderOf() || "tiffany_ai";
    if (next === wanted) return;
    wanted = next; joined = null; sat = ""; clear(); chat(null);
    if (!wanted) { socket?.close(); return; }
    if (socket?.readyState === 1) send({ t: "join", ladder: wanted }); else connect();
  }

  /* ---- the connection ---- */
  function connect() {
    clearTimeout(wait); if (!wanted || (socket && socket.readyState < 2)) return;
    const s = socket = new WebSocket(location.origin.replace(/^http/, "ws") + "/api/ladder-court/socket"); let ok = false;
    s.onopen = () => { ok = true; tries = 0; best = 1e9; s.send(JSON.stringify({ t: "ping", c: Date.now() })); s.send(JSON.stringify({ t: "join", ladder: wanted })); };
    s.onmessage = (e) => { if (s !== socket) return; let m; try { m = JSON.parse(e.data); } catch { return; } take(m); };
    s.onclose = (e) => {
      if (s !== socket) return;
      joined = null; sat = ""; clear(); line(false);
      if (!wanted || e.code === 4001) { chat(null); return; }
      if (!ok && ++tries > 6) { chat(null); return; } // signed out, or this network blocks live connections: the game still works alone
      if (ok) tries++;
      wait = setTimeout(connect, Math.min(30000, 1000 * 2 ** Math.min(tries, 5)) * (0.7 + Math.random() * 0.6));
    };
  }
  setInterval(() => send({ t: "ping", c: Date.now() }), 10000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && wanted && (!socket || socket.readyState > 1)) { tries = Math.min(tries, 2); connect(); } });
  function take(m) {
    if (m.t === "pong") { const lag = Date.now() - m.c; if (lag <= best + 20) { best = Math.min(best, lag); clock = m.s + lag / 2 - Date.now(); } }
    else if (m.t === "in") { if (m.ladder !== wanted) return; joined = m.ladder; clear(); for (const p of m.peers) meet(p); line(true); if (ladderOf()) sit(); }
    else if (m.t === "out") { joined = wanted = null; clear(); chat(null); root.CKLadderBalls?.refresh?.(); }
    else if (m.t === "chat") chat(m.open ? m : null, m.blocked);
    else if (m.t === "msg") { add(m.m, true); if (!m.m.mine && !opened() && arena()?.classList.contains("is-full")) { unread++; paintTab(); } }
    else if (m.t === "del") box?.querySelector(`[data-id="${Number(m.id)}"]`)?.remove();
    else if (m.t === "no") note(m.error, true);
    else if (m.t === "ok") note(m.text);
    else if (m.t === "online") { const o = box?.querySelector(".lc-online"); if (o) o.textContent = `${m.count} online`; }
    else if (!stage) return;
    else if (m.t === "peer") meet(m);
    else if (m.t === "gone") gone(m.n);
    else if (m.t === "pull") { const p = peers.get(m.n); if (!p || p.fly) return; if (!m.x && !m.y) p.toss.style.transform = ""; else move(p, p.home[0] + m.x, p.home[1] - 2.4 + m.y); p.el.classList.toggle("is-held", !!(m.x || m.y)); }
    else if (m.t === "shot") { const p = peers.get(m.n); if (!p) return; p.el.classList.remove("is-held"); p.k = m.k; try { p.fly = flight(m); } catch { return; } start(); }
    else if (m.t === "bump") {
      let spot = null, wait0 = 0;
      for (const b of m.balls) {
        const p = peers.get(b.n);
        if (p?.fly && p.k === b.k) { p.fly.bump = b; spot = [b.x, b.y]; wait0 = b.t * 1000 - (server() - p.fly.at); }
        else if (!p && mine && mine.k === b.k && H().knock?.(b)) spot = [b.x, b.y];
      }
      if (spot) setTimeout(() => spark(...spot), Math.max(0, wait0));
    }
  }

  /* ---- the chat ---- */
  let box = null, tint = {}, unread = 0;
  // Full screen has a Chat tab at the side. It opens the chat in place of the game's buttons; pressing it again brings them back.
  const tab = make("button", "lc-tab"); tab.type = "button"; tab.hidden = true;
  const arena = () => shell?.closest(".sa-arena"), opened = () => !!arena()?.classList.contains("is-chat");
  function paintTab() { const on = opened(); tab.textContent = unread && !on ? `Chat (${unread > 9 ? "9+" : unread})` : "Chat"; tab.setAttribute("aria-expanded", on); tab.dataset.new = unread && !on ? "1" : ""; }
  function open(on) { arena()?.classList.toggle("is-chat", on); if (on) unread = 0; paintTab(); const l = box?.querySelector(".lc-list"); if (on && l) l.scrollTop = l.scrollHeight; }
  tab.addEventListener("click", () => open(!opened()));
  const COLOURS = ["#ff8a96", "#ffd36b", "#7ee0ff", "#9dffb0", "#d9a8ff", "#ffb07a"];
  const colour = (n) => { let h = 0; for (const c of String(n)) h = (h * 31 + c.codePointAt(0)) >>> 0; return tint[n] ||= COLOURS[h % COLOURS.length]; };
  function line(on) { if (!box) return; box.classList.toggle("is-off", !on); box.querySelector("form button").disabled = !on; if (!on) note("Reconnecting\u2026"); else note(""); }
  function note(words, bad) { const n = box?.querySelector(".lc-note"); if (n) { n.textContent = words || ""; n.dataset.bad = bad ? "1" : ""; } }
  const button = (label, act, id, aria) => { const b = make("button", "", text(label)); b.type = "button"; b.dataset.act = act; b.dataset.on = id; if (aria) b.setAttribute("aria-label", aria); return b; };
  function add(m, live) {
    const list = box?.querySelector(".lc-list"); if (!list || list.querySelector(`[data-id="${Number(m.id)}"]`)) return;
    list.querySelector(".lc-none")?.remove();
    const low = list.scrollHeight - list.scrollTop - list.clientHeight < 80, when = new Date(m.at);
    const head = make("header", "", make("b", "", text(m.name))); head.firstChild.style.color = colour(m.name);
    if (m.admin) head.append(make("em", "", text("Admin")));
    const time = make("time", "", text(when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }))); time.dateTime = when.toISOString(); head.append(time);
    const tools = make("span", "lc-tools");
    if (m.mine || box.dataset.admin) tools.append(button("Delete", "del", m.id, `Delete message from ${m.name}`));
    if (!m.mine && box.dataset.admin && !m.admin) tools.append(button("Remove member", "block", m.id, `Remove ${m.name} from this chat`));
    if (!m.mine) tools.append(button("Report", "report", m.id, `Report message from ${m.name}`));
    const face = make("i", "lc-face", text([...String(m.name || "?")][0].toUpperCase())); face.style.background = colour(m.name); face.setAttribute("aria-hidden", "true");
    const row = make("li", m.mine ? "is-mine" : "", face, make("div", "", head, make("p", "", text(m.text)), tools)); row.dataset.id = m.id;
    list.append(row); if (!live || low || m.mine) list.scrollTop = list.scrollHeight;
  }
  function chat(state, blocked) {
    const draft = box?.querySelector("input")?.value || "", typing = box?.contains(document.activeElement) && document.activeElement.tagName === "INPUT";
    if (!state) { box?.remove(); box = null; unread = 0; open(false); tab.hidden = true; if (blocked && shell) { box = make("section", "lc-chat lc-shut", make("p", "", text("The ladder admin removed you from this chat."))); place(); } return; }
    box?.remove(); tint = {};
    const title = state.name === "Tiffany AI" ? "Tiffany AI ladder chat" : `${state.name}'s ladder chat`, h = make("h3", "", text(title)); h.id = "lc-title";
    const list = make("ol", "lc-list"); list.setAttribute("role", "log"); list.setAttribute("aria-live", "polite"); list.setAttribute("aria-label", "Messages"); list.tabIndex = 0;
    const input = make("input"); input.maxLength = 300; input.placeholder = "Message your ladder"; input.setAttribute("aria-label", "Message your ladder"); input.autocomplete = "off"; input.enterKeyHint = "send"; input.value = draft;
    const go = make("button", "", text("Send")); go.type = "submit";
    box = make("section", "lc-chat", make("header", "lc-top", h, make("span", "lc-online")), list); box.setAttribute("aria-labelledby", "lc-title");
    if (state.admin) box.dataset.admin = "1";
    if (state.admin && state.blocked?.length) box.append(make("details", "lc-more", make("summary", "", text(`Removed members (${state.blocked.length})`)), ...state.blocked.map((b) => make("p", "", make("span", "", text(b.name)), button("Let back in", "unblock", b.who)))));
    if (state.reports?.length) box.append(make("details", "lc-more", make("summary", "", text(`Reported messages (${state.reports.length})`)), ...state.reports.map((r) => make("p", "", make("span", "", text(`${r.name}: ${r.text}`)), button("Delete", "seen-del", r.id), button("Keep", "seen", r.id)))));
    const status = make("p", "lc-note"); status.setAttribute("role", "status"); box.append(status, make("form", "", input, go)); place(); tab.hidden = false; paintTab();
    if (state.messages.length) state.messages.forEach((m) => add(m)); else list.append(make("li", "lc-none", text("You're in. Say hello to your ladder.")));
    list.scrollTop = list.scrollHeight; if (typing) input.focus({ preventScroll: true });
    box.addEventListener("submit", (e) => { e.preventDefault(); const words = input.value.trim(); if (!words || socket?.readyState !== 1) return; note(""); send({ t: "say", text: words }); input.value = ""; });
    box.addEventListener("click", (e) => {
      const b = e.target.closest("[data-act]"); if (!b) return;
      if (/^(del|block|seen-del)$/.test(b.dataset.act) && !b.dataset.sure) { const was = b.textContent; b.dataset.sure = "1"; b.textContent = "Tap again"; setTimeout(() => { delete b.dataset.sure; b.textContent = was; }, 3000); return; }
      const id = b.dataset.on, act = b.dataset.act;
      send(act === "unblock" ? { t: act, who: id } : act === "seen" || act === "seen-del" ? { t: "seen", id, remove: act === "seen-del" } : { t: act, id: Number(id) });
    });
  }
  // Straight under the Play full screen button, inside the game box, so the same chat is there in full screen too.
  function place() { const full = arena()?.querySelector(".sa-full"); (full || shell).after(tab, box); }
})(typeof window !== "undefined" ? window : globalThis);
