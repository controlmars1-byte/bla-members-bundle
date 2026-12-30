// The race is simulated on a straight court (x across, z along) by the browser and the server alike.
// This file only draws it as one closed loop: every vertex is moved from the straight court onto the
// loop on its way to the screen, so collisions, timing, ghosts and online races do not know about it.
export const LOOP_LENGTH = 3840;
const TAU = Math.PI * 2, STEP = 2, COUNT = LOOP_LENGTH / STEP;
// Bends on top of one full turn. Waves that repeat 4 and 8 times always bring the loop back to its start.
const WAVES = [[4, 0.28, 2.2], [8, 0.42, 1.72]];

export function loopYaw(s) {
  const u = s / LOOP_LENGTH;
  let yaw = TAU * u;
  for (const [n, size, shift] of WAVES) yaw += size * (Math.sin(TAU * n * u + shift) - Math.sin(shift));
  return yaw;
}
// How hard the court turns, in radians per metre. Above zero bends to the player's left.
export function loopBend(s) {
  const u = s / LOOP_LENGTH;
  let k = TAU;
  for (const [n, size, shift] of WAVES) k += size * TAU * n * Math.cos(TAU * n * u + shift);
  return k / LOOP_LENGTH;
}

let table = null;
// x, z, cos, sin of the middle of the court every two metres, once around.
export function loopTable() {
  if (table) return table;
  table = new Float32Array(COUNT * 4);
  let x = 0, z = 0;
  const fine = 8, h = STEP / fine;
  for (let i = 0; i < COUNT; i++) {
    const yaw = loopYaw(i * STEP);
    table.set([x, z, Math.cos(yaw), Math.sin(yaw)], i * 4);
    for (let j = 0; j < fine; j++) { const a = loopYaw(i * STEP + (j + 0.5) * h); x += Math.sin(a) * h; z += Math.cos(a) * h; }
  }
  return table;
}
const wrap = (i) => ((i % COUNT) + COUNT) % COUNT;
// Moves one straight-court point (any object with x, y, z) onto the loop. Same sum as the shader below.
export function bendPoint(p, out = p) {
  const t = loopTable(), f = p.z / STEP, i = Math.floor(f), k = f - i, a = wrap(i) * 4, b = wrap(i + 1) * 4;
  const at = (n) => t[a + n] + (t[b + n] - t[a + n]) * k, side = p.x;
  out.x = at(0) + side * at(2); out.y = p.y; out.z = at(1) - side * at(3);
  return out;
}

const GLSL = /* glsl */`
#ifndef NO_BEND
uniform highp sampler2D loopMap;
vec3 bendToLoop(vec3 w) {
  float f = w.z / ${STEP.toFixed(1)}, i = floor(f);
  vec4 c = mix(texelFetch(loopMap, ivec2(int(mod(i, ${COUNT.toFixed(1)})), 0), 0),
    texelFetch(loopMap, ivec2(int(mod(i + 1.0, ${COUNT.toFixed(1)})), 0), 0), f - i);
  return vec3(c.x + w.x * c.z, w.y, c.y - w.x * c.w);
}
// Turns a direction (in camera space) the same way the court has turned at that spot.
vec3 turnWithLoop(vec3 n, float z) {
  vec4 c = texelFetch(loopMap, ivec2(int(mod(floor(z / ${STEP.toFixed(1)} + 0.5), ${COUNT.toFixed(1)})), 0), 0);
  vec3 w = n * mat3(viewMatrix);
  return mat3(viewMatrix) * vec3(w.x * c.z + w.z * c.w, w.y, w.z * c.z - w.x * c.w);
}
#endif
`;
const PLACE = "mvPosition = modelViewMatrix * mvPosition;";
const NORMAL = "transformedNormal = normalMatrix * transformedNormal;";
const TURNED = `${NORMAL}
#ifndef NO_BEND
#ifdef USE_INSTANCING
transformedNormal = turnWithLoop(transformedNormal, (modelMatrix * instanceMatrix * vec4(position, 1.0)).z);
#else
transformedNormal = turnWithLoop(transformedNormal, (modelMatrix * vec4(position, 1.0)).z);
#endif
#endif`;
const BENT = `#ifdef NO_BEND
${PLACE}
#else
mvPosition = viewMatrix * vec4(bendToLoop((modelMatrix * mvPosition).xyz), 1.0);
#endif`;

const view = { z: 0, ahead: 200, behind: 45 };
let ready = false;
// Call once before the first frame. Works for every material on the page, including ones added later.
export function installLoop(THREE) {
  if (ready) return;
  const chunk = THREE.ShaderChunk;
  if (!chunk.project_vertex.includes(PLACE) || !chunk.defaultnormal_vertex.includes(NORMAL)) throw new Error("LOLNBA loop: this Three.js version draws differently");
  ready = true;
  chunk.project_vertex = chunk.project_vertex.replace(PLACE, BENT);
  chunk.defaultnormal_vertex = chunk.defaultnormal_vertex.replace(NORMAL, TURNED);
  chunk.common += GLSL;
  const map = new THREE.DataTexture(loopTable(), COUNT, 1, THREE.RGBAFormat, THREE.FloatType);
  map.needsUpdate = true;
  const loopMap = { value: map };
  THREE.Material.prototype.onBeforeCompile = function (shader) { if (shader.uniforms) shader.uniforms.loopMap = loopMap; };
  // What is on screen has to be judged after the bend. Things further along the lap are skipped outright.
  const ball = new THREE.Sphere(), plain = THREE.Frustum.prototype.intersectsObject;
  THREE.Frustum.prototype.intersectsObject = function (object) {
    if (object.material?.defines && "NO_BEND" in object.material.defines) return plain.call(this, object);
    const own = object.boundingSphere !== undefined, holder = own ? object : object.geometry;
    if (holder.boundingSphere === null) holder.computeBoundingSphere();
    ball.copy(holder.boundingSphere).applyMatrix4(object.matrixWorld);
    const r = ball.radius, z = ball.center.z;
    if (r > 200) return true;
    if (z - r > view.z + view.ahead || z + r < view.z - view.behind) return false;
    ball.radius = r * (1.1 + Math.abs(ball.center.x) / 150) + r * r / 240;
    bendPoint(ball.center);
    return this.intersectsSphere(ball);
  };
}
// Where the racer is. The sun turns with the court too, so every bend is lit like the start.
export function lookFrom(z, lights = []) {
  view.z = z;
  const yaw = loopYaw(z), c = Math.cos(yaw), s = Math.sin(yaw);
  for (const light of lights) {
    const { x, y, z: deep } = light.userData.home ??= light.position.clone();
    light.position.set(x * c + deep * s, y, deep * c - x * s);
  }
}

// Puts the camera on the loop. `from` and `to` are straight-court points; the camera turns towards a spot
// `ahead` metres past `to`, which opens up the bend, and keeps the same tilt as before.
export function aimCamera(camera, from, to, ahead) {
  const eye = bendPoint(from, { x: 0, y: 0, z: 0 }), spot = bendPoint({ x: to.x, y: to.y, z: to.z + ahead });
  const k = Math.hypot(to.x - from.x, to.z - from.z) / Math.hypot(spot.x - eye.x, spot.z - eye.z);
  camera.position.set(eye.x, eye.y, eye.z);
  camera.lookAt(eye.x + (spot.x - eye.x) * k, to.y, eye.z + (spot.z - eye.z) * k);
}
