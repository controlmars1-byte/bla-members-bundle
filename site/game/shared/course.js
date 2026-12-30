import { springPadRoles } from "./spring-pad-roles.js";
// LOLNBA — Streetball City course. SHARED by browser client and game-server.
// RULE: every obstacle's motion is a PURE FUNCTION of raceTime (seconds since the
// start gun). No Math.random, no Date.now, no DOM, no Three.js. The server imports
// this exact file in M2 and gets identical results.

import { SIM, PLAYER } from "./constants.js";
import { ROCKET_PLATFORM_ID, ROCKET_PLATFORM_Z, ROCKET_PLATFORM_LENGTH } from "./rocket-mode.js";

const BASKETBALL_OBSTACLES = Object.freeze([
  {
    id: "o1", type: "rolling-balls", label: "WARM-UP · TRY EITHER SIDELINE", z: 40, length: 26,
    safeEdge: 1.7, // Leave readable sideline routes in the opening hurdle.
    balls: [
      { x0: -6, dir: 1, speed: 4.4, radius: 1.3, zOff: 0, phase: 0.0 },
      { x0: 6, dir: -1, speed: 5.0, radius: 1.3, zOff: 8, phase: 0.7 },
      { x0: -6, dir: 1, speed: 6.0, radius: 1.1, zOff: 16, phase: 1.9 },
    ],
  },
  {
    id: "o2", type: "rotating-hoops", label: "ROTATING HOOPS", z: 86, length: 10,
    hoops: [
      { xCenter: -3, zOff: 0, radius: 2.3, angSpeed: 1.4, phase: 0 },
      { xCenter: 3, zOff: 6, radius: 2.3, angSpeed: -1.1, phase: 1.3 },
    ],
  },
  {
    id: "o3", type: "disappearing-tiles", label: "DISAPPEARING TILES · CROSS RIGHT", z: 112, length: 24,
    tileSize: 3, cols: 8, rows: 8, period: 2.6, visibleFraction: 0.62,
    stableRightApproach: true,
    lavaCells: Object.freeze([7, 15]), // first two rows at x=+10.5 (screen-left from the chase camera)
  },
  {
    id: "o4", type: "spring-pads", label: "SPRING DUNK PADS · RED TRAP · GREEN SHORTCUT", z: 150, length: 14,
    pads: [-8, -4, 4, 8].map(x => ({ x, zOff: 4.75, radius: 1.6, launch: 15 })).concat({ x: 0, zOff: 9, radius: 1.6, launch: 17 }),
    gapZ: 6, gapLength: 7,
  },
  {
    id: "o5", type: "swinging-nets", label: "SWINGING NETS", z: 182, length: 20,
    nets: [
      { zOff: 0, pivotY: 9, armLength: 6.5, amplitude: 1.05, period: 2.4, phase: 0.0, halfWidth: 1.4 },
      { zOff: 7, pivotY: 9, armLength: 6.5, amplitude: 1.05, period: 2.4, phase: 1.2, halfWidth: 1.4 },
      { zOff: 14, pivotY: 9, armLength: 6.5, amplitude: 1.05, period: 2.9, phase: 0.6, halfWidth: 1.4 },
    ],
  },
  {
    id: "o6", type: "moving-backboard", label: "MOVING BACKBOARD", z: 218, length: 10,
    halfWidth: 4.2, height: 3.4, period: 3.2, travel: 4.4, gapHalf: 1.9,
  },
  {
    id: "o7", type: "sneaker-cannon", label: "SNEAKER CANNON", z: 250, length: 34,
    cannons: [
      { x: -(SIM.laneHalfWidth + 1.5), zOff: 4, interval: 2.15, phase: 0.0, speed: 14, radius: 0.75 },
      { x: SIM.laneHalfWidth + 1.5, zOff: 14, interval: 2.35, phase: 0.8, speed: 13, radius: 0.75 },
      { x: -(SIM.laneHalfWidth + 1.5), zOff: 24, interval: 2.05, phase: 0.4, speed: 15, radius: 0.75 },
    ],
  },
  {
    id: "o8", type: "shot-clock-platform", label: "SHOT-CLOCK PLATFORM", z: 300, length: 30,
    platformHalf: 10.5, cycle: 24, warnAt: 5, dropFor: 3.5,
  },
]);

