/* COURT KINGZ 3D Spinning Basketball Engine (Menu Bar, Mobile Drawer, Profile Cards, Bet Slip).
   Powered by Three.js (r170) with Material Maker-inspired procedural PBR leather pebble bump/roughness
   maps and theme-reactive seams, plus a 3D-projected Canvas fallback when WebGL/CDN is offline. */
const THREE_CDN = "https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js";

const THEME_PALETTES = {
  "green-black": {
    accent: 0x2bff8d,
    accentHex: "#2bff8d",
    rimHex: "rgba(43,255,141,0.72)",
    baseDark: "#1b2822",
    baseMid: "#34473d",
    baseHi: "#546e60",
    gold: 0xffe07d,
    classic: false,
  },
  "red-black": {
    accent: 0xff3647,
    accentHex: "#ff3647",
    rimHex: "rgba(255,54,71,0.78)",
    baseDark: "#24191e",
    baseMid: "#3e2b32",
    baseHi: "#61424c",
    gold: 0xffda70,
    classic: false,
  },
  "black-white": {
    accent: 0xf7c948,
    accentHex: "#f7c948",
    rimHex: "rgba(255,220,115,0.68)",
    baseDark: "#1c1d24",
    baseMid: "#363845",
    baseHi: "#5b5f73",
    gold: 0xffffff,
    classic: false,
  },
};

const CLASSIC_PALETTE = {
  accent: 0x2bff8d,
  accentHex: "#2bff8d",
  rimHex: "rgba(255,180,76,0.72)",
  baseDark: "#9c3e08",
  baseMid: "#e8721a",
  baseHi: "#ffae52",
  gold: 0xffe49e,
  classic: true,
};

const getTheme = () => {
  const t = document.documentElement.getAttribute("data-ck-page-look") || document.documentElement.getAttribute("data-ck-ui-theme");
  return THEME_PALETTES[t] ? t : "green-black";
};

function paletteFor(host) {
  if (host.dataset.ballStyle === "classic") {
    const accent = host.dataset.ballAccent;
    if (accent === "gold") {
      return { ...CLASSIC_PALETTE, accent: 0xf5c451, accentHex: "#f5c451", rimHex: "rgba(245,196,81,0.65)" };
    }
    if (accent === "red") {
      return { ...CLASSIC_PALETTE, accent: 0xff495c, accentHex: "#ff495c", rimHex: "rgba(255,73,92,0.65)" };
    }
    return CLASSIC_PALETTE;
  }
  return THEME_PALETTES[getTheme()];
}

const calm = typeof window !== "undefined" ? window.matchMedia?.("(prefers-reduced-motion: reduce)") : null;
const reducedMotion = () => Boolean(calm?.matches);

// The page comes first: three.js (its biggest script) loads once the page is up, and only for a ball that is on the screen.
let pageIsUp = false;
const pageUp = new Promise((go) => {
  const up = () => { pageIsUp = true; go(); };
  const soon = () => { if (window.requestIdleCallback) requestIdleCallback(up, { timeout: 2500 }); else setTimeout(up, 300); };
  if (document.readyState === "complete") soon(); else window.addEventListener("load", soon, { once: true });
});

// Each ball's size and whether it is on the screen, told by the browser instead of measured in every frame.
const spots = new Map();
const measure = (host) => Math.max(22, Math.round(Math.min(host.offsetWidth || 40, host.offsetHeight || 40)));
const sizeOf = (host) => spots.get(host)?.size ?? measure(host);
const sizes = typeof ResizeObserver === "undefined" ? null : new ResizeObserver((entries) => {
  for (const { target } of entries) {
    const spot = spots.get(target), size = measure(target);
    if (!spot || spot.size === size) continue;
    spot.size = size;
    widgets.get(target)?.renderFrame(0, 0);
  }
});
const sights = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) { const spot = spots.get(target); if (spot) spot.near = isIntersecting; }
  ensureLoop();
}, { rootMargin: "60px" });
function watch(host) {
  const spot = { size: sizes ? 40 : measure(host), near: !sights, hidden: false, looked: -1e9 };
  spot.seen = new Promise((go) => { spot.show = go; });
  spots.set(host, spot); sizes?.observe(host); sights?.observe(host);
  return spot;
}
function unwatch(host) { spots.delete(host); sizes?.unobserve(host); sights?.unobserve(host); }

