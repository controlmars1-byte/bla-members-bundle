// LOLNBA — keyboard and one-thumb touch controls. Produces world-space {x, forward, jump, dive}.

import { normaliseSteering, worldSteerFor } from "./steering.js";

// Menu controls keep their native keyboard behaviour: arrows/type-ahead in selects,
// Space on checkboxes, Space/Enter on menu buttons and links. Only keys aimed at the
// race itself (focus on the page/canvas or the in-race touch buttons) drive the kart.
const NATIVE_FIELD = "input, select, textarea, [contenteditable]:not([contenteditable='false'])";
const NATIVE_ACTIVATOR = "button, a[href], summary, [role='button']";
export function keepsNativeKey(e, steeringControl = null) {
  const t = e?.target;
  if (!t) return false;
  if (t === steeringControl) return true;
  if (typeof t.closest !== "function") return false;
  if (t.closest(NATIVE_FIELD)) return true;
  return (e.key === " " || e.key === "Enter") && !!t.closest(NATIVE_ACTIVATOR) && !!t.closest("#overlay, .overlay");
}

export class Input {
  constructor(opts) {
    this.state = { x: 0, forward: 0, jump: false, dive: false };
    this.keys = new Set();
    this.joy = { active: false, id: null, cx: 0, cy: 0, dx: 0, dy: 0 };
    this.onRestart = opts?.onRestart || (() => {});
    this.joystickEl = opts.joystick;
    this.stickEl = opts.stick;
    this.jumpEl = opts.jump;
    this.diveEl = opts.dive;
    this.canvasEl = opts.canvas || null;
    this.steeringControl = opts.steeringControl;
    this.setSteeringMode(opts.steeringMode);
    this.swipe = { steer: 0, remaining: 0 };
    this.touchJump = false;
    this.touchDive = false;
    this.bind();
  }

  setSteeringMode(mode) {
    this.steeringMode = normaliseSteering(mode);
  }

