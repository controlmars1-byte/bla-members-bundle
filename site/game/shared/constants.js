// LOLNBA — shared constants. Imported by BOTH the browser client and game-server.
// No DOM, no Three.js, no Node APIs in this file.

export const SIM = Object.freeze({
  dt: 1 / 60,               // fixed simulation step (seconds)
  maxSubSteps: 6,           // client catch-up cap per frame
  courseLength: 3840,        // metres along +Z from start line to finish line
  laneHalfWidth: 12,        // 24 m playable court (x in [-12, 12])
  raceLimit: 270,           // seconds; DNF after this
});

export const PLAYER = Object.freeze({
  radius: 0.9,              // head radius (collision sphere)
  baseSpeed: 30.95,           // m/s forward during auto-run
  strafeSpeed: 12,         // m/s sideways
  accel: 76,                // m/s^2 toward target velocity
  gravity: -28,             // m/s^2
  jumpStartVelocity: 12.3,  // m/s on the starting stretch
  jumpEndVelocity: 9.5,     // m/s near the finish
  springPadForwardSpeed: 30.95, // launch maintains race pace
  diveSpeed: 33,            // m/s forward burst during a dive
  diveDuration: 0.42,       // seconds
  diveCooldown: 0.9,        // seconds
  stunDuration: 0.75,       // seconds frozen after a hit
  knockback: 4.5,           // metres pushed back on a hit
  respawnHeight: 1.2,       // y when respawned after falling
  fallY: -6,                // below this = fell off, respawn at last safe
  maxSpeed: 33,             // server rejects inputs that would exceed this (M2)
});

export const OBSTACLE_TYPES = Object.freeze([
  "rolling-balls",
  "rotating-hoops",
  "disappearing-tiles",
  "spring-pads",
  "swinging-nets",
  "moving-backboard",
  "sneaker-cannon",
  "shot-clock-platform",
]);