let threePromise = null;
function loadThree() {
  if (!threePromise) {
    threePromise = import(THREE_CDN).catch(() => null);
  }
  return threePromise;
}

// Distance to authentic 8-panel basketball rubber channel seams in equirectangular UV space.
function seamMask(u, v) {
  const lon = (u - 0.5) * Math.PI * 2;
  const lat = (v - 0.5) * Math.PI;
  const cosLat = Math.cos(lat);
  const x = cosLat * Math.cos(lon);
  const y = Math.sin(lat);
  const z = cosLat * Math.sin(lon);
  const dEq = Math.abs(y);
  const dMer = Math.abs(z);
  const rib = Math.abs(Math.abs(x) - (0.58 + 0.19 * Math.cos(2 * Math.atan2(y, z))));
  return Math.min(dEq, dMer, rib * 0.92);
}

// Material Maker-style procedural PBR textures: leather albedo, pebble bump, roughness & glowing seams.
// Painted once for each look; every ball with that look shares the pictures.
const painted = new Map();
function paintLeather(palette) {
  const look = [palette.classic, palette.baseDark, palette.accentHex].join();
  if (painted.has(look)) return painted.get(look);
  const w = 512;
  const h = 256;

  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  const emissiveCanvas = document.createElement("canvas");
  for (const c of [colorCanvas, bumpCanvas, roughCanvas, emissiveCanvas]) {
    c.width = w;
    c.height = h;
  }

  const cCtx = colorCanvas.getContext("2d");
  const bCtx = bumpCanvas.getContext("2d");
  const rCtx = roughCanvas.getContext("2d");
  const eCtx = emissiveCanvas.getContext("2d");

  const grad = cCtx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, palette.baseDark);
  grad.addColorStop(0.5, palette.baseMid);
  grad.addColorStop(1, palette.baseDark);
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, w, h);

  bCtx.fillStyle = "#848484";
  bCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = palette.classic ? "#b8b8b8" : "#c0c0c0";
  rCtx.fillRect(0, 0, w, h);

  eCtx.fillStyle = "#000000";
  eCtx.fillRect(0, 0, w, h);

  // Pebbled basketball leather dimples
  let seed = palette.classic ? 44291 : 13379;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4600; i++) {
    const px = rand() * w;
    const py = rand() * h;
    const rad = 0.85 + rand() * 1.15;
    if (palette.classic) {
      const lit = rand() > 0.5;
      cCtx.fillStyle = lit ? "rgba(255,198,118,0.28)" : "rgba(110,36,4,0.28)";
    } else {
      const shade = 52 + Math.floor(rand() * 38);
      cCtx.fillStyle = `rgba(${shade},${shade + 3},${shade + 7},0.58)`;
    }
    cCtx.beginPath();
    cCtx.arc(px, py, rad, 0, Math.PI * 2);
    cCtx.fill();

    const bumpVal = 155 + Math.floor(rand() * 95);
    bCtx.fillStyle = `rgb(${bumpVal},${bumpVal},${bumpVal})`;
    bCtx.beginPath();
    bCtx.arc(px, py, rad, 0, Math.PI * 2);
    bCtx.fill();

    const roughVal = 165 + Math.floor(rand() * 60);
    rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
    rCtx.beginPath();
    rCtx.arc(px, py, rad, 0, Math.PI * 2);
    rCtx.fill();
  }

  const cImg = cCtx.getImageData(0, 0, w, h);
  const bImg = bCtx.getImageData(0, 0, w, h);
  const rImg = rCtx.getImageData(0, 0, w, h);
  const eImg = eCtx.getImageData(0, 0, w, h);

  const acR = (palette.accent >> 16) & 255;
  const acG = (palette.accent >> 8) & 255;
  const acB = palette.accent & 255;

  // The seams mirror themselves in all eight parts of the ball, so they are worked out for one.
  const partW = w / 4, partH = h / 2, seams = new Float64Array(partW * partH);
  for (let y = 0; y < partH; y++) for (let x = 0; x < partW; x++) seams[y * partW + x] = seamMask((w / 2 + x + 0.5) / w, (y + 0.5) / h);
  for (let y = 0; y < h; y++) {
    const row = (y < partH ? y : h - 1 - y) * partW;
    for (let x = 0; x < w; x++) {
      const across = x < w / 2 ? w / 2 - 1 - x : x - w / 2, d = seams[row + (across < partW ? across : w / 2 - 1 - across)];
      if (d < 0.056) {
        const idx = (y * w + x) * 4;
        if (d < 0.03) {
          cImg.data[idx] = palette.classic ? 26 : 10;
          cImg.data[idx + 1] = palette.classic ? 13 : 10;
          cImg.data[idx + 2] = palette.classic ? 7 : 14;
          bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = 12;
          rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = 85;
          if (!palette.classic) {
            const core = Math.max(0, 1 - d / 0.019);
            if (core > 0) {
              eImg.data[idx] = Math.round(acR * core);
              eImg.data[idx + 1] = Math.round(acG * core);
              eImg.data[idx + 2] = Math.round(acB * core);
            }
          }
        } else {
          const t = (d - 0.03) / 0.026;
          cImg.data[idx] = Math.round(cImg.data[idx] * (0.48 + 0.52 * t));
          cImg.data[idx + 1] = Math.round(cImg.data[idx + 1] * (0.48 + 0.52 * t));
          cImg.data[idx + 2] = Math.round(cImg.data[idx + 2] * (0.48 + 0.52 * t));
          const bv = Math.round(35 + 115 * t);
          bImg.data[idx] = bImg.data[idx + 1] = bImg.data[idx + 2] = bv;
          if (!palette.classic) {
            const rim = (1 - t) * 0.35;
            eImg.data[idx] = Math.round(acR * rim);
            eImg.data[idx + 1] = Math.round(acG * rim);
            eImg.data[idx + 2] = Math.round(acB * rim);
          }
        }
      }
    }
  }

  cCtx.putImageData(cImg, 0, 0);
  bCtx.putImageData(bImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  eCtx.putImageData(eImg, 0, 0);
  painted.set(look, { colorCanvas, bumpCanvas, roughCanvas, emissiveCanvas });
  return painted.get(look);
}