// Ten districts on one continuous court: no lap reset, no theme swaps mid-level.
export const DISTRICT_LENGTH = 384;
export const DISTRICT_NAMES = Object.freeze([
  "Warm-up Court", "Rim Row", "Sneaker Alley", "Glass District", "The Paint",
  "Half-Court Rise", "Net Yard", "Baseline Bend", "Full-Court Press", "King's Run",
]);
const patterns = [
  "01234567", "01537264", "60314257", "50231647", "13024657",
  "03256417", "40621357", "56024137", "67450312", "01425637",
];
const slots = [32, 74, 116, 158, 200, 242, 284, 326];
export const COURSE = Object.freeze(patterns.flatMap((pattern, district) =>
  Array.from(pattern, (index, slot) => {
    const original = BASKETBALL_OBSTACLES[Number(index)];
    const def = { ...original, id: `d${district + 1}-${original.id}`,
      z: district * DISTRICT_LENGTH + slots[slot] };
    if (district === 0 && def.type === "disappearing-tiles") {
      def.centerSafeWidth = def.tileSize;
      def.label = "DISAPPEARING TILES · CENTER OR RIGHT";
    }
    // Early warnings stay readable at the higher speed without accelerating the moving hazards.
    if (district && def.type === "rolling-balls") def.label = "ROLLING BASKETBALLS · SIDELINES OPEN";
    if (def.type === "shot-clock-platform") {
      // Rails visually fence off the outside edges; grounded racers can take a solid side route
      // rather than being forced to arrive at a specific cycle phase.
      def.platformHalf = 8.6;
      def.bridgeStart = 9.45;
      if (def.id === ROCKET_PLATFORM_ID) {
        def.z = ROCKET_PLATFORM_Z;
        def.length = ROCKET_PLATFORM_LENGTH;
        def.label = "ROCKET RAMP · SIDE BRIDGES OPEN";
      }
    }
    return Object.freeze(def);
  }),
));

export const ROCKET_PLATFORM = COURSE.find(o => o.id === ROCKET_PLATFORM_ID);
export const FINISH_Z = SIM.courseLength;
export const COURSE_RECORD_KEY = "lolnba.best.streetball-3840-spring-fast-v1";
export const START_SPAWN = Object.freeze({ x: 0, z: 0 });
export const HALFWAY_CHECKPOINT = Object.freeze({
  ribbonZ: FINISH_Z / 2,
  spawn: Object.freeze({ x: 0, z: FINISH_Z / 2 - 2 }),
});

// Conservative, time-independent check: reserve the whole hazard segment plus the physics
// sweep margin used by resolveObstacles. Ground that is safe only at some times is not a spawn.
export function isSafeRespawnPoint({ x, z }, obstacles = COURSE) {
  const margin = 6 + PLAYER.radius;
  return Number.isFinite(x) && Number.isFinite(z)
    && Math.abs(x) <= SIM.laneHalfWidth - PLAYER.radius
    && z >= 0 && z < FINISH_Z
    && obstacles.every((o) => Number.isFinite(o.z) && Number.isFinite(o.length) && o.length >= 0
      && (z < o.z - margin || z > o.z + o.length + margin));
}

// Invalid course edits should fail explicitly instead of stranding players on a timed floor.
if (!isSafeRespawnPoint(START_SPAWN)
  || !isSafeRespawnPoint(HALFWAY_CHECKPOINT.spawn)
  || !isSafeRespawnPoint({ x: 0, z: HALFWAY_CHECKPOINT.ribbonZ })) {
  throw new Error("LOLNBA: move the start/checkpoint away from course hazards");
}

// ---------- helpers ----------
export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const TAU = Math.PI * 2;

// Ping-pong between -range..+range at `speed` m/s starting from x0 heading dir.
function pingPong(x0, dir, speed, range, t) {
  const span = range * 2;
  const travelled = (x0 + range) + dir * speed * t;
  const m = ((travelled % (span * 2)) + span * 2) % (span * 2);
  return (m <= span ? m : span * 2 - m) - range;
}

