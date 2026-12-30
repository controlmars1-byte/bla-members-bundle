// The flight of a rocket: up, across, and down on whoever it was fired at. The server times it, and every phone draws it to where it shows that racer.
export const FLIGHT_TICKS = 50;
const part = (k, from, to) => Math.min(1, Math.max(0, (k - from) / (to - from)));
// `k` runs from 0 when it is fired to 1 when it lands. A pitch of 0 is nose up, a quarter turn is level, a half turn is nose down.
export function rocketAt(from, startY, target, k) {
  const endY = (target.y ?? 0) + 1, top = Math.max(startY, endY) + 9, across = part(k, 0.2, 0.75);
  return { x: from.x + ((target.x ?? 0) - from.x) * across, z: from.z + (target.z - from.z) * across,
    y: k < 0.2 ? startY + (top - startY) * (k / 0.2) : top + (endY - top) * part(k, 0.6, 1), pitch: Math.PI / 2 * (part(k, 0.14, 0.26) + part(k, 0.56, 0.72)) };
}