function buildPbrTextures(THREE, palette) {
  const { colorCanvas, bumpCanvas, roughCanvas, emissiveCanvas } = paintLeather(palette);
  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;

  for (const t of [map, bumpMap, roughnessMap, emissiveMap]) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.needsUpdate = true;
  }
  return { map, bumpMap, roughnessMap, emissiveMap };
}

function createThreeWidget(host, THREE) {
  const canvas = document.createElement("canvas");
  canvas.className = "ck-ball3d-canvas";
  canvas.setAttribute("aria-hidden", "true");
  host.replaceChildren(canvas);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  } catch (_) {
    return null;
  }

  const isClassic = host.dataset.ballStyle === "classic";
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = isClassic ? 1.24 : 1.38;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
  camera.position.set(0, 0.08, isClassic ? 3.45 : 3.58);

  const pal0 = paletteFor(host);
  const ambient = new THREE.AmbientLight(isClassic ? 0xfff0d8 : 0xe4ecfa, isClassic ? 1.05 : 1.08);
  scene.add(ambient);

  const keyLight = new THREE.DirectionalLight(pal0.gold, isClassic ? 2.5 : 2.9);
  keyLight.position.set(-2.3, 3.1, 3.6);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(pal0.accent, isClassic ? 7.5 : 13.5, 11);
  rimLight.position.set(2.1, -0.7, 2.0);
  scene.add(rimLight);

  const topCrownLight = new THREE.PointLight(0xffe184, isClassic ? 7.5 : 8.5, 9);
  topCrownLight.position.set(0.2, 2.4, 1.9);
  scene.add(topCrownLight);

  const pivot = new THREE.Group();
  const spinDir = Number(host.dataset.ballDir) || 1;
  const baseSpeed = Number(host.dataset.ballSpeed) || (isClassic ? 0.92 : 1.18);
  pivot.rotation.z = isClassic ? 0.2 * spinDir : 0.24;
  pivot.rotation.x = isClassic ? 0.14 : 0.18;
  scene.add(pivot);

  const geo = new THREE.SphereGeometry(1, 40, 32);
  let themeKey = isClassic ? "classic:" + (host.dataset.ballAccent || "green") : getTheme();
  let textures = buildPbrTextures(THREE, pal0);
  const mat = new THREE.MeshStandardMaterial({
    map: textures.map,
    bumpMap: textures.bumpMap,
    bumpScale: isClassic ? 0.042 : 0.038,
    roughnessMap: textures.roughnessMap,
    roughness: isClassic ? 0.68 : 0.72,
    metalness: isClassic ? 0.12 : 0.24,
    emissive: new THREE.Color(isClassic ? 0x5c1e00 : 0xffffff),
    emissiveMap: isClassic ? null : textures.emissiveMap,
    emissiveIntensity: isClassic ? 0.18 : 1.35,
  });
  const ball = new THREE.Mesh(geo, mat);
  pivot.add(ball);

  let ring = null;
  let ringGeo = null;
  let ringMat = null;
  if (!isClassic) {
    ringGeo = new THREE.TorusGeometry(1.16, 0.022, 10, 48);
    ringMat = new THREE.MeshBasicMaterial({
      color: pal0.accent,
      transparent: true,
      opacity: 0.62,
    });
    ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI * 0.44;
    ring.rotation.y = 0.22;
    scene.add(ring);
  }

  function applyTheme() {
    if (isClassic) return;
    const nextKey = getTheme();
    if (nextKey === themeKey) return;
    themeKey = nextKey;
    const pal = paletteFor(host);
    const nextTex = buildPbrTextures(THREE, pal);
    const oldTex = textures;
    textures = nextTex;
    mat.map = nextTex.map;
    mat.bumpMap = nextTex.bumpMap;
    mat.roughnessMap = nextTex.roughnessMap;
    mat.emissiveMap = nextTex.emissiveMap;
    mat.needsUpdate = true;
    rimLight.color.setHex(pal.accent);
    if (ringMat) ringMat.color.setHex(pal.accent);
    keyLight.color.setHex(pal.gold);
    for (const k of Object.keys(oldTex)) oldTex[k].dispose();
  }

  let size = 0;
  function syncSize() {
    const next = sizeOf(host);
    if (next !== size) {
      size = next;
      renderer.setSize(size, size, false);
    }
  }

  let spinBoost = 0;
  const boost = (amt = 4.4) => { spinBoost = Math.min(20, spinBoost + amt); };
  const burst = () => { spinBoost = Math.max(spinBoost, 16.5); };
  host.addEventListener("pointerenter", () => boost(4.4), { passive: true });
  host.addEventListener("click", () => boost(4.4), { passive: true });
  host._ckBallBoost = boost;
  host._ckBallBurst = burst;

  const renderFrame = (dt, elapsed) => {
    syncSize();
    if (!reducedMotion()) {
      ball.rotation.y += (baseSpeed + spinBoost) * spinDir * dt;
      ball.rotation.x = Math.sin(elapsed * 0.85) * 0.14 + Math.min(0.45, spinBoost * 0.025);
      pivot.position.y = Math.sin(elapsed * 2.0) * (isClassic ? 0.03 : 0.045);
      if (ring) ring.rotation.z -= (0.52 + spinBoost * 0.28) * dt;
      spinBoost = Math.max(0, spinBoost - dt * (spinBoost > 8 ? 6.5 : 3.2));
    } else {
      ball.rotation.y = 0.65;
    }
    renderer.render(scene, camera);
  };

  host.dataset.ckBall3dEngine = "three";
  syncSize();
  renderer.render(scene, camera);

  return {
    host,
    applyTheme,
    renderFrame,
    boost,
    dispose() {
      geo.dispose();
      if (ringGeo) ringGeo.dispose();
      mat.dispose();
      if (ringMat) ringMat.dispose();
      for (const k of Object.keys(textures)) textures[k].dispose();
      renderer.dispose();
    },
  };
}

