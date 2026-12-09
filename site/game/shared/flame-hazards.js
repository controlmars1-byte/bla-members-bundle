// Shared Level 1 fire contract. Coordinates are world metres, Y up. Arches and
// other art must draw the opaque deadly core from these descriptors; any embers
// or flames outside them are cosmetic. Reuse the course's exact deterministic pose.
import { PLAYER } from "./constants.js";
import { ROCKET_BLOCKS } from "./rocket-mode.js";

const HOOP_TUBE = 0.19;
const sphere = (kind, x, y, z, radius) => ({kind, shape:"sphere", x, y, z, radius});
const box = (kind, x, y, z, halfWidth, halfHeight, halfDepth) =>
  ({kind, shape:"box", x, y, z, halfWidth, halfHeight, halfDepth});

export function flameVolumes(def, state) {
  switch (def.type) {
    case "rolling-balls":
      return state.balls.flatMap(b => [
        sphere("ball",b.x,b.y+0.16,b.z,b.radius+0.12),
        sphere("ball",b.x,b.y+b.radius*0.94,b.z-0.05,b.radius*0.31),
      ]);
    case "rotating-hoops":
      return state.hoops.map(h => ({kind:"hoop",shape:"torus",x:h.x,y:h.y,z:h.z,
        majorRadius:h.radius,tubeRadius:HOOP_TUBE*h.radius,yaw:h.angle}));
    case "swinging-nets":
      return state.nets.flatMap(n => [
        sphere("net",n.x,n.y-0.1,n.z,0.74),
        sphere("net",n.x,n.y+0.46,n.z,0.33),
      ]);
    case "moving-backboard": {
      const b = state.board;
      // Inset the hot inner edges so the current readable centre opening stays clear.
      const inner = b.gapHalf + 0.34;
      const half = (b.halfWidth - inner) / 2;
      return [-1,1].map(side => box("backboard",b.x+side*(inner+half),
        b.height*0.52,b.z,half,b.height*0.5,0.24));
    }
    case "sneaker-cannon":
      return state.shots.filter(s => s.active).flatMap(s => [
        // The visibly elevated core clears a full low dive (height <= 0.99),
        // and a high jump that cleanly clears the top (height < 2.0 metres).
        sphere("sneaker",s.x,s.y+0.56,s.z,0.48),
        sphere("sneaker",s.x,s.y+0.79,s.z-0.05,0.19),
      ]);
    default:
      return [];
  }
}

const RACKS = Object.freeze(ROCKET_BLOCKS.map(b => Object.freeze(box("rocket-block",
  b.x,b.height*0.61,b.z,b.halfWidth,b.height*0.61,b.halfDepth))));
export function rocketRackFlameVolumes() { return RACKS; }

export function touchesFlameVolume(player, volume) {
  // Dive presentation flattens by 0.55. Use a conservative low body sphere only
  // while close to the floor, not as an immunity flag for all flame contact.
  const radius = player.dive > 0 && player.y < 0.3 ? PLAYER.radius * 0.55 : PLAYER.radius;
  const dx = player.x - volume.x, dy = player.y + radius - volume.y, dz = player.z - volume.z;
  if (volume.shape === "sphere") return dx*dx + dy*dy + dz*dz < (radius+volume.radius)**2;
  if (volume.shape === "box") {
    const x = Math.max(0, Math.abs(dx)-volume.halfWidth);
    const y = Math.max(0, Math.abs(dy)-volume.halfHeight);
    const z = Math.max(0, Math.abs(dz)-volume.halfDepth);
    return x*x + y*y + z*z < radius*radius;
  }
  if (volume.shape === "torus") {
    const cos = Math.cos(volume.yaw), sin = Math.sin(volume.yaw);
    const radial = Math.hypot(dx*cos - dz*sin,dy) - volume.majorRadius;
    const normal = dx*sin + dz*cos;
    return radial*radial + normal*normal < (radius+volume.tubeRadius)**2;
  }
  return false;
}
