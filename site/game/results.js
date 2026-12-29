// Your place during the race, the moment you finish, and the results after every round. Shows what the race sends; decides nothing.
import { CUTS_SHOWN } from "./shared/race-rounds.js";
import { characterById } from "./shared/characters.js";

const $ = (s) => document.querySelector(s);
export const nth = (n) => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
export const clock = (s) => { const c = Math.round(s * 100); return `${Math.floor(c / 6000)}:${((c % 6000) / 100).toFixed(2).padStart(5, "0")}`; };
const FACES = new URL("../art/race/face/", import.meta.url).href;

export function makeRaceHud() {
  const box = $("#race-pos"), num = box.querySelector("b"), of = box.querySelector("span"), note = $("#finish-note");
  let mine = null, total = 0, shown = "", locked = null;
  return {
    start(seat, field) { mine = seat; total = field; shown = ""; locked = null; note.hidden = true; box.hidden = field < 2; num.textContent = ""; of.textContent = `of ${field}`; },
    // Each packet lists [seat, x, y, z, finished]. Whoever has finished, or is further along, is ahead.
    frame(pos) {
      if (locked || mine === null) return; const me = pos.find((p) => p[0] === mine); if (!me) return;
      let ahead = 0; for (const p of pos) if (p[0] !== mine && (p[4] && !me[4] || !me[4] && p[3] > me[3] || p[4] && me[4])) ahead++;
      const words = nth(ahead + 1); if (words !== shown) { shown = words; num.textContent = words; } if (me[4]) locked = ahead + 1;
    },
    finish(time, alone) { note.hidden = false; note.querySelector("b").textContent = "FINISH!"; note.querySelector("span").textContent = `${clock(time)}${alone ? "" : " \u00b7 waiting for the others"}`; },
    stop() { mine = null; box.hidden = true; note.hidden = true; },
  };
}

// What to say for a result. Kept apart from the page so it can be tested.
const far = (metres) => `${Math.max(0, metres ?? 0).toLocaleString("en-AU")} m`;
export function resultWords(m) {
  const last = m.level >= CUTS_SHOWN.length, solo = m.field === 1, place = m.place ? `${nth(m.place)}${m.field > 1 ? ` of ${m.field}` : ""}` : "Out of time";
  const title = !m.place ? "OUT OF TIME" : last ? (m.place === 1 ? "YOU ARE THE KING!" : m.place <= 3 ? "ON THE PODIUM!" : "WHAT A RUN!") : m.advanced ? (solo ? "FINISH!" : m.place === 1 ? "YOU WON THE ROUND!" : "YOU'RE THROUGH!") : "KNOCKED OUT";
  return { title, place, time: m.time ? clock(m.time) : m.place ? `Time ran out at ${far(m.metres)}` : "", tokens: m.tokens === null || m.tokens === undefined ? "Saving your tokens\u2026" : `+${m.tokens} token${m.tokens === 1 ? "" : "s"}`,
    level: last ? "Final round" : `Round ${m.level} of ${CUTS_SHOWN.length}`, go: m.advanced ? "NEXT ROUND" : "RACE AGAIN", note: m.advanced ? "" : m.place && !last ? `Only the first ${CUTS_SHOWN[m.level - 1]} go through. Go again.` : "" };
}

export function makeResults({ show, again }) {
  const panel = $("#race-result"), overlay = $("#overlay"), go = $("#res-go"), list = $("#res-top"); let now = null;
  const set = (id, words) => { const n = $(id); n.textContent = words; n.hidden = !words; };
  function hide() { if (!now) return; now = null; panel.hidden = true; overlay.classList.remove("is-result"); show(null); }
  go.onclick = () => { const next = now?.advanced; hide(); if (!next) again(); };
  $("#res-lobby").onclick = hide;
  return {
    get open() { return !!now; }, hide,
    // The same result can come twice: once while tokens are being saved, and again when they are safe.
    show(m, seat) {
      const first = now?.raceId !== m.raceId || now?.level !== m.level, w = resultWords(m); now = m;
      set("#res-level", w.level); set("#res-title", w.title); set("#res-place", w.place); set("#res-time", w.time); set("#res-tokens", w.tokens); set("#res-note", w.note); go.textContent = w.go;
      list.replaceChildren(...(m.top ?? []).map((r, i) => { const li = document.createElement("li"), face = document.createElement("img"), who = document.createElement("b"), time = document.createElement("span"), c = characterById(r.avatar);
        face.src = `${FACES}${c.id}.webp`; face.alt = ""; who.textContent = r.seat === seat ? "You" : c.name; time.textContent = r.time ? clock(r.time) : far(r.metres); li.dataset.place = i + 1; if (r.seat === seat) li.className = "is-me"; li.append(face, who, time); return li; }));
      if (!first) return; panel.hidden = false; overlay.classList.remove("hidden"); overlay.classList.add("is-result"); overlay.scrollTop = 0; show((m.top ?? []).map((r) => r.avatar)); go.focus({ preventScroll: true });
    },
  };
}
