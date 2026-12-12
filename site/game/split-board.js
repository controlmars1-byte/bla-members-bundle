// BL-16A / GD-04 — Solo time-trial split HUD and results board (DOM side).
import { SPLIT_COUNT, SPLIT_STORAGE, makeSplitTracker, decodeSplits, encodeSplits, shouldSaveSplits,
  splitDelta, formatDelta, deltaTone } from "./shared/personal-best-splits.js";

const LABELS = ["Split 1 · 25%", "Split 2 · 50%", "Split 3 · 75%", "Finish"];

export function makeSplitBoard({ hud, results, formatTime, getStorage = () => globalThis.localStorage,
  timers = { schedule: (fn, ms) => setTimeout(fn, ms), cancel: id => clearTimeout(id) } }) {
  const tracker = makeSplitTracker();
  const chip = document.createElement("div");
  chip.id = "split-chip";
  chip.className = "split-chip";
  chip.hidden = true;
  chip.setAttribute("aria-hidden", "true"); // visual HUD only; results board is the readable record
  hud?.append(chip);
  let enabled = false, reference = null, hideTimer = null;

  function read() {
    try { return decodeSplits(getStorage().getItem(SPLIT_STORAGE)); } catch { return null; }
  }
  function hideChip() {
    if (hideTimer !== null) timers.cancel(hideTimer);
    hideTimer = null; chip.hidden = true;
  }
  return {
    get enabled() { return enabled; },
    begin(on) {
      hideChip(); tracker.reset();
      enabled = !!on;
      reference = enabled ? read() : null;
    },
    sample(z, raceTime) {
      if (!enabled) return;
      const i = tracker.sample(z, raceTime);
      if (i < 0) return;
      const d = splitDelta(tracker.times, reference?.times, i);
      chip.textContent = "SPLIT " + (i + 1) + " · " + (d == null ? formatTime(raceTime) : formatDelta(d));
      chip.dataset.tone = deltaTone(d);
      chip.hidden = false;
      if (hideTimer !== null) timers.cancel(hideTimer);
      hideTimer = timers.schedule(hideChip, 2500);
    },
    /** Call after the results list is filled. Only ordinary Solo runs reach here. */
    finish({ dnf, finishTime, isBest }) {
      hideChip();
      if (!enabled || dnf) { enabled = false; return null; }
      enabled = false;
      const times = tracker.complete(finishTime);
      if (!times) return null;
      let saved = false;
      if (shouldSaveSplits({ times, isBest, stored: reference })) {
        try { const s = getStorage(), v = encodeSplits(times, isBest); s.setItem(SPLIT_STORAGE, v); saved = s.getItem(SPLIT_STORAGE) === v; }
        catch { saved = false; }
      }
      if (results) {
        const head = document.createElement("li");
        head.className = "split-board-head";
        head.textContent = reference ? (reference.pb ? "Splits vs your best run" : "Splits vs your reference run") : "Splits saved as your reference";
        const rows = times.slice(0, SPLIT_COUNT).map((t, i) => {
          const li = document.createElement("li"), span = document.createElement("span");
          li.className = "split-row";
          li.textContent = LABELS[i] + " ";
          span.textContent = formatTime(t);
          const d = splitDelta(times, reference?.times, i);
          if (d != null) {
            const em = document.createElement("em");
            em.className = "split-delta";
            em.dataset.tone = deltaTone(d);
            em.textContent = " " + formatDelta(d);
            span.append(em);
          }
          li.append(span);
          return li;
        });
        results.append(head, ...rows);
      }
      return { times, saved, reference: reference?.times ?? null };
    },
  };
}
