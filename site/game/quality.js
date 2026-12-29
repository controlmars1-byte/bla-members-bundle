// Measure visible frames only. Hysteresis prevents rapid mode changes.
export function qualityMeter(apply) {
  let mode, light, elapsed = 0, frames = 0, slow = 0, fast = 0, tries = 0;
  function set(value) {
    if (light !== value) { light = value; apply(light); }
  }
  return {
    select(value) {
      mode = ['light','full'].includes(value) ? value : 'auto';
      elapsed = frames = slow = fast = tries = 0;
      set(mode === 'light');
      return mode;
    },
    sample(ms, visible = true) {
      if (mode !== "auto") return;
      if (!visible || !Number.isFinite(ms) || ms < 0) { frames = elapsed = fast = slow = 0; return; }
      elapsed += ms;
      frames++;
      if (elapsed < 1000) return;
      const fps = frames * 1000 / elapsed;
      slow = fps < 40 ? slow + 1 : 0;
      fast = fps > 50 ? fast + 1 : 0;
      if (slow >= 3) set(true);
      // Try the full look again once. A phone that slows down a second time keeps the light one.
      if (fast >= 15 && light && tries < 1) { tries++; set(false); }
      frames = elapsed = 0;
    },
  };
}