// ---------- per-obstacle state (pure) ----------
// Returns the renderable/collidable state of one obstacle at raceTime.
function courtLiftOffset(def, remaining) {
  const ease = x => x*x*(3-2*x);
  const phase = Math.min((def.dropFor-remaining)/.65, remaining/.65, 1);
  return -8*ease(clamp(phase,0,1));
}

const COURT_LIFT_DEFS = COURSE.filter(d=>d.type==="shot-clock-platform"&&d.id!==ROCKET_PLATFORM_ID);
const NO_EVENTS = Object.freeze([]);
const BUCKET_SHIFT = 5, BUCKET_COUNT = ((FINISH_Z + 128) >> BUCKET_SHIFT) + 1;

function buildBuckets(defs, rangeOf) {
  const buckets = new Array(BUCKET_COUNT).fill(null);
  for (const def of defs) {
    const [z0, z1] = rangeOf(def);
    const b0 = Math.max(0, Math.floor(z0) >> BUCKET_SHIFT);
    const b1 = Math.min(BUCKET_COUNT - 1, Math.ceil(z1) >> BUCKET_SHIFT);
    for (let b = b0; b <= b1; b++) {
      if (!buckets[b]) buckets[b] = [def];
      else buckets[b].push(def);
    }
  }
  return buckets;
}

const COURSE_BUCKETS = buildBuckets(COURSE, (d) => [d.z - 6, d.z + d.length + 6]);
const GROUND_BUCKETS = buildBuckets(
  COURSE.filter((d) => d.type === "spring-pads" || d.type === "disappearing-tiles" || d.type === "shot-clock-platform"),
  (d) => d.type === "spring-pads"
    ? [d.z + d.gapZ, d.z + d.gapZ + d.gapLength]
    : d.type === "disappearing-tiles"
      ? [d.z, d.z + d.rows * d.tileSize]
      : [d.z, d.z + d.length],
);
const LIFT_BUCKETS = buildBuckets(COURT_LIFT_DEFS, (d) => [d.z, d.z + d.length]);

function tileVisibleOnly(def, r, c, t) {
  if (c === 0 && def.stableRightApproach) return true;
  if (def.lavaCells?.includes(r * def.cols + c)) return true;
  const seedIndex = r * 7 + (c - (def.cols - 4) / 2) * 13;
  const seed = (((seedIndex % 10) + 10) % 10) / 10;
  const phaseT = ((t / def.period) + seed) % 1;
  return phaseT < def.visibleFraction;
}

export function courtLiftAt(x,z,t) {
  if (z <= 0) return null;
  const list = LIFT_BUCKETS[z >> BUCKET_SHIFT];
  if (!list) return null;
  for (let i = 0; i < list.length; i++) {
    const def = list[i];
    if (Math.abs(x) < def.platformHalf && z > def.z && z < def.z + def.length) {
      return { id: def.id, ...obstacleState(def, t).platform };
    }
  }
  return null;
}