// 3D-projected Canvas 2D fallback so the spinning basketball renders cleanly even if WebGL/CDN is offline.
function createCanvas2dWidget(host) {
  const canvas = document.createElement("canvas");
  canvas.className = "ck-ball3d-canvas";
  canvas.setAttribute("aria-hidden", "true");
  host.replaceChildren(canvas);
  const ctx = canvas.getContext("2d");
  const isClassic = host.dataset.ballStyle === "classic";
  const spinDir = Number(host.dataset.ballDir) || 1;
  const baseSpeed = Number(host.dataset.ballSpeed) || (isClassic ? 0.92 : 1.18);
  let pal = paletteFor(host);
  let angle = isClassic ? 0.4 * spinDir : 0.55;
  let spinBoost = 0;

  const boost = (amt = 4.4) => { spinBoost = Math.min(20, spinBoost + amt); };
  const burst = () => { spinBoost = Math.max(spinBoost, 16.5); };
  host.addEventListener("pointerenter", () => boost(4.4), { passive: true });
  host.addEventListener("click", () => boost(4.4), { passive: true });
  host._ckBallBoost = boost;
  host._ckBallBurst = burst;

  function project(x, y, z, r, cx, cy) {
    const cosA = Math.cos(angle), sinA = Math.sin(angle);
    const rx = x * cosA + z * sinA;
    const rz = -x * sinA + z * cosA;
    const tilt = 0.22;
    const ry = y * Math.cos(tilt) - rz * Math.sin(tilt);
    const fz = y * Math.sin(tilt) + rz * Math.cos(tilt);
    return { x: cx + rx * r, y: cy - ry * r, z: fz };
  }

  function drawCurve(pts, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.beginPath();
    let drawing = false;
    for (const p of pts) {
      if (p.z >= -0.05) {
        if (!drawing) { ctx.moveTo(p.x, p.y); drawing = true; }
        else ctx.lineTo(p.x, p.y);
      } else {
        drawing = false;
      }
    }
    ctx.stroke();
  }

  function renderFrame(dt) {
    const cssSize = sizeOf(host);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const px = cssSize * dpr;
    if (canvas.width !== px || canvas.height !== px) {
      canvas.width = px;
      canvas.height = px;
    }
    if (!reducedMotion()) {
      angle += (baseSpeed + spinBoost) * spinDir * dt;
      spinBoost = Math.max(0, spinBoost - dt * 3.2);
    }

    ctx.clearRect(0, 0, px, px);
    const cx = px / 2, cy = px / 2, r = px * (isClassic ? 0.47 : 0.42);

    if (!isClassic) {
      const aura = ctx.createRadialGradient(cx, cy, r * 0.62, cx, cy, r * 1.18);
      aura.addColorStop(0, pal.rimHex);
      aura.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.18, 0, Math.PI * 2);
      ctx.fill();
    }

    const sphere = ctx.createRadialGradient(cx - r * 0.34, cy - r * 0.36, r * 0.06, cx, cy, r);
    sphere.addColorStop(0, pal.baseHi);
    sphere.addColorStop(0.38, pal.baseMid);
    sphere.addColorStop(0.82, pal.baseDark);
    sphere.addColorStop(1, isClassic ? "#4c1a03" : "#0b0c10");
    ctx.fillStyle = sphere;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();

    // Subtle leather texture stipple
    ctx.fillStyle = isClassic ? "rgba(255,220,160,0.12)" : "rgba(255,255,255,0.08)";
    for (let i = 0; i < 42; i++) {
      const a = i * 2.39996 + angle * 0.6;
      const rr = Math.sqrt((i + 0.5) / 42) * r * 0.88;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, Math.max(0.8, px * 0.012), 0, Math.PI * 2);
      ctx.fill();
    }

    const steps = 48;
    const eq = [], mer = [], ribL = [], ribR = [];
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      eq.push(project(Math.cos(a), 0, Math.sin(a), r, cx, cy));
      mer.push(project(Math.cos(a), Math.sin(a), 0, r, cx, cy));
      const rx = 0.62 + 0.16 * Math.cos(2 * a);
      const rad = Math.sqrt(Math.max(0, 1 - rx * rx));
      ribR.push(project(rx, Math.sin(a) * rad, Math.cos(a) * rad, r, cx, cy));
      ribL.push(project(-rx, Math.sin(a) * rad, Math.cos(a) * rad, r, cx, cy));
    }
    for (const curve of [eq, mer, ribL, ribR]) {
      drawCurve(curve, isClassic ? "#240e02" : "#07080b", Math.max(2, px * 0.055));
      if (!isClassic) drawCurve(curve, pal.accentHex, Math.max(1.1, px * 0.024));
    }

    const spec = ctx.createRadialGradient(cx - r * 0.32, cy - r * 0.36, 0, cx - r * 0.32, cy - r * 0.36, r * 0.58);
    spec.addColorStop(0, isClassic ? "rgba(255,244,210,0.44)" : "rgba(255,232,162,0.38)");
    spec.addColorStop(1, "rgba(255,232,162,0)");
    ctx.fillStyle = spec;
    ctx.fillRect(0, 0, px, px);
    ctx.restore();

    ctx.strokeStyle = isClassic ? "rgba(255,214,130,0.45)" : pal.rimHex;
    ctx.lineWidth = Math.max(1.2, px * 0.024);
    ctx.beginPath();
    ctx.arc(cx, cy, r - 0.6, 0, Math.PI * 2);
    ctx.stroke();
  }

  host.dataset.ckBall3dEngine = "canvas2d";
  renderFrame(0);
  return {
    host,
    applyTheme() { if (!isClassic) { pal = paletteFor(host); renderFrame(0); } },
    renderFrame,
    boost,
    dispose() {},
  };
}

