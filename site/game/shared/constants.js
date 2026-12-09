// LOLNBA — shared constants. Imported by BOTH the browser client and game-server.
// No DOM, no Three.js, no Node APIs in this file.

export const SIM = Object.freeze({
  dt: 1 / 60,               // fixed simulation step (seconds)
  maxSubSteps: 6,           // client catch-up cap per frame
  courseLength: 360,        // metres along +Z from start line to finish line
  laneHalfWidth: 6,         // playable half-width in metres (x in [-6, 6])
  raceLimit: 120,           // seconds; DNF after this
});

export const PLAYER = Object.freeze({
  radius: 0.9,              // head radius (collision sphere)
  baseSpeed: 9.7,           // m/s forward during auto-run
  strafeSpeed: 6.0,         // m/s sideways
  accel: 26,                // m/s^2 toward target velocity
  gravity: -28,             // m/s^2
  jumpStartVelocity: 12.3,  // m/s on the starting stretch
  jumpEndVelocity: 9.5,     // m/s near the finish
  springPadForwardSpeed: 11.05, // keep the existing pad launch speed independent of how fast you run
  diveSpeed: 13,            // m/s forward burst during a dive
  diveDuration: 0.42,       // seconds
  diveCooldown: 0.9,        // seconds
  stunDuration: 0.75,       // seconds frozen after a hit
  knockback: 4.5,           // metres pushed back on a hit
  respawnHeight: 1.2,       // y when respawned after falling
  fallY: -6,                // below this = fell off, respawn at last safe
  maxSpeed: 16,             // server rejects inputs that would exceed this (M2)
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