export function obstacleState(def, t, padSeed = null) {
  switch (def.type) {
    case "rolling-balls":
      return {
        balls: def.balls.map((b) => {
          const range = SIM.laneHalfWidth - b.radius - (def.safeEdge ?? 0);
          return {
            x: pingPong(clamp(b.x0, -range, range), b.dir, b.speed, range, t + b.phase),
            z: def.z + b.zOff,
            y: b.radius,
            radius: b.radius,
            spin: ((t + b.phase) * b.speed) / b.radius,
          };
        }),
      };
    case "rotating-hoops":
      return {
        hoops: def.hoops.map((h) => ({
          x: h.xCenter, z: def.z + h.zOff, y: 2.6, radius: h.radius,
          angle: (h.phase + h.angSpeed * t) % TAU,
        })),
      };
    case "disappearing-tiles": {
      const tiles = [];
      const half = (def.cols * def.tileSize) / 2;
      for (let r = 0; r < def.rows; r++) {
        for (let c = 0; c < def.cols; c++) {
          // Deterministic pseudo-pattern: each tile gets a fixed phase offset
          // Keep the cadence on the original four middle columns; fan it out to the new lanes.
          const seedIndex = r * 7 + (c - (def.cols - 4) / 2) * 13;
          const seed = (((seedIndex % 10) + 10) % 10) / 10;
          const phaseT = ((t / def.period) + seed) % 1;
          const lava = def.lavaCells?.includes(r * def.cols + c) ?? false;
          const stable = c === 0 && def.stableRightApproach;
          const visible = stable || lava || phaseT < def.visibleFraction;
          const warn = !stable && !lava && visible && phaseT > def.visibleFraction - 0.22;
          tiles.push({
            x: -half + def.tileSize * (c + 0.5),
            z: def.z + def.tileSize * (r + 0.5),
            size: def.tileSize, visible: !!visible, warn: !!warn, lava,
          });
        }
      }
      return { tiles };
    }
    case "spring-pads": {
      const roles = springPadRoles(padSeed, def.z, def.pads.length);
      return {
        pads: def.pads.map((p, i) => ({ role: i === roles.red ? "red" : i === roles.green ? "green" : "blue", x: p.x, z: def.z + p.zOff, radius: p.radius, launch: p.launch, bounce: Math.max(0, Math.sin(t * 6)) })),
        gap: { zStart: def.z + def.gapZ, zEnd: def.z + def.gapZ + def.gapLength },
      };
    }
    case "swinging-nets":
      return {
        nets: def.nets.map((n) => {
          const ang = n.amplitude * Math.sin((TAU * (t + n.phase)) / n.period);
          return {
            z: def.z + n.zOff, pivotY: n.pivotY, angle: ang,
            x: Math.sin(ang) * n.armLength,
            y: n.pivotY - Math.cos(ang) * n.armLength,
            halfWidth: n.halfWidth, armLength: n.armLength,
          };
        }),
      };
    case "moving-backboard": {
      const x = Math.sin((TAU * t) / def.period) * def.travel;
      return { board: { x, z: def.z + def.length / 2, halfWidth: def.halfWidth, height: def.height, gapHalf: def.gapHalf } };
    }
    case "sneaker-cannon":
      return {
        shots: def.cannons.map((c) => {
          const local = ((t + c.phase) % c.interval + c.interval) % c.interval; // time since this shot fired
          const dir = c.x < 0 ? 1 : -1;
          const x = c.x + dir * c.speed * local;
          const flight = (SIM.laneHalfWidth * 2 + 3) / c.speed;
          return { x, z: def.z + c.zOff, y: 1.0, radius: c.radius, active: local < flight, cannonX: c.x, dir, muzzle: local < 0.12 };
        }),
      };
    case "shot-clock-platform": {
      const local = t % def.cycle;
      const remaining = def.cycle - local;
      const dropped = remaining <= def.dropFor;
      const warning = !dropped && remaining <= def.dropFor + def.warnAt;
      return {
        platform: {
          z: def.z + def.length / 2, half: def.platformHalf, length: def.length,
          dropped, warning, clock: dropped ? 0 : Math.ceil(remaining - def.dropFor),
          yOffset: !dropped ? 0 : def.id === ROCKET_PLATFORM_ID ? -8 : courtLiftOffset(def, remaining),
        },
      };
    }
    default:
      return {};
  }
}