const widgets = new Map();
let rafId = 0;
let waitId = 0;
let lastTime = 0;
let startTime = 0;

function isHostVisible(host, now) {
  const spot = spots.get(host);
  if (!spot?.near) return false;
  const drawer = host.closest("[data-ck-nav-drawer]");
  if (drawer && !drawer.classList.contains("is-open")) return false;
  if (now - spot.looked > 500) {
    spot.looked = now;
    const style = getComputedStyle(host);
    spot.hidden = style.display === "none" || style.visibility === "hidden";
  }
  if (spot.hidden) return false;
  spot.show();
  return true;
}

function drop(host, widget) {
  widget.dispose();
  widgets.delete(host);
  unwatch(host);
}

function tick(now) {
  rafId = 0;
  if (document.hidden) return;
  if (!startTime) startTime = now;
  const dt = lastTime ? Math.min(pageIsUp ? 0.05 : 0.12, (now - lastTime) / 1000) : 1 / 60;
  lastTime = now;
  const elapsed = (now - startTime) / 1000;

  let anyActive = false;
  for (const [host, widget] of [...widgets.entries()]) {
    if (!host.isConnected) {
      drop(host, widget);
      continue;
    }
    if (isHostVisible(host, now)) {
      widget.renderFrame(dt, elapsed);
      anyActive = true;
    }
  }
  if (!widgets.size || reducedMotion()) return;
  // Full speed only while a ball can be seen and the page is up. Otherwise look again in a moment.
  if (anyActive && pageIsUp) rafId = requestAnimationFrame(tick);
  else waitId = setTimeout(() => { waitId = 0; if (!anyActive) lastTime = 0; if (!rafId) rafId = requestAnimationFrame(tick); }, anyActive ? 80 : 250);
}

