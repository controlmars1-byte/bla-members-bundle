// LOL NBA Street — playable 2v2 street-cage arena prototype (Canvas 2D, procedural neon wireframe).
// All game rules live in physics.js / tricks.js / scoring.js; this file only drives input, AI and drawing.
import { CAGE, HOOPS, makeBall, stepBall, clampToCage, wallRunZone, startWallRun, stepWallRun, cornerKickOff, nearestCorner, distanceToRim, isOutsideShot } from "./physics.js";
import { TRICKS, detectTrick } from "./tricks.js";
import { createMatch, recordTrick, scoreBasket, missOrBlocked, stripHype, tickClock, chainMultiplier, hypeLevel, HYPE_LABELS, RULES } from "./scoring.js";
import { getRoster } from "./roster.js";

const params = new URLSearchParams(location.search);
const privateUnlock = params.get("private") === "1" || localStorage.getItem("lolnbaStreetPrivate") === "1";
const roster = getRoster({ privateUnlock });

const canvas = document.getElementById("cage");
const ctx = canvas.getContext("2d");
const $ = (id) => document.getElementById(id);

let game = null;
const keys = new Set();
const pressed = new Set();
const rnd = (a, b) => a + Math.random() * (b - a);

function makePlayer(team, char, x, z) {
  return { team, char, x, z, y: 0, vx: 0, vz: 0, vy: 0, run: null, runTimer: 0, flipped: false, flipT: 0, cool: 0 };
}

function newGame(charId, mode) {
  const pick = roster.find((c) => c.id === charId) || roster[0];
  const others = roster.filter((c) => c.id !== pick.id && !c.private);
  const players = [
    makePlayer(0, pick, 8, 6), makePlayer(0, others[0], 8, 10),
    makePlayer(1, others[1], 20, 6), makePlayer(1, others[2], 20, 10),
  ];
  game = { match: createMatch({ mode }), ball: makeBall(), players, holder: null, flight: null, lastBounce: null, banner: "", bannerT: 0, check: 0 };
  checkBall(0);
}

function attackRim(team) { return HOOPS[1 - team]; }

function checkBall(team) {
  const g = game;
  const p = g.players[team === 0 ? 0 : 2];
  for (const q of g.players) { q.run = null; q.y = 0; q.vy = 0; }
  g.players[0].x = 10; g.players[0].z = 6; g.players[1].x = 9; g.players[1].z = 10;
  g.players[2].x = 18; g.players[2].z = 6; g.players[3].x = 19; g.players[3].z = 10;
  g.holder = p; g.flight = null; g.lastBounce = null;
  Object.assign(g.ball, { x: p.x, y: 1, z: p.z, vx: 0, vy: 0, vz: 0 });
}

function banner(text) { game.banner = text; game.bannerT = 1.6; }

function doTrick(p, id) {
  if (!id) return;
  const gain = recordTrick(game.match, p.team, id);
  banner(TRICKS[id].name + (gain > 0 ? "  +" + Math.round(gain) + " hype" : "  (spam — no hype)"));
}

function context(p, input) {
  const g = game;
  const rim = attackRim(p.team);
  const opp = g.holder && g.holder.team !== p.team ? g.holder : null;
  return {
    hasBall: g.holder === p, defending: !!opp || (g.flight && g.flight.team !== p.team),
    airborne: p.y > 0.3, onWall: !!p.run, wallMode: p.run && p.run.mode, flipped: p.flipped,
    nearCorner: nearestCorner(p).distance < CAGE.postRadius + 0.6, nearRim: distanceToRim(p, rim) < 2.6,
    lastBounce: g.lastBounce, opponentShooting: !!(g.flight && g.flight.team !== p.team),
    opponentHasBall: !!opp && Math.hypot(opp.x - p.x, opp.z - p.z) < 1.4, selfPass: input.selfPass, input,
  };
}

function shoot(p, input) {
  const g = game, rim = attackRim(p.team);
  const c = context(p, input);
  const trick = detectTrick(c);
  doTrick(p, trick);
  const d = distanceToRim(p, rim);
  const dunk = trick && TRICKS[trick].category === "dunk";
  const contest = g.players.filter((q) => q.team !== p.team && Math.hypot(q.x - p.x, q.z - p.z) < 1.5).length;
  const s = p.char.street.stats.shooting;
  const chance = dunk ? 0.92 - contest * 0.15 : Math.max(0.12, 0.85 - d * 0.055 + s * 0.02 - contest * 0.18);
  g.flight = { team: p.team, from: { x: p.x, y: p.y + 1.8, z: p.z }, t: 0, dur: dunk ? 0.25 : 0.55 + d * 0.03, make: Math.random() < chance, outside: isOutsideShot(p, rim), shooter: p };
  g.holder = null;
}

