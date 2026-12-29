// A small map of the lap with a dot for the racer. Decoration only: the progress bar already says the same thing.
import { LOOP_LENGTH, loopTable } from "./loop-track.js";
const NS = "http://www.w3.org/2000/svg", SIZE = 64, PAD = 7;

export function loopMapPoints(table = loopTable(), every = 16) {
  const pts = [];
  for (let i = 0; i < table.length; i += 4 * every) pts.push([-table[i], -table[i + 1]]); // the player's left is +x, and forward is up
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys);
  const k = (SIZE - PAD * 2) / Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0);
  const dx = (SIZE - (Math.max(...xs) - x0) * k) / 2, dy = (SIZE - (Math.max(...ys) - y0) * k) / 2;
  return pts.map(([x, y]) => [dx + (x - x0) * k, dy + (y - y0) * k]);
}
export function makeLoopMap(host) {
  const pts = loopMapPoints(), make = (name, attrs) => { const n = document.createElementNS(NS, name); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const svg = make("svg", { viewBox: `0 0 ${SIZE} ${SIZE}`, class: "loop-map", "aria-hidden": "true" });
  const d = "M" + pts.map((p) => p.map((v) => v.toFixed(1)).join(" ")).join("L") + "Z";
  const dot = make("circle", { r: 3.6, class: "loop-map-me" });
  svg.append(make("path", { d, class: "loop-map-edge" }), make("path", { d, class: "loop-map-road" }), make("circle", { cx: pts[0][0], cy: pts[0][1], r: 2.2, class: "loop-map-start" }), dot);
  host.append(svg);
  return (z) => {
    const f = ((z / LOOP_LENGTH) % 1 + 1) % 1 * pts.length, i = Math.floor(f), k = f - i, a = pts[i % pts.length], b = pts[(i + 1) % pts.length];
    dot.setAttribute("cx", (a[0] + (b[0] - a[0]) * k).toFixed(1)); dot.setAttribute("cy", (a[1] + (b[1] - a[1]) * k).toFixed(1));
  };
}
