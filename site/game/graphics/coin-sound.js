// Original coin sound: two small pieces of metal touching. No recordings, no tune.
const RINGS = [[2310, 0.2, 1], [3687, 0.15, 0.55], [5420, 0.09, 0.3]];
export function playCoinSound(audioContext, destination, volume = 0.1) {
  if (!audioContext || audioContext.state !== "running" || !destination || !(volume > 0)) return;
  for (const [wait, pitch, weight] of [[0, 1, 0.7], [0.065, 1.09, 1]]) for (const [hz, length, share] of RINGS) {
    const o = audioContext.createOscillator(), g = audioContext.createGain(), at = audioContext.currentTime + wait, level = Math.min(1, volume) * weight * share;
    o.type = "sine"; o.frequency.setValueAtTime(hz * pitch, at);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(level, at + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    o.connect(g); g.connect(destination); o.onended = () => { o.disconnect(); g.disconnect(); }; o.start(at); o.stop(at + length);
  }
}