function ensureLoop() {
  if (rafId || document.hidden || !widgets.size) return;
  if (waitId) {
    if (!pageIsUp) return;
    clearTimeout(waitId);
    waitId = 0;
  }
  lastTime = 0;
  rafId = requestAnimationFrame(tick);
}

async function mountHost(host) {
  if (!host || host.dataset.ckBall3dReady === "1") return;
  host.dataset.ckBall3dReady = "1";
  // Paint an instant 3D-projected Canvas basketball immediately so there is never a dark-circle flash while Three.js loads.
  const spot = watch(host);
  widgets.set(host, createCanvas2dWidget(host));
  ensureLoop();
  await pageUp;
  await spot.seen;
  const THREE = await loadThree();
  if (!host.isConnected || !THREE) return;
  const threeWidget = createThreeWidget(host, THREE);
  if (threeWidget) {
    widgets.set(host, threeWidget);
    ensureLoop();
  }
}

function decorateProfileChips() {
  document.querySelectorAll("[data-profile-chip] [data-profile-dp]").forEach((dp) => {
    dp.classList.add("is-ball3d");
    if (dp.querySelector("[data-ck-ball3d='profile']")) return;
    dp.innerHTML = '<span class="ck-nav-ball3d ck-profile-ball3d" data-ck-ball3d="profile" data-ball-style="classic" data-ball-speed="1.35" aria-hidden="true"></span>';
  });
}

