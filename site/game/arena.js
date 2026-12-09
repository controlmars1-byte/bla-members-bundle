// LOLNBA — Streetball City arena + obstacle meshes. Rendering only: positions come
// from shared/course.js obstacleState(def, raceTime) each frame.

import * as THREE from "three";
import { PURPLE_PAD_Z, PURPLE_PAD_RADIUS } from "./shared/purple-bank.js";
import { HALF_COURT_PLATFORM_ID, makeShotClockHalfCourt, usesHalfCourtArt } from "./graphics/shot-clock-half-court.js";
import { hoopFlameGeometry, hoopFlameTime, makeHoopFlameMaterial } from "./graphics/hoop-fire.js";
import { lavaTileGeometry, tileFlameGeometry } from "./graphics/lava-tiles.js";
import { SIM } from "./shared/constants.js";
import { COURSE, FINISH_Z, HALFWAY_CHECKPOINT, obstacleState } from "./shared/course.js";
import { NIGHT, coursePaint, heatRimGeometry, paintGeometry } from "./graphics/night-court-art.js";

const M = {
  court: new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.12 }),
  paint: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  hotRim: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.44, metalness: 0.14, emissive: "#cc3e17", emissiveIntensity: 0.24 }),
  wall: new THREE.MeshStandardMaterial({ color: "#27354e", roughness: 0.95 }),
  building: new THREE.MeshStandardMaterial({ color: "#202c42", roughness: 1 }),
  window: new THREE.MeshStandardMaterial({ color: "#caaa72", emissive: "#c19657", emissiveIntensity: 0.18 }),
  ball: new THREE.MeshStandardMaterial({ roughness: 0.72 }),
  ballLine: new THREE.MeshStandardMaterial({ color: NIGHT.seams, roughness: 0.8 }),
  hoop: new THREE.MeshStandardMaterial({ color: "#ff6a2a", roughness: 0.4, metalness: 0.3 }),
  tile: new THREE.MeshStandardMaterial({ color: "#58778d", roughness: 0.8 }),
  tileWarn: new THREE.MeshStandardMaterial({ color: "#ffbd56", emissive: "#ff7a00", emissiveIntensity: 0.55 }),
  pad: new THREE.MeshStandardMaterial({ color: NIGHT.cyan, emissive: "#19a8cb", emissiveIntensity: 0.55 }),
  net: new THREE.MeshStandardMaterial({ color: "#f4f6fb", roughness: 0.9, transparent: true, opacity: 0.85 }),
  rope: new THREE.MeshStandardMaterial({ color: "#8a7a5a", roughness: 1 }),
  board: new THREE.MeshStandardMaterial({ color: "#f3f6ff", roughness: 0.5 }),
  boardTrim: new THREE.MeshStandardMaterial({ color: "#ff3b3b" }),
  cannon: new THREE.MeshStandardMaterial({ color: "#2b2f3a", roughness: 0.5, metalness: 0.5 }),
  sneaker: new THREE.MeshStandardMaterial({ color: "#ff3d7f", roughness: 0.6 }),
  halfCourtBridge: new THREE.MeshBasicMaterial({ color: "#294554", toneMapped: false }),
  platform: new THREE.MeshStandardMaterial({ color: "#ae8d55", roughness: 0.7 }),
  platformWarn: new THREE.MeshStandardMaterial({ color: "#ff5252", emissive: "#ff2020", emissiveIntensity: 0.7 }),
  clock: new THREE.MeshStandardMaterial({ color: "#0b0f1a", emissive: "#ff3b3b", emissiveIntensity: 1 }),
  checkpointRibbon: new THREE.MeshStandardMaterial({ color: "#ed213c", emissive: "#be112a", emissiveIntensity: 0.35 }),
  finishRibbon: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8 }),
  void: new THREE.MeshBasicMaterial({ color: "#050a15" }),
};

const tileFlame = {
  geometry: tileFlameGeometry(),
  material: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }),
};

export class Arena {
  constructor(scene) {
    this.scene = scene;
    this.dynamic = []; // { def, update(state) }
    this.obstacleGroups = [];
    this.buildStatic();
    this.buildObstacles();
  }