function pass(p, input) {
  const g = game;
  const mate = g.players.find((q) => q !== p && q.team === p.team);
  const lob = input.trick && !input.selfPass;
  const trick = detectTrick(context(p, { ...input, pass: true, shoot: false }));
  if (lob) { g.lastBounce = "roof"; doTrick(p, "roof-drop-lob"); }
  else doTrick(p, trick);
  const target = input.selfPass ? { x: p.x, z: p.z < CAGE.width / 2 ? 0 : CAGE.width } : mate;
  const dx = target.x - p.x, dz = target.z - p.z, dist = Math.hypot(dx, dz) || 1;
  const speed = input.selfPass ? 9 : 12;
  Object.assign(g.ball, { x: p.x, y: 1.5, z: p.z, vx: (dx / dist) * speed, vz: (dz / dist) * speed, vy: lob ? 11 : 2.5 });
  g.holder = null;
  g.passFrom = p; g.passT = 0.3;
}

function tryTrick(p, input) {
  if (p.cool > 0) return;
  p.cool = 0.35;
  const rim = attackRim(p.team);
  const c = context(p, input);
  if (game.holder !== p && c.defending) {
    const id = detectTrick(c);
    if (id === "hype-strip-steal" && Math.random() < 0.45) { stripHype(game.match, p.team, TRICKS[id].stripsHype); game.holder = p; }
    else if ((id === "air-stuff" || id === "wall-intercept-block") && game.flight && !game.flight.make) {
      missOrBlocked(game.match, game.flight.team, "block"); game.flight = null; Object.assign(game.ball, { vx: rnd(-6, 6), vy: 4, vz: rnd(-6, 6) });
    }
    doTrick(p, id);
    return;
  }
  if (c.nearCorner) {
    const k = cornerKickOff(p, rim);
    if (k) { p.vx = k.vx; p.vz = k.vz; p.vy = k.vy; p.flipped = true; doTrick(p, "corner-post-kickoff"); return; }
  }
  const zone = wallRunZone(p);
  if (zone && p.y < 0.3) {
    const mode = input.jump ? "vertical" : "horizontal";
    p.run = startWallRun(p, mode, 3 + Math.floor(p.char.street.stats.speed / 4), input.dir || 1);
    p.runTimer = 0;
    doTrick(p, mode === "vertical" ? "vertical-wall-climb" : "horizontal-wall-run");
    return;
  }
  if (p.y < 0.3) { p.vy = 7; p.flipped = true; p.flipT = 0.6; doTrick(p, "standing-backflip-dodge"); }
}

function humanInput() {
  const k = (...a) => a.some((x) => keys.has(x));
  const j = (...a) => a.some((x) => pressed.has(x));
  let mx = (k("ArrowRight", "d", "D") ? 1 : 0) - (k("ArrowLeft", "a", "A") ? 1 : 0);
  let mz = (k("ArrowDown", "s", "S") ? 1 : 0) - (k("ArrowUp", "w", "W") ? 1 : 0);
  return { mx, mz, jump: j(" "), shoot: j("j", "J"), pass: j("k", "K"), trick: j("l", "L", "Shift"), selfPass: j("b", "B"), dir: mx || 1 };
}

function aiInput(p) {
  const g = game, rim = attackRim(p.team);
  const inp = { mx: 0, mz: 0, jump: false, shoot: false, pass: false, trick: false, selfPass: false, dir: 1 };
  let tx, tz;
  if (g.holder === p) {
    tx = rim.x; tz = rim.z;
    const d = distanceToRim(p, rim);
    if (d < 2.4) { inp.jump = p.y < 0.2; inp.shoot = p.y > 0.6; inp.trick = Math.random() < 0.4; }
    else if (d < 7 && Math.random() < 0.012) inp.shoot = true;
    else if (Math.random() < 0.004) inp.pass = true;
    else if (Math.random() < 0.004) inp.trick = true;
  } else if (g.holder && g.holder.team === p.team) {
    tx = rim.x + (p.team === 0 ? -5 : 5); tz = p.z < CAGE.width / 2 ? 3 : 12;
  } else if (g.holder) {
    tx = g.holder.x + (p.team === 0 ? -0.9 : 0.9); tz = g.holder.z;
    if (Math.hypot(tx - p.x, tz - p.z) < 1.2 && Math.random() < 0.01) inp.trick = true;
  } else { tx = g.ball.x; tz = g.ball.z; }
  if (g.flight && g.flight.team !== p.team && Math.hypot(g.flight.shooter.x - p.x, g.flight.shooter.z - p.z) < 1.6 && Math.random() < 0.05) { inp.jump = true; inp.trick = true; }
  const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz);
  if (d > 0.3) { inp.mx = dx / d; inp.mz = dz / d; }
  return inp;
}

