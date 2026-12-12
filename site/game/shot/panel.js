import { createSoloShotRun, SHOT_RULES } from "./finish-shot.js";

const FLAIR_ID = "solo-finish";
const FRAME_STEP = 1 / SHOT_RULES.tickRate;

// The race timer is already settled before the panel is offered. This class
// never reads or writes a race result, member account, currency, or storage.
export class FinishFlairPanel {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <h2 id="finish-flair-title">Finish shot <small>Optional</small></h2>
      <p data-line="intro">Your race time is recorded. Try a solo style shot or keep your finish as is.</p>
      <button type="button" class="secondary" data-shot="offer">Try a finish shot</button>
      <div data-zone="setup" hidden>
        <p>Flick up the pad, or choose aim and power and press Shoot. Wait for the release cue after starting.</p>
        <div class="shot-settings">
          <label for="finish-shot-aim">Aim</label>
          <select id="finish-shot-aim">
            <option value="-0.35">Slightly left</option>
            <option value="0" selected>Centre</option>
            <option value="0.35">Slightly right</option>
          </select>
          <label for="finish-shot-power">Power</label>
          <select id="finish-shot-power">
            <option value="0.30">Light</option>
            <option value="0.55" selected>Medium</option>
            <option value="0.82">Strong</option>
          </select>
        </div>
        <button type="button" class="secondary" data-shot="start">Start shot timer</button>
      </div>
      <div data-zone="release" hidden>
        <label for="finish-shot-timing">Release timing</label>
        <div class="shot-timing">
          <progress id="finish-shot-timing" value="0"></progress>
          <span class="shot-target" aria-hidden="true"></span>
        </div>
        <div class="shot-flick-pad" data-shot="flick" aria-hidden="true">
          <span class="shot-hoop"></span>
          <span class="shot-pad-hint">↑ Flick up to shoot</span>
          <span class="shot-avatar" data-shot="avatar"></span>
        </div>
        <button type="button" class="secondary" data-shot="shoot">Shoot</button>
      </div>
      <p class="shot-feedback" data-shot="status" tabindex="-1" role="status" aria-live="polite" aria-atomic="true"></p>
      <button type="button" class="secondary" data-shot="skip" hidden>Skip finish shot</button>`;
    const q = (sel) => root.querySelector(sel);
    this.offerButton = q('[data-shot="offer"]');
    this.startButton = q('[data-shot="start"]');
    this.shootButton = q('[data-shot="shoot"]');
    this.skipButton = q('[data-shot="skip"]');
    this.flickPad = q('[data-shot="flick"]');
    this.avatar = q('[data-shot="avatar"]');
    this.status = q('[data-shot="status"]');
    this.setupZone = q('[data-zone="setup"]');
    this.releaseZone = q('[data-zone="release"]');
    this.aim = q("#finish-shot-aim");
    this.power = q("#finish-shot-power");
    this.progress = q("#finish-shot-timing");
    this.progress.max = SHOT_RULES.windowTicks;
    root.style.setProperty("--shot-target-start", ((SHOT_RULES.targetTick - SHOT_RULES.perfectTolerance) / SHOT_RULES.windowTicks * 100) + "%");
    root.style.setProperty("--shot-target-width", (SHOT_RULES.perfectTolerance * 2 / SHOT_RULES.windowTicks * 100) + "%");

    // Let the native controls use Space and arrows without the race shortcuts.
    root.addEventListener("keydown", (event) => {
      event.stopPropagation();
      if (event.repeat && (event.key === " " || event.key === "Enter")) event.preventDefault();
    });
    this.offerButton.addEventListener("click", () => this.configure());
    this.startButton.addEventListener("click", () => this.begin());
    this.shootButton.addEventListener("click", () => this.submit({ type: "button", aim: Number(this.aim.value), power: Number(this.power.value) }));
    this.skipButton.addEventListener("click", () => this.skip());
    this.flickPad.addEventListener("pointerdown", (event) => {
      if (this.phase !== "live" || this.gesture || !event.isPrimary || event.button !== 0) return;
      const { width, height } = this.flickPad.getBoundingClientRect();
      this.gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, width, height, pressedAt: this.tick };
      this.flickPad.setPointerCapture(event.pointerId);
    });
    this.flickPad.addEventListener("pointerup", (event) => {
      const g = this.gesture;
      if (!g || g.id !== event.pointerId) return;
      this.gesture = null;
      this.submit({ type: "flick", dx: event.clientX - g.x, dy: event.clientY - g.y, width: g.width, height: g.height, pressedAt: g.pressedAt });
    });
    for (const name of ["pointercancel", "lostpointercapture"]) {
      this.flickPad.addEventListener(name, (event) => {
        if (this.gesture?.id === event.pointerId) this.gesture = null;
      });
    }
    this.clear();
  }

  clear() {
    this.phase = "hidden";
    this.rules = null;
    this.tick = 0;
    this.elapsed = 0;
    this.gesture = null;
    this.root.hidden = true;
    this.offerButton.hidden = false;
    this.setupZone.hidden = true;
    this.releaseZone.hidden = true;
    this.skipButton.hidden = true;
    this.status.textContent = "";
    this.progress.value = 0;
    this.aim.disabled = this.power.disabled = this.startButton.disabled = false;
    this.aim.value = "0";
    this.power.value = "0.55";
    delete this.root.dataset.releaseCue;
    delete this.root.dataset.shotPlayed;
    delete this.root.dataset.timing;
  }

  offer(avatar) {
    if (this.phase !== "hidden") return;
    this.avatar.textContent = avatar?.name?.match(/^[A-Za-z]/)?.[0]?.toUpperCase() || "•";
    const skin = /^#[a-f0-9]{6}$/i.test(avatar?.skin) ? avatar.skin : "#f7c948";
    this.root.style.setProperty("--shot-avatar-color", skin);
    this.phase = "offered";
    this.root.hidden = false;
  }

  configure() {
    if (this.phase !== "offered") return;
    this.phase = "setup";
    this.offerButton.hidden = true;
    this.setupZone.hidden = false;
    this.skipButton.hidden = false;
    this.aim.focus({ preventScroll: true });
  }

  begin() {
    if (this.phase !== "setup") return;
    this.phase = "live";
    this.rules = createSoloShotRun();
    this.rules.openFinishShot(FLAIR_ID, 0);
    // Aim/power remain readable while shooting. No changes once the timer starts.
    this.aim.disabled = this.power.disabled = this.startButton.disabled = true;
    this.releaseZone.hidden = false;
    this.updateTiming("early");
    this.shootButton.focus();
  }

  updateTiming(timing) {
    if (this.root.dataset.timing === timing) return;
    this.root.dataset.timing = timing;
    this.status.textContent = {
      early: "Get ready.",
      normal: "Good release window.",
      perfect: "Release now!",
      late: "Late. Time is nearly up.",
    }[timing];
  }

  step(dt) {
    if (this.phase !== "live" || !Number.isFinite(dt) || dt < 0) return;
    this.elapsed += Math.min(dt, 0.1);
    while (this.elapsed >= FRAME_STEP && this.phase === "live") {
      this.elapsed -= FRAME_STEP;
      const { shot } = this.rules.advance(++this.tick);
      if (shot) this.present(shot);
    }
    if (this.phase === "live") {
      this.progress.value = Math.min(this.tick, SHOT_RULES.windowTicks);
      const current = this.rules.preview(this.tick);
      if (current) this.updateTiming(current.timing);
    }
  }

  submit(input) {
    if (this.phase !== "live") return;
    const result = this.rules.resolveFinishShot(FLAIR_ID, "shot", input, this.tick);
    if (result.accepted) this.present(result.shot);
    else if (result.reason === "too-small") this.status.textContent = "Flick farther to shoot, or press Shoot.";
    else if (result.reason === "invalid-flick-duration") this.status.textContent = "Try a quicker flick, or press Shoot.";
  }

  close(keepFlickPad = false) {
    this.phase = "closed";
    this.gesture = null;
    this.setupZone.hidden = this.skipButton.hidden = true;
    this.releaseZone.hidden = !keepFlickPad;
    this.aim.disabled = this.power.disabled = this.startButton.disabled = false;
    delete this.root.dataset.timing;
  }

  skip() {
    if (this.phase !== "setup" && this.phase !== "live") return;
    this.close();
    this.status.textContent = "Finish shot skipped. Your race time stands.";
    this.status.focus({ preventScroll: true });
  }

  present(shot) {
    const showFlair = shot.reason !== "expired";
    this.close(showFlair);
    if (showFlair) this.root.dataset.shotPlayed = shot.result;
    if (shot.releaseCue) this.root.dataset.releaseCue = shot.releaseCue;
    if (shot.result === "perfect") this.status.textContent = `Perfect Release. Green flame! ${shot.points} style points.`;
    else if (shot.result === "normal") this.status.textContent = `Shot made. ${shot.points} style points.`;
    else if (shot.reason === "expired") this.status.textContent = "Shot timer expired. Your race time stands.";
    else this.status.textContent = "Shot missed. Your race time stands.";
    this.status.focus({ preventScroll: true });
  }
}