  bind() {
    window.addEventListener("keydown", (e) => {
      if (keepsNativeKey(e, this.steeringControl)) return; // Keep native keyboard navigation in menu controls.
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      if (e.key.toLowerCase() === "r") this.onRestart();
      document.body.classList.add("has-mouse");
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
    const releaseAll = () => { this.keys.clear(); this.swipe.remaining = 0; this.touchJump = false; this.touchDive = false; };
    window.addEventListener("blur", releaseAll);
    document.addEventListener?.("visibilitychange", () => { if (document.hidden) releaseAll(); });
    window.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") document.body.classList.add("has-mouse"); }, { once: true });
    window.addEventListener("touchstart", () => document.body.classList.remove("has-mouse"), { once: true, passive: true });

    // Joystick
    const j = this.joystickEl;
    const radius = () => j.clientWidth / 2;
    j.addEventListener("pointerdown", (e) => {
      if (this.joy.active) return;
      j.setPointerCapture(e.pointerId);
      const r = j.getBoundingClientRect();
      this.joy.active = true; this.joy.id = e.pointerId;
      this.joy.cx = r.left + r.width / 2; this.joy.cy = r.top + r.height / 2;
      this.moveJoy(e.clientX, e.clientY, radius());
    });
    j.addEventListener("pointermove", (e) => { if (this.joy.active && e.pointerId === this.joy.id) this.moveJoy(e.clientX, e.clientY, radius()); });
    const end = (e) => {
      if (e.pointerId !== this.joy.id) return;
      this.joy.active = false; this.joy.id = null; this.joy.dx = 0; this.joy.dy = 0;
      this.stickEl.style.transform = "translate(0,0)";
    };
    j.addEventListener("pointerup", end); j.addEventListener("pointercancel", end); j.addEventListener("lostpointercapture", end);

    // Buttons (pointer events so they work with multi-touch alongside the stick)
    const hold = (el, key) => {
      el.addEventListener("pointerdown", (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); this[key] = true; });
      const up = () => { this[key] = false; };
      el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("lostpointercapture", up);
      el.addEventListener("contextmenu", (e) => e.preventDefault());
    };
    hold(this.jumpEl, "touchJump");
    hold(this.diveEl, "touchDive");

    // One-hand gestures on the game canvas: tap = jump, drag left/right = steer,
    // quick swipe down = dive. Floating anchor so a reversal changes direction at once.
    const cv = opts_canvas(this);
    if (cv) {
      const RANGE = 42; // px of thumb travel for full steer
      this.g = { id: null, anchorX: 0, startX: 0, startY: 0, t0: 0, eventStart: 0, moved: false, steer: 0 };
      const pulse = (key) => { this[key] = true; setTimeout(() => { this[key] = false; }, 120); };
      cv.addEventListener("pointerdown", (e) => {
        this.swipe.remaining = 0;
        if (this.g.id !== null) { pulse("touchJump"); return; } // second finger tap also jumps
        cv.setPointerCapture(e.pointerId);
        Object.assign(this.g, { id: e.pointerId, anchorX: e.clientX, startX: e.clientX, startY: e.clientY, t0: performance.now(), eventStart: e.timeStamp, moved: false, steer: 0 });
      });
      cv.addEventListener("pointermove", (e) => {
        if (e.pointerId !== this.g.id) return;
        const g = this.g;
        if (Math.abs(e.clientX - g.startX) > 10) g.moved = true;
        // anchor follows the thumb so it never sits more than RANGE away (instant reversals)
        if (e.clientX - g.anchorX > RANGE) g.anchorX = e.clientX - RANGE;
        if (g.anchorX - e.clientX > RANGE) g.anchorX = e.clientX + RANGE;
        const d = (e.clientX - g.anchorX) / RANGE;
        g.steer = Math.abs(d) < 0.15 ? 0 : Math.max(-1, Math.min(1, d));
      });
      const clearCanvasGesture = (e) => {
        if (e.pointerId !== this.g.id) return;
        this.g.id = null; this.g.steer = 0;
      };
      const up = (e) => {
        if (e.pointerId !== this.g.id) return;
        const g = this.g, dt = performance.now() - g.t0, dy = e.clientY - g.startY;
        if (!g.moved && dy > 45 && dt < 350) pulse("touchDive");
        else if (!g.moved && Math.abs(dy) < 14 && dt < 300) pulse("touchJump");
        else if (e.type === "pointerup" && e.timeStamp - g.eventStart < 280) {
          // Preserve a quick horizontal swipe long enough for the simulation to sample it.
          const dx = e.clientX - g.startX;
          if (Math.abs(dx) >= 18 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            this.swipe = { steer: Math.max(-1, Math.min(1, dx / RANGE)), remaining: 0.18 };
          }
        }
        clearCanvasGesture(e);
      };
      cv.addEventListener("pointerup", up);
      // The browser can abort a touch for scrolling or OS gestures; it did not complete a tap/swipe.
      cv.addEventListener("pointercancel", clearCanvasGesture);
      cv.addEventListener("lostpointercapture", clearCanvasGesture);
    }
  }

  moveJoy(px, py, radius) {
    let dx = px - this.joy.cx, dy = py - this.joy.cy;
    const len = Math.hypot(dx, dy) || 1;
    const max = radius * 0.8;
    if (len > max) { dx = (dx / len) * max; dy = (dy / len) * max; }
    this.joy.dx = dx / max; this.joy.dy = dy / max;
    this.stickEl.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  // Call once per frame
  poll(frameTime = 1 / 60) {
    const k = this.keys;
    let x = 0, forward = 0;
    if (k.has("a") || k.has("ArrowLeft")) x -= 1;
    if (k.has("d") || k.has("ArrowRight")) x += 1;
    if (k.has("w") || k.has("ArrowUp")) forward += 1;
    if (k.has("s") || k.has("ArrowDown")) forward -= 1;
    if (this.joy.active) {
      // Dead zone 12%; up on the stick = forward
      const dz = 0.12;
      const jx = Math.abs(this.joy.dx) < dz ? 0 : this.joy.dx;
      const jy = Math.abs(this.joy.dy) < dz ? 0 : -this.joy.dy;
      if (jx !== 0 || jy !== 0) { x = jx; forward = jy; }
    }
    if (this.g && this.g.id !== null && this.g.steer !== 0) x = this.g.steer;
    else if (this.swipe.remaining > 0) {
      x = this.swipe.steer;
      // Spend the pulse as frames run, not while the browser is between frames.
      this.swipe.remaining = Math.max(0, this.swipe.remaining - frameTime);
    }
    this.state.x = worldSteerFor(x, this.steeringMode);
    this.state.forward = Math.max(-1, Math.min(1, forward));
    this.state.jump = k.has(" ") || this.touchJump;
    this.state.dive = k.has("Shift") || this.touchDive;
    return this.state;
  }
}

function opts_canvas(self) { return self.canvasEl; }