function updatePlayer(p, input, dt) {
  const g = game;
  p.cool = Math.max(0, p.cool - dt);
  if (p.run) {
    p.runTimer += dt;
    if (p.runTimer >= 0.12) {
      p.runTimer = 0;
      const r = stepWallRun(p, p.run);
      if (r.finished) { p.run = null; if (r.launch) { p.vx = r.launch.vx; p.vz = r.launch.vz; p.vy = r.launch.vy; } }
    }
  } else {
    const speed = 4 + p.char.street.stats.speed * 0.35;
    if (p.y < 0.05) { p.vx = input.mx * speed; p.vz = input.mz * speed; }
    if (input.jump && p.y < 0.05) p.vy = 5 + p.char.street.stats.hops * 0.35;
    p.vy -= CAGE.gravity * dt;
    p.x += p.vx * dt; p.z += p.vz * dt; p.y = Math.max(0, p.y + p.vy * dt);
    if (p.y === 0) { p.vy = 0; p.flipped = p.flipT > 0; }
  }
  p.flipT = Math.max(0, p.flipT - dt);
  clampToCage(p, 0.4);
  if (input.trick) tryTrick(p, input);
  if (g.holder === p) {
    if (input.shoot) shoot(p, input);
    else if (input.pass || input.selfPass) pass(p, input);
  }
}

function update(dt) {
  const g = game, m = g.match;
  if (m.winner !== null) return;
  tickClock(m, dt);
  g.bannerT = Math.max(0, g.bannerT - dt);
  g.passT = Math.max(0, (g.passT || 0) - dt);
  g.players.forEach((p, i) => updatePlayer(p, i === 0 ? humanInput() : aiInput(p), dt));
  pressed.clear();
  if (g.flight) {
    const f = g.flight, rim = attackRim(f.team);
    f.t += dt / f.dur;
    const t = Math.min(1, f.t);
    g.ball.x = f.from.x + (rim.x - f.from.x) * t; g.ball.z = f.from.z + (rim.z - f.from.z) * t;
    g.ball.y = f.from.y + (rim.y - f.from.y) * t + Math.sin(Math.PI * t) * 2.6;
    if (t >= 1) {
      g.flight = null;
      if (f.make) {
        const ev = scoreBasket(m, f.team, { outside: f.outside });
        banner((ev.cagebreaker ? "CAGEBREAKER! " : "") + "+" + ev.points + (ev.tricks.length ? "  chain x" + ev.multiplier.toFixed(2) : ""));
        if (m.winner === null) checkBall(1 - f.team);
      } else {
        missOrBlocked(m, f.team, "miss");
        Object.assign(g.ball, { vx: rnd(-7, 7), vy: rnd(3, 6), vz: rnd(-7, 7) });
      }
    }
  } else if (g.holder) {
    const h = g.holder;
    Object.assign(g.ball, { x: h.x + 0.4, y: h.y + 1 + Math.abs(Math.sin(performance.now() / 120)) * 0.6, z: h.z, vx: 0, vy: 0, vz: 0 });
  } else {
    for (const e of stepBall(g.ball, dt)) {
      if (e.type === "corner") g.lastBounce = "corner";
      else if (e.type === "roof") g.lastBounce = "roof";
      else if (e.type === "wall") g.lastBounce = g.lastBounce === "corner" ? "corner" : "wall";
    }
    for (const p of g.players) {
      if (g.passT > 0 && p === g.passFrom && !(g.lastBounce)) continue;
      if (Math.hypot(p.x - g.ball.x, p.z - g.ball.z) < 0.9 && g.ball.y < p.y + 2.4) {
        if (p === g.passFrom && g.lastBounce === "wall") doTrick(p, "fence-bank-self-pass");
        g.holder = p; break;
      }
    }
  }
}