function decorateBetSlipTitle() {
  document.querySelectorAll(".cks-slip-drawer .cks-slip-title").forEach((title) => {
    if (title.querySelector("[data-ck-ball3d='slip']")) return;
    const orb = document.createElement("span");
    orb.className = "ck-nav-ball3d ck-slip-ball3d";
    orb.setAttribute("data-ck-ball3d", "slip");
    orb.setAttribute("data-ball-style", "classic");
    orb.setAttribute("data-ball-speed", "1.35");
    orb.setAttribute("aria-hidden", "true");
    title.prepend(orb);
  });
}

function mountAll() {
  decorateProfileChips();
  decorateBetSlipTitle();
  for (const [host, widget] of [...widgets.entries()]) {
    if (!host.isConnected) drop(host, widget);
  }
  document.querySelectorAll("[data-ck-ball3d]").forEach((host) => {
    mountHost(host);
  });
  ensureLoop();
}

function boostInside(root) {
  if (!root) return;
  root.querySelectorAll("[data-ck-ball3d]").forEach((host) => {
    host._ckBallBoost?.();
  });
}

function spinBurst(root) {
  if (!root) return;
  if (root.matches?.("[data-ck-ball3d]")) {
    root._ckBallBurst?.();
    return;
  }
  root.querySelectorAll("[data-ck-ball3d]").forEach((host) => {
    host._ckBallBurst?.();
  });
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) ensureLoop();
});

new MutationObserver(() => {
  for (const widget of widgets.values()) widget.applyTheme();
  mountAll();
}).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-ck-page-look", "data-ck-ui-theme", "class"],
});

let domTimer = 0;
if (document.body) {
  new MutationObserver((records) => {
    if (domTimer || !records.some((r) => [...r.addedNodes].some((n) => n.nodeType === 1))) return;
    domTimer = setTimeout(() => { domTimer = 0; mountAll(); }, 120);
  }).observe(document.body, { childList: true, subtree: true });
}

window.CKNavBall3D = { mountAll, boostInside, spinBurst };

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", mountAll, { once: true });
} else {
  mountAll();
}