// ---------- collision / interaction (pure) ----------
// Mutates `p` (a plain player state object), returns an array of event strings.
// p = { x, y, z, vx, vy, vz, grounded, dive, diveCd, stun, finished, hits }
export function resolveObstacles(p, t) {
  const bIdx = Math.floor(p.z) >> BUCKET_SHIFT;
  const list = bIdx >= 0 && bIdx < BUCKET_COUNT ? COURSE_BUCKETS[bIdx] : null;
  if (!list) return NO_EVENTS;

  let events = null;
  const r = PLAYER.radius;

  for (let di = 0; di < list.length; di++) {
    const def = list[di];
    if (p.z < def.z - 6 || p.z > def.z + def.length + 6) continue;

    switch (def.type) {
      case "rolling-balls": {
        const safeEdge = def.safeEdge ?? 0;
        for (let i = 0; i < def.balls.length; i++) {
          const b = def.balls[i];
          const range = SIM.laneHalfWidth - b.radius - safeEdge;
          const bx = pingPong(clamp(b.x0, -range, range), b.dir, b.speed, range, t + b.phase);
          const bz = def.z + b.zOff;
          const dx = p.x - bx, dz = p.z - bz, dy = (p.y + r) - b.radius;
          const sum = r + b.radius;
          if (dx * dx + dz * dz + dy * dy < sum * sum) events = hit(p, events, "ball", -Math.sign(dz || 1));
        }
        break;
      }
      case "rotating-hoops":
        for (let i = 0; i < def.hoops.length; i++) {
          const h = def.hoops[i];
          const hz = def.z + h.zOff;
          if (Math.abs(p.z - hz) > r + 0.4) continue;
          const angle = (h.phase + h.angSpeed * t) % TAU;
          const px = Math.cos(angle) * h.radius, pz = Math.sin(angle) * h.radius;
          const hitSq = (r + 0.45) ** 2;
          for (let sgn = 1; sgn >= -1; sgn -= 2) {
            const dx = p.x - (h.xCenter + sgn * px), dz = p.z - (hz + sgn * pz);
            if (dx * dx + dz * dz < hitSq && p.y < 2.2) return events ? (events.push("hoop-contact"), events) : ["hoop-contact"];
          }
        }
        break;
      case "disappearing-tiles": {
        if (p.y > 0.05 || p.grounded === false) break;
        const half = (def.cols * def.tileSize) / 2;
        if (Math.abs(p.x) > half || p.z <= def.z || p.z >= def.z + def.rows * def.tileSize || isOnTileCenterStrip(def, p.x)) break;
        const c = Math.min(def.cols - 1, Math.floor((p.x + half) / def.tileSize));
        const rr = Math.floor((p.z - def.z) / def.tileSize);
        if ( rr >= 0 && rr < def.rows && c >= 0 ) {
          const idx = rr * def.cols + c;
          const lava = def.lavaCells?.includes(idx) ?? false;
          if (lava || !tileVisibleOnly(def, rr, c, t)) {
            p.grounded = false; p.falling = true;
            if (events) events.push("fall"); else events = ["fall"];
          }
        }
        break;
      }
      case "spring-pads": {
        const roles = springPadRoles(p.padSeed, def.z, def.pads.length);
        for (let i = 0; i < def.pads.length; i++) {
          const pad = def.pads[i];
          const dx = p.x - pad.x, dz = p.z - (def.z + pad.zOff);
          if (p.grounded && dx * dx + dz * dz < pad.radius * pad.radius && p.y <= 0.05) {
            if (i === roles.red) return events ? (events.push("red-pad-contact"), events) : ["red-pad-contact"];
            if (i === roles.green) {
              const ev = "green-pad:" + def.id;
              return events ? (events.push(ev), events) : [ev];
            }
            p.vy = pad.launch; p.grounded = false; p.vz = Math.max(p.vz, PLAYER.springPadForwardSpeed);
            if (events) events.push("spring"); else events = ["spring"];
          }
        }
        const zStart = def.z + def.gapZ, zEnd = zStart + def.gapLength;
        if (p.grounded && p.y <= 0.05 && p.z > zStart && p.z < zEnd) {
          p.grounded = false; p.falling = true;
          if (events) events.push("fall"); else events = ["fall"];
        }
        break;
      }
      case "swinging-nets":
        for (let i = 0; i < def.nets.length; i++) {
          const n = def.nets[i];
          const nz = def.z + n.zOff;
          if (Math.abs(p.z - nz) > r + 0.6) continue;
          const ang = n.amplitude * Math.sin((TAU * (t + n.phase)) / n.period);
          const nx = Math.sin(ang) * n.armLength;
          const ny = n.pivotY - Math.cos(ang) * n.armLength;
          if (Math.abs(p.x - nx) < n.halfWidth + r && p.y + r * 2 > ny - 1.6 && p.y < ny + 1.6) {
            if (!(p.dive > 0 && p.y < 0.3)) events = hit(p, events, "net", -1);
          }
        }
        break;
      case "moving-backboard": {
        const bz = def.z + def.length / 2;
        if (Math.abs(p.z - bz) > r + 0.35) break;
        const bx = Math.sin((TAU * t) / def.period) * def.travel;
        const adx = Math.abs(p.x - bx);
        if (adx < def.halfWidth && !(adx < def.gapHalf - r * 0.6) && p.y < def.height) {
          events = hit(p, events, "backboard", -1);
        }
        break;
      }
      case "sneaker-cannon":
        for (let i = 0; i < def.cannons.length; i++) {
          const c = def.cannons[i];
          const local = ((t + c.phase) % c.interval + c.interval) % c.interval;
          const flight = (SIM.laneHalfWidth * 2 + 3) / c.speed;
          if (!(local < flight)) continue;
          const dir = c.x < 0 ? 1 : -1;
          const sx = c.x + dir * c.speed * local, sz = def.z + c.zOff;
          const dx = p.x - sx, dz = p.z - sz, dy = (p.y + r) - 1.0;
          const sum = r + c.radius;
          if (dx * dx + dz * dz + dy * dy < sum * sum) {
            if (!(p.dive > 0) && !(p.y > 2.0)) events = hit(p, events, "sneaker", dir, true);
          }
        }
        break;
      case "shot-clock-platform": {
        if (p.z > def.z && p.z < def.z + def.length && p.y <= 0.05 && p.grounded) {
          const ax = Math.abs(p.x), onX = ax < def.platformHalf;
          const dropped = (def.cycle - (t % def.cycle)) <= def.dropFor;
          if ((onX && dropped) || (!onX && ax < def.bridgeStart)) {
            p.grounded = false; p.falling = true;
            if (events) events.push("fall"); else events = ["fall"];
          }
        }
        break;
      }
    }
  }
  return events || NO_EVENTS;
}

