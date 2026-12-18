const PALETTE = ["#67e8f9", "#f5bc5e", "#c4b5fd", "#fb8eac", "#a5e2a0", "#f7f3ed"];

function lightKartGeometry(THREE) {
  const positions = [], normals = [], colors = [];
  const add = (source,color,x,y,z,wheel=false) => {
    const geo = source.toNonIndexed();
    if (wheel) geo.rotateZ(Math.PI/2);
    geo.translate(x,y,z);
    const p = geo.getAttribute("position").array;
    positions.push(...p);
    normals.push(...geo.getAttribute("normal").array);
    const tint = new THREE.Color(color);
    for (let i=0;i<p.length;i+=3) colors.push(tint.r,tint.g,tint.b);
    source.dispose(); geo.dispose();
  };
  add(new THREE.BoxGeometry(1.25,.17,1.86),"#55576b",0,.32,0);
  add(new THREE.BoxGeometry(1.04,.14,1.62),"#fff3d5",0,.47,.055);
  add(new THREE.BoxGeometry(.26,.1,.22),"#ffe493",0,.55,.73);
  add(new THREE.BoxGeometry(.65,.15,.15),"#2f3950",0,.54,-.5);
  for (const x of [-.63,.63]) for (const z of [-.55,.56])
    add(new THREE.CylinderGeometry(.24,.24,.21,6),"#37394b",x,.25,z,true);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));
  g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));
  return g;
}

// The human still uses the original detailed kart. For bots, a low-poly
// version in two fixed-cost batches avoids drawing twenty full player rigs.
export function makeLocalBotVisuals(THREE, scene) {
  const cap = 20;
  const karts = new THREE.InstancedMesh(lightKartGeometry(THREE),new THREE.MeshLambertMaterial({vertexColors:true}),cap);
  const heads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.58,0),new THREE.MeshLambertMaterial({color:"#fff"}),cap);
  const form = new THREE.Object3D(), tint = new THREE.Color(), white = new THREE.Color("#fff");
  for (const mesh of [karts, heads]) {
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
  }
  return {
    sync(field, human) {
      let count = 0;
      for (const bot of field?.bots ?? []) {
        const racer = bot.sim;
        if (racer.finished || racer.z < human.z - 23 || racer.z > human.z + 115) continue;
        form.position.set(racer.x,racer.y,racer.z);
        form.rotation.set(0,racer.facing,0);
        form.scale.setScalar(.94);
        form.updateMatrix();
        karts.setMatrixAt(count,form.matrix);
        karts.setColorAt(count,tint.set(PALETTE[(bot.order-1)%PALETTE.length]).lerp(white,.45));
        form.position.y += 1.14;
        form.updateMatrix();
        heads.setMatrixAt(count,form.matrix);
        heads.setColorAt(count,tint.set(PALETTE[(bot.order-1)%PALETTE.length]));
        count++;
      }
      for (const mesh of [karts, heads]) {
        mesh.count = count;
        mesh.instanceMatrix.needsUpdate = count > 0;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = count > 0;
      }
    }
  };
}