// ---------- drawing ----------
let scale = 1, ox = 0, oy = 0;
const TILT = 0.62;
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight, dpr = devicePixelRatio || 1;
  canvas.width = w * dpr; canvas.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  scale = Math.min(w / (CAGE.length + 4), h / (CAGE.width * TILT + CAGE.roof + 3));
  ox = (w - CAGE.length * scale) / 2; oy = CAGE.roof * scale + (h - (CAGE.width * TILT + CAGE.roof) * scale) / 2;
}
const P = (x, y, z) => [ox + x * scale, oy + z * TILT * scale - y * scale];
function line(a, b, color, w = 1) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); }

function drawCage() {
  const L = CAGE.length, W = CAGE.width, R = CAGE.roof;
  ctx.fillStyle = "#0b0618"; ctx.beginPath(); ctx.moveTo(...P(0, 0, 0)); ctx.lineTo(...P(L, 0, 0)); ctx.lineTo(...P(L, 0, W)); ctx.lineTo(...P(0, 0, W)); ctx.closePath(); ctx.fill();
  for (let x = 0; x <= L; x += 1) line(P(x, 0, 0), P(x, R, 0), "rgba(56,189,248,0.13)");
  for (let y = 0; y <= R; y += 1) line(P(0, y, 0), P(L, y, 0), "rgba(56,189,248,0.13)");
  for (let x = 0; x <= L; x += 2) line(P(x, R, 0), P(x, R, W), "rgba(168,85,247,0.12)");
  line(P(L / 2, 0, 0), P(L / 2, 0, W), "rgba(244,114,182,0.6)", 2);
  for (const h of HOOPS) {
    ctx.strokeStyle = "rgba(250,204,21,0.5)"; ctx.lineWidth = 1.5; ctx.beginPath();
    for (let a = -Math.PI / 2; a <= Math.PI / 2; a += 0.05) { const s = h.team === 0 ? 1 : -1; const pt = P(h.x + s * Math.cos(a) * 6.75, 0, h.z + Math.sin(a) * 6.75); a === -Math.PI / 2 ? ctx.moveTo(...pt) : ctx.lineTo(...pt); }
    ctx.stroke();
    line(P(h.x, 0, h.z), P(h.x, h.y, h.z), "#94a3b8", 3);
    ctx.strokeStyle = "#f97316"; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(...P(h.x, h.y, h.z), 0.45 * scale, 0.45 * scale * TILT, 0, 0, Math.PI * 2); ctx.stroke();
  }
  for (const [x, z] of [[0, 0], [L, 0], [0, W], [L, W]]) { line(P(x, 0, z), P(x, R, z), "#22d3ee", 4); ctx.fillStyle = "rgba(34,211,238,0.25)"; ctx.beginPath(); ctx.ellipse(...P(x, 0, z), CAGE.postRadius * scale, CAGE.postRadius * scale * TILT, 0, 0, Math.PI * 2); ctx.fill(); }
  line(P(0, R, 0), P(L, R, 0), "#a855f7", 2); line(P(0, R, W), P(L, R, W), "#a855f7", 2);
  line(P(0, 0, W), P(L, 0, W), "#38bdf8", 2); line(P(0, 0, 0), P(L, 0, 0), "#38bdf8", 2);
  line(P(0, 0, 0), P(0, 0, W), "#38bdf8", 2); line(P(L, 0, 0), P(L, 0, W), "#38bdf8", 2);
}