function hit(p, events, kind, dirZ, sideways = false) {
  if (p.stun > 0) return events;
  p.stun = PLAYER.stunDuration;
  p.dive = 0;
  p.hits = (p.hits || 0) + 1;
  if (sideways) p.x = clamp(p.x + dirZ * 2.5, -SIM.laneHalfWidth, SIM.laneHalfWidth);
  else p.z = Math.max(0, p.z + dirZ * PLAYER.knockback);
  p.vz = 0; p.vx = 0;
  const ev = "hit:" + kind;
  if (events) events.push(ev); else events = [ev];
  return events;
}

function isOnTileCenterStrip(def, x) {
  return def.centerSafeWidth > 0 && Math.abs(x) <= def.centerSafeWidth / 2;
}

// Is there solid ground under (x, z) at raceTime t, including timed surfaces?
export function groundAt(x, z, t) {
  if (Math.abs(x) > SIM.laneHalfWidth + 0.5) return false;
  const bIdx = Math.floor(z) >> BUCKET_SHIFT;
  const list = bIdx >= 0 && bIdx < BUCKET_COUNT ? GROUND_BUCKETS[bIdx] : null;
  if (!list) return true;
  for (let i = 0; i < list.length; i++) {
    const def = list[i];
    if (def.type === "spring-pads") {
      if (z > def.z + def.gapZ && z < def.z + def.gapZ + def.gapLength) return false;
    } else if (def.type === "disappearing-tiles") {
      const half = (def.cols * def.tileSize) / 2;
      if (z > def.z && z < def.z + def.rows * def.tileSize && Math.abs(x) <= half) {
        if (isOnTileCenterStrip(def, x)) return true;
        const c = Math.min(def.cols - 1, Math.floor((x + half) / def.tileSize)), r = Math.floor((z - def.z) / def.tileSize);
        return r >= 0 && r < def.rows && c >= 0 && tileVisibleOnly(def, r, c, t);
      }
    } else if (def.type === "shot-clock-platform") {
      if (z > def.z && z < def.z + def.length) {
        if (Math.abs(x) >= def.platformHalf) return Math.abs(x) >= def.bridgeStart;
        return (def.cycle - (t % def.cycle)) > def.dropFor;
      }
    }
  }
  return true;
}

// Which obstacle label to show for a given z (for the HUD).
export function districtLabelAt(z) {
  const index = Math.min(DISTRICT_NAMES.length - 1, Math.floor(Math.max(0, z) / DISTRICT_LENGTH));
  return `SECTOR ${index + 1} / ${DISTRICT_NAMES.length} · ${DISTRICT_NAMES[index].toUpperCase()}`;
}

export function obstacleLabelAt(z) {
  for (const def of COURSE) if (z >= def.z - 31 && z <= def.z + def.length + 2) return def.label;
  if (z >= FINISH_Z - 14) return "FINISH LINE";
  return "";
}
