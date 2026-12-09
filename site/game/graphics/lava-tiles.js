// High-contrast, fully procedural lava warning on the existing flat tile.
import * as THREE from "three";

export function lavaTileGeometry() {
  const vertices = [], colors = [];
  const warm = new THREE.Color("#b83b16"), lit = new THREE.Color("#ff9c2b");
  const hot = new THREE.Color("#ffd36c"), char = new THREE.Color("#662219");
  function tri(a,b,c, shade) {
    for (const [x,z,y] of [a,b,c]) { vertices.push(x,y,z); colors.push(shade.r,shade.g,shade.b); }
  }
  function quad(a,b,c,d,shade,y) {
    const points=[a,b,c,d].map(([x,z])=>[x,z,y]);
    tri(points[0],points[1],points[2],shade);
    tri(points[0],points[2],points[3],shade);
  }
  quad([-.5,-.5],[-.5,.5],[.5,.5],[.5,-.5],warm,0.004);
  // A bright perimeter gives the exact rectangular contact boundary; no glow outside it.
  const bands = [[-.5,-.456,-.5,.5],[.456,.5,-.5,.5],[-.456,.456,-.5,-.456],[-.456,.456,.456,.5]];
  for (const [x0,x1,z0,z1] of bands) quad([x0,z0],[x0,z1],[x1,z1],[x1,z0],lit,0.011);
  // Original branching molten seams, cut short of every edge.
  const crack = [[-.43,-.31],[-.20,-.12],[-.24,.05],[.08,.04],[.05,.24],[.33,.41]];
  for (const [path, thickness] of [[crack, .027], [[[-.20,-.12],[.08,-.13],[.31,-.36]], .016]]) {
    for (let j=1;j<path.length;j++) {
      const [ax,az]=path[j-1], [bx,bz]=path[j], mag=Math.hypot(bx-ax,bz-az);
      const dx=(bz-az)*thickness/mag, dz=-(bx-ax)*thickness/mag;
      quad([ax-dx,az-dz],[bx-dx,bz-dz],[bx+dx,bz+dz],[ax+dx,az+dz],hot,0.014);
    }
  }
  quad([-.40,.15],[-.39,.34],[-.18,.37],[-.24,.22],char,0.01);
  quad([.21,-.32],[.22,-.27],[.39,-.13],[.39,-.28],char,0.01);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

// Low-poly fire sprites made from two crossed opaque meshes. The flame
// conforms to its tile footprint and adds no lights or collision geometry.
export function tileFlameGeometry() {
  const positions = [], colors = [];
  const ember = new THREE.Color("#a42516"), orange = new THREE.Color("#f85b1b");
  const gold = new THREE.Color("#ffbd49"), core = new THREE.Color("#fff1ae");
  const outline = [
    [-.43, 0, ember], [-.48, .27, orange], [-.29, .67, gold],
    [-.19, .46, orange], [-.04, 1, gold], [.22, .55, gold],
    [.33, .72, orange], [.51, .26, orange], [.44, 0, ember],
  ];
  for (const yaw of [0, Math.PI / 2]) {
    const v = ([x, y, c]) => {
      positions.push(x * Math.cos(yaw), y, x * Math.sin(yaw));
      colors.push(c.r, c.g, c.b);
    };
    for (let n = 0; n < outline.length - 1; n++) {
      v(outline[n]); v(outline[n + 1]); v([.02, .24, core]);
    }
    v(outline.at(-1)); v(outline[0]); v([.02, .24, core]);
  }
  return new THREE.BufferGeometry()
    .setAttribute("position", new THREE.Float32BufferAttribute(positions, 3))
    .setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
}