function drawPlayer(p, isHuman) {
  const [sx, sy] = P(p.x, 0, p.z);
  ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.beginPath(); ctx.ellipse(sx, sy, 0.5 * scale, 0.5 * scale * TILT, 0, 0, Math.PI * 2); ctx.fill();
  const [bx, by] = P(p.x, p.y, p.z);
  const rot = p.flipT > 0 ? (1 - p.flipT / 0.6) * Math.PI * 2 : 0;
  ctx.save(); ctx.translate(bx, by - 1.1 * scale); ctx.rotate(rot);
  ctx.fillStyle = p.char.accent; ctx.fillRect(-0.3 * scale, -0.2 * scale, 0.6 * scale, 1.1 * scale);
  ctx.fillStyle = p.char.skin; ctx.beginPath(); ctx.arc(0, -0.55 * scale, 0.45 * scale, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = p.team === 0 ? "#22d3ee" : "#f472b6"; ctx.lineWidth = isHuman ? 3 : 1.5; ctx.stroke();
  ctx.rotate(-rot); ctx.fillStyle = "#fff"; ctx.font = "bold " + Math.max(9, 0.45 * scale) + "px system-ui"; ctx.textAlign = "center";
  ctx.fillText((p.char.number ?? "") + "", 0, 0.5 * scale);
  ctx.restore();
  if (p.run) { ctx.fillStyle = "#facc15"; ctx.font = "11px system-ui"; ctx.textAlign = "center"; ctx.fillText("WALL RUN " + p.run.done + "/" + p.run.steps, bx, by - 2.4 * scale); }
  if (isHuman) { ctx.fillStyle = "#e2e8f0"; ctx.font = "11px system-ui"; ctx.textAlign = "center"; ctx.fillText("YOU", bx, by - 2.2 * scale - (p.run ? 12 : 0)); }
}

function draw() {
  const g = game, w = canvas.clientWidth, h = canvas.clientHeight;
  ctx.clearRect(0, 0, w, h);
  drawCage();
  const items = g.players.map((p, i) => ({ z: p.z, f: () => drawPlayer(p, i === 0) }));
  items.push({ z: g.ball.z, f: () => {
    const [sx, sy] = P(g.ball.x, 0, g.ball.z); ctx.fillStyle = "rgba(0,0,0,0.4)"; ctx.beginPath(); ctx.ellipse(sx, sy, 0.25 * scale, 0.15 * scale, 0, 0, Math.PI * 2); ctx.fill();
    const [bx, by] = P(g.ball.x, g.ball.y, g.ball.z); ctx.fillStyle = "#fb923c"; ctx.shadowColor = "#fb923c"; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(bx, by, 0.28 * scale, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  } });
  items.sort((a, b) => a.z - b.z).forEach((i) => i.f());
  const m = g.match;
  $("score0").textContent = m.score[0]; $("score1").textContent = m.score[1];
  const s = Math.ceil(m.clock); $("clock").textContent = m.overtime ? "SUDDEN DEATH" : Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  const ch = m.chains[0];
  $("chain").textContent = ch.tricks.length + " tricks · x" + chainMultiplier(ch).toFixed(2) + " · " + Math.round(ch.pending) + " unbanked";
  for (const t of [0, 1]) {
    $("hype" + t).style.width = m.hype[t] + "%";
    $("hypeLabel" + t).textContent = HYPE_LABELS[hypeLevel(m.hype[t])] || Math.round(m.hype[t]) + " hype";
    $("hype" + t).classList.toggle("max", hypeLevel(m.hype[t]) === 2);
  }
  $("banner").textContent = g.bannerT > 0 ? g.banner : "";
  if (m.winner !== null) $("banner").textContent = (m.winner === 0 ? "YOUR CREW" : "THEIR CREW") + " WINS THE CAGE — press Start to run it back";
}

let last = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000 || 0); last = t;
  if (game) { update(dt); draw(); }
  requestAnimationFrame(frame);
}

// ---------- UI ----------
const sel = $("character");
for (const c of roster) { const o = document.createElement("option"); o.value = c.id; o.textContent = (c.private ? "🔒 " : "#" + c.number + " ") + c.name + " — " + c.street.archetype; sel.append(o); }
function showCard() { const c = roster.find((x) => x.id === sel.value) || roster[0]; const st = c.street; $("card").textContent = (c.team || "Private prototype") + " · signature: " + TRICKS[st.signature].name + " · SPD " + st.stats.speed + " HOP " + st.stats.hops + " HND " + st.stats.handles + " SHT " + st.stats.shooting + " DEF " + st.stats.defense; }
sel.addEventListener("change", showCard); showCard();
$("start").addEventListener("click", () => { newGame(sel.value, $("classic").checked ? "classic" : "street"); canvas.focus(); });
addEventListener("keydown", (e) => { if (!keys.has(e.key)) pressed.add(e.key); keys.add(e.key); if ([" ", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) e.preventDefault(); });
addEventListener("keyup", (e) => keys.delete(e.key));
for (const b of document.querySelectorAll("[data-key]")) {
  const k = b.dataset.key;
  const on = (e) => { e.preventDefault(); if (!keys.has(k)) pressed.add(k); keys.add(k); };
  const off = (e) => { e.preventDefault(); keys.delete(k); };
  b.addEventListener("pointerdown", on); b.addEventListener("pointerup", off); b.addEventListener("pointerleave", off); b.addEventListener("pointercancel", off);
}
addEventListener("resize", resize); resize();
newGame(roster[0].id, "street");
requestAnimationFrame(frame);
export { RULES };
