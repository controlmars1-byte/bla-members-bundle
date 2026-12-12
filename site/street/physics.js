// LOL NBA Street — enclosed chain-link cage physics (pure, DOM-free, Node-testable).
// Coordinates: x = court length (hoop to hoop), z = court width (sideline to sideline), y = height.
// The cage is fully enclosed: end walls, side walls, four corner spring-posts and an overhead roof mesh.
// Nothing ever leaves the cage — every step clamps back inside after resolving ricochets.

export const CAGE = Object.freeze({
  length: 28,          // x: 0..length (end walls behind each hoop)
  width: 15,           // z: 0..width (side walls)
  roof: 7,             // y: 0..roof (overhead roof mesh)
  gravity: 18,
  wallRestitution: 0.82,
  roofRestitution: 0.7,
  floorRestitution: 0.62,
  postRadius: 1.2,     // corner spring-post catch radius (xz plane)
  postBoost: 1.18,     // spring-posts return more energy than they take
  ballRadius: 0.25,
  wallRunReach: 0.9,   // how close to a fence a player must be to start a wall run
  wallRunMinSteps: 3,
  wallRunMaxSteps: 5,
  wallRunStepLength: 0.9,
  wallRunStepRise: 0.8,
});

export const HOOPS = Object.freeze([
  Object.freeze({ team: 0, x: 1.6, y: 3.05, z: 7.5 }),   // team 0 defends the left hoop
  Object.freeze({ team: 1, x: 26.4, y: 3.05, z: 7.5 }),
]);

export const CORNERS = Object.freeze([
  Object.freeze({ id: "nw", x: 0, z: 0 }),
  Object.freeze({ id: "ne", x: CAGE.length, z: 0 }),
  Object.freeze({ id: "sw", x: 0, z: CAGE.width }),
  Object.freeze({ id: "se", x: CAGE.length, z: CAGE.width }),
]);

export function makeBall(x = CAGE.length / 2, y = 1, z = CAGE.width / 2) {
  return { x, y, z, vx: 0, vy: 0, vz: 0 };
}

export function isInsideCage(b, r = 0) {
  return b.x >= r && b.x <= CAGE.length - r && b.z >= r && b.z <= CAGE.width - r && b.y >= r && b.y <= CAGE.roof - r;
}

export function nearestCorner(p) {
  let best = null, bestD = Infinity;
  for (const c of CORNERS) {
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    if (d < bestD) { bestD = d; best = c; }
  }
  return { corner: best, distance: bestD };
}

// Integrate one step and resolve every cage contact. Returns the contact events in order.
export function stepBall(ball, dt, cage = CAGE) {
  const events = [];
  const r = cage.ballRadius;
  ball.vy -= cage.gravity * dt;
  ball.x += ball.vx * dt; ball.y += ball.vy * dt; ball.z += ball.vz * dt;

  // Corner spring-posts first: a ball inside a post's radius springs back out radially, boosted.
  const { corner, distance } = nearestCorner(ball);
  if (distance < cage.postRadius) {
    const nx = (ball.x - corner.x) / (distance || 1), nz = (ball.z - corner.z) / (distance || 1);
    const ux = distance ? nx : (corner.x === 0 ? 1 : -1) / Math.SQRT2;
    const uz = distance ? nz : (corner.z === 0 ? 1 : -1) / Math.SQRT2;
    const vn = ball.vx * ux + ball.vz * uz;
    if (vn < 0) {
      ball.vx = (ball.vx - 2 * vn * ux) * cage.postBoost;
      ball.vz = (ball.vz - 2 * vn * uz) * cage.postBoost;
      events.push({ type: "corner", id: corner.id });
    }
    ball.x = corner.x + ux * cage.postRadius; ball.z = corner.z + uz * cage.postRadius;
  }
  if (ball.x < r) { ball.x = r; ball.vx = Math.abs(ball.vx) * cage.wallRestitution; events.push({ type: "wall", wall: "end-left" }); }
  if (ball.x > cage.length - r) { ball.x = cage.length - r; ball.vx = -Math.abs(ball.vx) * cage.wallRestitution; events.push({ type: "wall", wall: "end-right" }); }
  if (ball.z < r) { ball.z = r; ball.vz = Math.abs(ball.vz) * cage.wallRestitution; events.push({ type: "wall", wall: "side-near" }); }
  if (ball.z > cage.width - r) { ball.z = cage.width - r; ball.vz = -Math.abs(ball.vz) * cage.wallRestitution; events.push({ type: "wall", wall: "side-far" }); }
  if (ball.y > cage.roof - r) { ball.y = cage.roof - r; ball.vy = -Math.abs(ball.vy) * cage.roofRestitution; events.push({ type: "roof" }); }
  if (ball.y < r) {
    ball.y = r;
    if (ball.vy < -0.5) events.push({ type: "floor" });
    ball.vy = Math.abs(ball.vy) * cage.floorRestitution;
    if (ball.vy < 0.4) ball.vy = 0;
    ball.vx *= 0.98; ball.vz *= 0.98;
  }
  return events;
}

