// A painted sky for each level: one small picture behind everything, so it costs a slow phone nothing.
// top, middle and glow run down to the horizon. Far-off things fade into `haze`.
import * as THREE from "three";
const SKIES = [
  { top: "#1d2a78", middle: "#8a3f9c", glow: "#ff9d5c", haze: "#6b3f80", sun: "#ffe2b0", rim: "#7ff0d0", ground: "#5a3a4a" }, // Streetball City: sunset
  { top: "#0d0b3a", middle: "#3a22a0", glow: "#f07af5", haze: "#33237c", sun: "#a9dcff", rim: "#ef7af5", ground: "#2a2560" }, // Midnight Marina
  { top: "#3a0a2a", middle: "#b5322c", glow: "#ffc24a", haze: "#8a2f33", sun: "#ffd08a", rim: "#ff7a4a", ground: "#5a2420" }, // Solar Circuit
  { top: "#083a55", middle: "#1f8aa0", glow: "#c8fff0", haze: "#2b7d92", sun: "#e2ffff", rim: "#bed7ff", ground: "#2a5060" }, // Polar Crown
];
export function paintSky({ scene, sun, rim, hemi }, level = 1) {
  const s = SKIES[(level - 1 + SKIES.length) % SKIES.length] ?? SKIES[0], c = document.createElement("canvas"); c.width = 128; c.height = 256; const g = c.getContext("2d");
  if (g) {
    const fill = g.createLinearGradient(0, 0, 0, 256); fill.addColorStop(0, s.top); fill.addColorStop(0.24, s.middle); fill.addColorStop(0.36, s.glow); fill.addColorStop(0.42, s.haze); fill.addColorStop(1, s.haze);
    g.fillStyle = fill; g.fillRect(0, 0, 128, 256); g.fillStyle = "#ffffff";
    for (let i = 0; i < 34; i++) { g.globalAlpha = 0.25 + (i % 5) * 0.12; g.fillRect((i * 47) % 128, (i * 29) % 52, 1, 1); }
  }
  scene.background?.dispose?.();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; scene.background = map;
  scene.fog.color.set(s.haze); sun.color.set(s.sun); rim.color.set(s.rim); hemi.groundColor.set(s.ground);
  return s.rim;
}