  buildStatic() {
    const s = this.scene;
    const W = SIM.laneHalfWidth * 2 + 2;
    const L = FINISH_Z + 40;

    // Court floor in segments (gaps for spring-pad hole, tile zone and shot-clock zone handled by their own meshes)
    const segments = [];
    let z0 = -20;
    for (const def of COURSE) {
      if (def.type === "spring-pads") { segments.push([z0, def.z + def.gapZ]); z0 = def.z + def.gapZ + def.gapLength; }
      if (def.type === "disappearing-tiles") { segments.push([z0, def.z]); z0 = def.z + def.rows * def.tileSize; }
      if (def.type === "shot-clock-platform") { segments.push([z0, def.z]); z0 = def.z + def.length; }
    }
    segments.push([z0, L]);
    // Subtle longitudinal floor planks, all in one instanced batch. They stop at every timed floor and gap.
    const floorGeo = new THREE.BoxGeometry(1, 0.5, 1);
    const strips = [
      [-0.5, -0.39, NIGHT.foundation], [-0.39, -0.26, NIGHT.lane],
      [-0.26, 0.26, NIGHT.deck], [0.26, 0.39, NIGHT.lane], [0.39, 0.5, NIGHT.foundation],
    ];
    const floors = new THREE.InstancedMesh(floorGeo, M.court, segments.length * strips.length);
    floors.name = "Night court deck";
    const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), tint = new THREE.Color();
    segments.forEach(([a, b], i) => {
      strips.forEach(([x0, x1, color], j) => {
        const index = i * strips.length + j;
        m4.compose(new THREE.Vector3(W * (x0 + x1) / 2, -0.25, (a + b) / 2), q0,
          new THREE.Vector3(W * (x1 - x0), 1, Math.max(0.01, b - a)));
        floors.setMatrixAt(index, m4);
        floors.setColorAt(index, tint.set(color));
      });
    });
    s.add(floors);

    // Void floor far below (so falling looks like falling)
    const voidPlane = new THREE.Mesh(new THREE.PlaneGeometry(400, L + 240), M.void);
    voidPlane.rotation.x = -Math.PI / 2; voidPlane.position.set(0, -40, L / 2); s.add(voidPlane);

    const paint = new THREE.Mesh(paintGeometry(THREE, coursePaint(segments, {
      halfWidth: SIM.laneHalfWidth,
      warmUp: COURSE.find((def) => def.type === "rolling-balls"),
      spring: COURSE.find((def) => def.type === "spring-pads"),
      finishZ: FINISH_Z, checkpointZ: HALFWAY_CHECKPOINT.ribbonZ,
    })), M.paint);
    paint.name = "Gold crown and cyan course cues";
    s.add(paint);

