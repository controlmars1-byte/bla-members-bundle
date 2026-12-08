// LOLNBA — on-screen FPS / draw-call / triangle logger (M1 acceptance evidence).
// Toggle with the PERF LOG button or the P key. Also logs a summary line to the console
// every 5 s so a throttled-profile run leaves a paste-able record.

export class PerfLogger {
  constructor(renderer, el) {
    this.renderer = renderer; this.el = el;
    this.frames = 0; this.acc = 0; this.fps = 0; this.minFps = Infinity;
    this.worstFrame = 0; this.lastLog = 0; this.enabled = false;
    this.samples = [];
    window.addEventListener("keydown", (e) => { if (e.key.toLowerCase() === "p") this.toggle(); });
  }
  toggle() { this.enabled = !this.enabled; this.el.hidden = !this.enabled; }
  tick(dtMs, now) {
    this.frames++; this.acc += dtMs;
    if (dtMs > this.worstFrame) this.worstFrame = dtMs;
    if (this.acc >= 500) {
      this.fps = Math.round((this.frames * 1000) / this.acc);
      if (this.fps < this.minFps) this.minFps = this.fps;
      this.samples.push(this.fps);
      if (this.samples.length > 120) this.samples.shift();
      this.frames = 0; this.acc = 0;
      this.render();
    }
    if (now - this.lastLog > 5000) {
      this.lastLog = now;
      const i = this.renderer.info;
      console.log(`[LOLNBA perf] fps=${this.fps} min=${this.minFps === Infinity ? "-" : this.minFps} worstFrame=${this.worstFrame.toFixed(1)}ms calls=${i.render.calls} tris=${i.render.triangles} geoms=${i.memory.geometries} tex=${i.memory.textures} dpr=${this.renderer.getPixelRatio().toFixed(2)}`);
      this.worstFrame = 0;
    }
  }
  render() {
    if (!this.enabled) return;
    const i = this.renderer.info;
    const avg = this.samples.length ? Math.round(this.samples.reduce((a, b) => a + b, 0) / this.samples.length) : 0;
    this.el.textContent =
      `FPS ${this.fps}  avg ${avg}  min ${this.minFps === Infinity ? "-" : this.minFps}\n` +
      `draw calls ${i.render.calls}  tris ${i.render.triangles}\n` +
      `geometries ${i.memory.geometries}  textures ${i.memory.textures}\n` +
      `dpr ${this.renderer.getPixelRatio().toFixed(2)}  ${this.renderer.domElement.width}x${this.renderer.domElement.height}\n` +
      `ua ${navigator.userAgent.includes("Mobile") ? "mobile" : "desktop"}`;
  }
}
