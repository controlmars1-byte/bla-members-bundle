// LOLNBA — keyboard + touch joystick + Jump/Dive buttons. Produces {x, forward, jump, dive}.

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
    this.touchJump = false;
    this.touchDive = false;
    this.bind();
  }

  bind() {
    window.addEventListener("keydown", (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      if (e.key.toLowerCase() === "r") this.onRestart();
      document.body.classList.add("has-mouse");
    });
    window.addEventListener("keyup", (e) => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
    window.addEventListener("blur", () => this.keys.clear());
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
  poll() {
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
    this.state.x = Math.max(-1, Math.min(1, x));
    this.state.forward = Math.max(-1, Math.min(1, forward));
    this.state.jump = k.has(" ") || this.touchJump;
    this.state.dive = k.has("Shift") || this.touchDive;
    return this.state;
  }
}