// Keep any body (player or ball) inside the cage. Used for players every frame.
export function clampToCage(p, r = 0.4, cage = CAGE) {
  p.x = Math.min(cage.length - r, Math.max(r, p.x));
  p.z = Math.min(cage.width - r, Math.max(r, p.z));
  if (p.y !== undefined) p.y = Math.min(cage.roof - r, Math.max(0, p.y));
  return p;
}

// Which perimeter Wall-Run Zone (if any) a player is standing in. Corners belong to the spring-posts.
export function wallRunZone(p, cage = CAGE) {
  if (nearestCorner(p).distance < cage.postRadius + 0.3) return null;
  const reach = cage.wallRunReach;
  if (p.z <= reach) return { wall: "side-near", normal: { x: 0, z: 1 }, along: { x: 1, z: 0 } };
  if (p.z >= cage.width - reach) return { wall: "side-far", normal: { x: 0, z: -1 }, along: { x: 1, z: 0 } };
  if (p.x <= reach) return { wall: "end-left", normal: { x: 1, z: 0 }, along: { x: 0, z: 1 } };
  if (p.x >= cage.length - reach) return { wall: "end-right", normal: { x: -1, z: 0 }, along: { x: 0, z: 1 } };
  return null;
}

// Start a wall run: horizontal (run along the fence) or vertical (climb it). 3-5 steps, clamped.
export function startWallRun(p, mode = "horizontal", steps = 4, dir = 1, cage = CAGE) {
  const zone = wallRunZone(p, cage);
  if (!zone) return null;
  const n = Math.max(cage.wallRunMinSteps, Math.min(cage.wallRunMaxSteps, Math.round(steps)));
  return { mode, zone, steps: n, done: 0, dir: dir < 0 ? -1 : 1 };
}

// Advance one step of a wall run. Returns { finished, launch } — launch is the kick-off velocity.
export function stepWallRun(p, run, cage = CAGE) {
  if (!run || run.done >= run.steps) return { finished: true, launch: null };
  run.done += 1;
  if (run.mode === "vertical") {
    p.y = Math.min(cage.roof - 0.6, (p.y || 0) + cage.wallRunStepRise);
  } else {
    p.x += run.zone.along.x * run.dir * cage.wallRunStepLength;
    p.z += run.zone.along.z * run.dir * cage.wallRunStepLength;
    p.y = Math.min(cage.roof - 0.6, Math.max(p.y || 0, 0.9));
  }
  clampToCage(p, 0.4, cage);
  if (run.done < run.steps) return { finished: false, launch: null };
  const push = run.mode === "vertical" ? 6 : 4 + run.steps * 0.5;
  const launch = {
    vx: run.zone.normal.x * push + (run.mode === "horizontal" ? run.zone.along.x * run.dir * 3 : 0),
    vz: run.zone.normal.z * push + (run.mode === "horizontal" ? run.zone.along.z * run.dir * 3 : 0),
    vy: run.mode === "vertical" ? 7 + run.steps * 0.6 : 6,
  };
  return { finished: true, launch };
}

// Corner Spring-Post kick-off: 180-degree pivot off the post, catapulting toward the attacking rim.
export function cornerKickOff(p, attackRim, cage = CAGE) {
  const { corner, distance } = nearestCorner(p);
  if (distance > cage.postRadius + 0.6) return null;
  const dx = attackRim.x - p.x, dz = attackRim.z - p.z;
  const d = Math.hypot(dx, dz) || 1;
  const speed = 11 * cage.postBoost;
  return { corner: corner.id, pivot: 180, vx: (dx / d) * speed, vz: (dz / d) * speed, vy: 8.5 };
}

export function distanceToRim(p, rim) {
  return Math.hypot(p.x - rim.x, p.z - rim.z);
}

// Street "outside" line: 6.75 m from the rim in the xz plane.
export const OUTSIDE_RADIUS = 6.75;
export function isOutsideShot(p, rim) { return distanceToRim(p, rim) >= OUTSIDE_RADIUS; }