    // Side walls (low rails)
    const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.9, 1), M.wall, 2);
    for (let i = 0; i < 2; i++) { m4.compose(new THREE.Vector3((i ? 1 : -1) * (SIM.laneHalfWidth + 1.2), 0.45, L / 2 - 10), new THREE.Quaternion(), new THREE.Vector3(1, 1, L + 20)); rails.setMatrixAt(i, m4); }
    s.add(rails);

    // Skyline: instanced buildings on both sides, deterministic layout
    const bCount = Math.ceil(L / 24) * 2;
    const buildings = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.building, bCount);
    const windows = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.5, 0.1), M.window, bCount * 6);
    let wi = 0;
    for (let i = 0; i < bCount; i++) {
      const side = i % 2 ? 1 : -1;
      const z = -20 + (i >> 1) * ((L + 30) / (bCount / 2));
      const h = 10 + ((i * 37) % 23);
      const w = 8 + ((i * 11) % 7);
      const x = side * (SIM.laneHalfWidth + 12 + ((i * 5) % 9));
      m4.compose(new THREE.Vector3(x, h / 2, z), new THREE.Quaternion(), new THREE.Vector3(w, h, w));
      buildings.setMatrixAt(i, m4);
      buildings.setColorAt(i, tint.set(["#a2acc8", "#d8deed", "#93aad0", "#c7d6f1"][i % 4]));
      for (let k = 0; k < 6; k++) {
        const wy = 2 + ((k * 7 + i) % Math.max(1, Math.floor(h - 3)));
        const wz = z + ((k * 3 + i) % Math.max(1, Math.floor(w - 1))) - w / 2 + 0.5;
        m4.compose(new THREE.Vector3(x - side * (w / 2 + 0.06), wy, wz), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1));
        windows.setMatrixAt(wi, m4);
        windows.setColorAt(wi++, tint.set((i + k) % 5 === 0 ? "#778caa" : "#d3bf9b"));
      }
    }
    s.add(buildings); s.add(windows);


    // Full-width red ribbon, visually separate from the finish. No physics collider.
    const checkpoint = new THREE.Group();
    checkpoint.name = "Halfway checkpoint";
    checkpoint.position.z = HALFWAY_CHECKPOINT.ribbonZ;
    const poleGeometry = new THREE.BoxGeometry(0.15, 2.6, 0.15);
    for (const side of [-1, 1]) {
      const pole = new THREE.Mesh(poleGeometry, M.wall);
      pole.position.set(side * W / 2, 1.3, 0);
      checkpoint.add(pole);
    }
    const ribbonGeometry = new THREE.BoxGeometry(W / 2, 0.27, 0.08);
    this.checkpointRibbons = [-1, 1].map((side) => {
      const mesh = new THREE.Mesh(ribbonGeometry, M.checkpointRibbon);
      mesh.name = side < 0 ? "Checkpoint ribbon left" : "Checkpoint ribbon right";
      mesh.position.set(side * W / 4, 1.65, 0);
      checkpoint.add(mesh);
      return { side, mesh, homeX: side * W / 4 };
    });
    s.add(checkpoint);

    // High-contrast grey/white checker strip on the court and overhead ribbon.
    const columns = 14, rows = 2, cellWidth = W / columns;
    const light = new THREE.Color("#f4f7ff"), dark = new THREE.Color("#626775");
    const finish = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), M.finishRibbon, columns * rows * 2);
    finish.name = "Checkered finish ribbon";
    for (let row = 0; row < rows; row++) for (let col = 0; col < columns; col++) {
      const i = row * columns + col, x = -W / 2 + (col + 0.5) * cellWidth;
      const color = (row + col) % 2 ? dark : light;
      m4.compose(new THREE.Vector3(x, 0.03, FINISH_Z + (row - 0.5) * 0.6), new THREE.Quaternion(), new THREE.Vector3(cellWidth, 0.05, 0.6));
      finish.setMatrixAt(i, m4); finish.setColorAt(i, color);
      m4.compose(new THREE.Vector3(x, 4.5 + row * 0.24, FINISH_Z), new THREE.Quaternion(), new THREE.Vector3(cellWidth, 0.24, 0.08));
      finish.setMatrixAt(i + columns * rows, m4); finish.setColorAt(i + columns * rows, color);
    }
    s.add(finish);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(SIM.laneHalfWidth + 0.5, 0.35, 8, 24, Math.PI), M.hoop);
    arch.position.set(0, 0.2, FINISH_Z); s.add(arch);
  }

  buildObstacles() {
    const root = this.scene;
    for (const def of COURSE) {
      const group = new THREE.Group(); root.add(group);
      this.obstacleGroups.push({ def, group });
      this.scene = group;
      switch (def.type) {
        case "rolling-balls": this.addRollingBalls(def); break;
        case "rotating-hoops": this.addHoops(def); break;
        case "disappearing-tiles": this.addTiles(def); break;
        case "spring-pads": this.addPads(def); break;
        case "swinging-nets": this.addNets(def); break;
        case "moving-backboard": this.addBackboard(def); break;
        case "sneaker-cannon": this.addCannons(def); break;
        case "shot-clock-platform": this.addPlatform(def); break;
      }
    }
    this.scene = root;
  }

  addRollingBalls(def) {
    const n = def.balls.length;
    const balls = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), M.ball, n);
    const seams = new THREE.InstancedMesh(new THREE.TorusGeometry(1.0, 0.052, 4, 20), M.ballLine, n * 2);
    balls.name = "Warm-up basketball shells";
    seams.name = "Warm-up basketball seams";
    const tint = new THREE.Color();
    for (let i = 0; i < n; i++) balls.setColorAt(i, tint.set(NIGHT.ballShells[i % NIGHT.ballShells.length]));
    this.scene.add(balls, seams);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    this.dynamic.push({ def, update: (st) => {
      st.balls.forEach((b, i) => {
        e.set(0, 0, -b.spin * Math.sign(b.x - (def.balls[i].x0)) || 0); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(b.radius, b.radius, b.radius));
        balls.setMatrixAt(i, m4);
        seams.setMatrixAt(i * 2, m4);
        e.set(Math.PI / 2, b.spin, 0); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(b.radius, b.radius, b.radius));
        seams.setMatrixAt(i * 2 + 1, m4);
      });
      balls.instanceMatrix.needsUpdate = true; seams.instanceMatrix.needsUpdate = true;
    } });
  }

  addHoops(def) {
    const n = def.hoops.length;
    const rings = new THREE.InstancedMesh(heatRimGeometry(THREE), M.hotRim, n);
    rings.name = "Hot-arc rotating hoops";
    const reducedMotion = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)");
    const time = { value: hoopFlameTime(0, reducedMotion?.matches) };
    const flames = new THREE.InstancedMesh(hoopFlameGeometry(THREE), makeHoopFlameMaterial(THREE, time), n);
    flames.name = "Decorative rotating hoop flames";
    const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.15, 1, 8), M.cannon, n);
    this.scene.add(rings, posts, flames);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    def.hoops.forEach((h, i) => {
      m4.compose(new THREE.Vector3(h.xCenter, 1.3, def.z + h.zOff), new THREE.Quaternion(), new THREE.Vector3(1, 2.6, 1));
      posts.setMatrixAt(i, m4);
    });
    this.dynamic.push({ def, update: (st, raceTime) => {
      time.value = hoopFlameTime(raceTime, reducedMotion?.matches);
      st.hoops.forEach((h, i) => {
        e.set(0, h.angle, 0); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(h.x, h.y, h.z), q, new THREE.Vector3(h.radius, h.radius, h.radius));
        rings.setMatrixAt(i, m4);
        flames.setMatrixAt(i, m4);
      });
      rings.instanceMatrix.needsUpdate = true; flames.instanceMatrix.needsUpdate = true;
    } });
  }

  addTiles(def) {
    const n = def.cols * def.rows;
    const centerWidth = def.centerSafeWidth ?? 0;
    const tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.4, 1), M.tile, n + (centerWidth ? 1 : 0));
    const warns = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.4, 1), M.tileWarn, n);
    const tint = new THREE.Color();
    for (let i = 0; i < n; i++) tiles.setColorAt(i, tint.set(i % def.cols === 0 ? "#84ffce" : "#ffffff"));
    tiles.name = "Disappearing tile floor";
    const flame = new THREE.InstancedMesh(tileFlame.geometry, tileFlame.material, n);
    flame.name = "Visual-only tile flames";
    flame.count = 0;
    flame.frustumCulled = false; // existing obstacle-group distance culling remains active
    flame.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const noMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const pose = new THREE.Vector3(), size = new THREE.Vector3(), rotation = new THREE.Quaternion();
    this.scene.add(tiles, warns, flame);
    const m4 = new THREE.Matrix4(), hide = new THREE.Matrix4().makeScale(0, 0, 0);
    if (centerWidth) {
      tiles.setColorAt(n, tint.set("#84ffce"));
      tiles.setMatrixAt(n, m4.makeScale(centerWidth, 1, def.rows * def.tileSize)
        .setPosition(0, -0.2, def.z + def.rows * def.tileSize / 2));
    }
    const lava = obstacleState(def, 0).tiles.filter((t) => t.lava);
    if (lava.length) {
      // One opaque art batch: two exact footprint slabs and a short visual advance
      // warning stripe on the safe approach. The stripe is never collision geometry.
      const glow = new THREE.InstancedMesh(lavaTileGeometry(),
        new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), lava.length + 1);
      glow.name = "Left lava tiles and approach warning";
      const q = new THREE.Quaternion();
      const set = (i, x, z, w, d) => {
        m4.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(w, 1, d));
        glow.setMatrixAt(i, m4);
      };
      lava.forEach((t, i) => set(i, t.x, t.z, t.size, t.size));
      set(lava.length, lava[0].x, def.z - 1.15, def.tileSize - 0.12, 0.28);
      this.scene.add(glow);
    }
    this.dynamic.push({ def, update: (st, tSeconds) => {
      flame.count = 0;
      const time = noMotion.matches ? 0 : tSeconds;
      st.tiles.forEach((t, i) => {
        // The first crossing's solid strip is centered on the tile seam.
        // Trim the adjacent visual slabs so no flashing tile overlays the lane.
        let x = t.x, width = t.size;
        if (centerWidth && Math.abs(x) < (t.size + centerWidth) / 2) {
          const trim = (t.size + centerWidth) / 2 - Math.abs(x);
          x += Math.sign(x) * trim / 2;
          width -= trim;
        }
        if (!t.visible || t.lava) {
          tiles.setMatrixAt(i, hide); warns.setMatrixAt(i, hide);
          const height = (t.lava ? 1.75 : 1.1) + 0.19 * Math.sin(time * 5.4 + i * 2.39);
          pose.set(x, t.lava ? 0.012 : -0.34, t.z);
          size.set(width * 0.76, height, t.size * 0.48);
          flame.setMatrixAt(flame.count++, m4.compose(pose, rotation, size));
          return;
        }
        m4.compose(pose.set(x, -0.2, t.z), rotation, size.set(width * 0.94, 1, t.size * 0.94));
        if (t.warn) { warns.setMatrixAt(i, m4); tiles.setMatrixAt(i, hide); } else { tiles.setMatrixAt(i, m4); warns.setMatrixAt(i, hide); }
      });
      tiles.instanceMatrix.needsUpdate = true; warns.instanceMatrix.needsUpdate = true;
      flame.instanceMatrix.clearUpdateRanges();
      if (flame.count) {
        flame.instanceMatrix.addUpdateRange(0, flame.count * 16);
        flame.instanceMatrix.needsUpdate = true;
      }
    } });
  }

  addPads(def) {
    const n = def.pads.length;
    const pads = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 0.3, 20), new THREE.MeshBasicMaterial({ toneMapped: false }), n);
    pads.name = "Spring Dunk Pads";
    this.scene.add(pads);
    const colors = { blue: new THREE.Color("#70e8ff"), red: new THREE.Color("#ff454d"), green: new THREE.Color("#62ff92") };
    const m4 = new THREE.Matrix4();
    this.dynamic.push({ def, update: (st) => {
      st.pads.forEach((p, i) => {
        m4.compose(new THREE.Vector3(p.x, 0.15 + p.bounce * 0.12, p.z), new THREE.Quaternion(), new THREE.Vector3(p.radius, 1 + p.bounce * 0.5, p.radius));
        pads.setMatrixAt(i, m4);
        pads.setColorAt(i, colors[p.role]);
      });
      pads.instanceMatrix.needsUpdate = true;
      pads.instanceColor.needsUpdate = true;
    } });
  }

  addNets(def) {
    const n = def.nets.length;
    const ropes = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 6), M.rope, n);
    const nets = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 3.2, 10, 1, true), M.net, n);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(SIM.laneHalfWidth * 2 + 3, 0.4, def.length + 2), M.cannon);
    beam.position.set(0, def.nets[0].pivotY + 0.2, def.z + def.length / 2);
    this.scene.add(ropes, nets, beam);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    this.dynamic.push({ def, update: (st) => {
      st.nets.forEach((nt, i) => {
        e.set(0, 0, -nt.angle); q.setFromEuler(e);
        // rope from pivot to net centre
        const mx = nt.x / 2, my = (nt.pivotY + nt.y) / 2;
        m4.compose(new THREE.Vector3(mx, my, nt.z), q, new THREE.Vector3(1, nt.armLength, 1));
        ropes.setMatrixAt(i, m4);
        m4.compose(new THREE.Vector3(nt.x, nt.y, nt.z), q, new THREE.Vector3(nt.halfWidth, 1, nt.halfWidth));
        nets.setMatrixAt(i, m4);
      });
      ropes.instanceMatrix.needsUpdate = true; nets.instanceMatrix.needsUpdate = true;
    } });
  }

  addBackboard(def) {
    const board = new THREE.Group();
    const left = new THREE.Mesh(new THREE.BoxGeometry(1, def.height, 0.3), M.board);
    const right = left.clone();
    const trim = new THREE.Mesh(new THREE.BoxGeometry(def.halfWidth * 2, 0.2, 0.34), M.boardTrim); trim.position.y = def.height / 2;
    const w = def.halfWidth - def.gapHalf;
    left.scale.x = w; left.position.set(-(def.gapHalf + w / 2), def.height / 2, 0);
    right.scale.x = w; right.position.set(def.gapHalf + w / 2, def.height / 2, 0);
    board.add(left, right, trim);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(SIM.laneHalfWidth * 2 + 4, 0.25, 0.25), M.cannon); rail.position.set(0, def.height + 0.3, def.z + def.length / 2);
    this.scene.add(board, rail);
    this.dynamic.push({ def, update: (st) => { board.position.set(st.board.x, 0, st.board.z); } });
  }

  addCannons(def) {
    const n = def.cannons.length;
    const barrels = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.9, 1.1, 2.4, 12), M.cannon, n);
    const shots = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.7, 2.0), M.sneaker, n);
    this.scene.add(barrels, shots);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    const hide = new THREE.Matrix4().makeScale(0, 0, 0);
    def.cannons.forEach((c, i) => {
      e.set(0, 0, c.x < 0 ? -Math.PI / 2 : Math.PI / 2); q.setFromEuler(e);
      m4.compose(new THREE.Vector3(c.x, 1.0, def.z + c.zOff), q, new THREE.Vector3(1, 1, 1));
      barrels.setMatrixAt(i, m4);
    });
    this.dynamic.push({ def, update: (st) => {
      st.shots.forEach((sh, i) => {
        if (!sh.active) { shots.setMatrixAt(i, hide); return; }
        e.set(0, sh.dir > 0 ? Math.PI / 2 : -Math.PI / 2, Math.sin(sh.x * 2) * 0.3); q.setFromEuler(e);
        m4.compose(new THREE.Vector3(sh.x, sh.y, sh.z), q, new THREE.Vector3(1, 1, 1));
        shots.setMatrixAt(i, m4);
      });
      shots.instanceMatrix.needsUpdate = true;
    } });
  }

  addPlatform(def) {
    const plat = new THREE.Mesh(new THREE.BoxGeometry(def.platformHalf * 2, 0.5, def.length), M.platform);
    plat.position.set(0, -0.25, def.z + def.length / 2);
    const clock = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 0.3), M.clock);
    clock.position.set(0, 5.5, def.z + def.length + 2);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 5.5, 8), M.cannon);
    pole.position.set(0, 2.75, def.z + def.length + 2);
    const halfCourt = usesHalfCourtArt(def) ? makeShotClockHalfCourt(THREE, def, SIM.laneHalfWidth) : null;
    if (halfCourt && def.id === HALF_COURT_PLATFORM_ID) {
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(PURPLE_PAD_RADIUS, PURPLE_PAD_RADIUS, .073, 24),
        new THREE.MeshBasicMaterial({color:0xba75ff, toneMapped:false}));
      pad.name="Purple bank-shot launch pad";pad.position.set(0,.047,PURPLE_PAD_Z-def.z);
      const mark = new THREE.Mesh(new THREE.RingGeometry(.67,.77,24),new THREE.MeshBasicMaterial({color:0xf2dcff,side:THREE.DoubleSide,toneMapped:false}));
      mark.rotation.x=-Math.PI/2;mark.position.y=.041;pad.add(mark);
      halfCourt.floor.add(pad);
    }
    if (halfCourt) this.scene.add(plat, halfCourt.floor, halfCourt.fixed);
    else this.scene.add(plat, clock, pole);
    for (const side of [-1, 1]) {
      const width = SIM.laneHalfWidth + 1 - def.bridgeStart;
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(width, 0.5, def.length), halfCourt ? M.halfCourtBridge : M.court);
      bridge.position.set(side * (def.bridgeStart + width / 2), -0.25, def.z + def.length / 2);
      this.scene.add(bridge);
    }
    this.dynamic.push({ def, update: (st) => {
      const p = st.platform;
      plat.position.y = -0.25 + p.yOffset;
      plat.material = p.warning ? M.platformWarn : M.platform;
      if (halfCourt) halfCourt.update(p);
      else M.clock.emissiveIntensity = p.dropped ? 0.1 : p.warning ? 0.6 + 0.6 * Math.abs(Math.sin(performance.now() / 120)) : 1;
    } });
  }

  // Visual only: the shared simulation separately owns crossing and respawn state.
  presentCheckpoint(pose) {
    if (this.lastRibbonPose === pose) return;
    this.lastRibbonPose = pose;
    for (const { side, mesh, homeX } of this.checkpointRibbons) {
      mesh.visible = pose.visible;
      if (pose.visible) {
        mesh.position.set(homeX + side * pose.spread, 1.65 - pose.drop, pose.spread * 0.08);
        mesh.rotation.z = side * pose.tilt;
      }
    }
  }

  // Called once per rendered frame with the authoritative race time.
  update(raceTime, playerZ = 0, padSeed = null) {
    const nearby = (def) => def.z < playerZ + 260 && def.z + def.length > playerZ - 35;
    for (const { def, group } of this.obstacleGroups) group.visible = nearby(def);
    for (const d of this.dynamic) if (nearby(d.def)) d.update(obstacleState(d.def, raceTime, padSeed), raceTime);
  }
}
