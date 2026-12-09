// Steering preferences apply to the device, not the race state or server.
const STEERING_KEY = "lolnba.steering.v1";

export function normaliseSteering(value) {
  return value === "inverted" ? "inverted" : "standard";
}

export function loadSteeringPreference(storage) {
  try {
    return normaliseSteering((storage ?? globalThis.localStorage).getItem(STEERING_KEY));
  } catch {
    return "standard";
  }
}

export function saveSteeringPreference(value, storage) {
  const mode = normaliseSteering(value);
  try {
    (storage ?? globalThis.localStorage).setItem(STEERING_KEY, mode);
  } catch {
    // Keep the selected mode for the current run even if storage is blocked.
  }
  return mode;
}

export function worldSteerFor(screenX, mode) {
  // The chase camera looks down +Z; screen-right is world -X.
  const x = Math.max(-1, Math.min(1, Number.isFinite(screenX) ? screenX : 0));
  return x === 0 ? 0 : normaliseSteering(mode) === "inverted" ? x : -x;
}
