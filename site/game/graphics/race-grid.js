import * as THREE from 'three';
import { buildHead } from '../heads.js';
import { CHARACTERS } from '../shared/characters.js';

// These rigs are display-only. Coordinates, collisions, items and standings
// always come from the existing race field and server.
const paint=new THREE.MeshLambertMaterial({vertexColors:true});
const v=new THREE.Vector3(), c=new THREE.Color(), normalMatrix=new THREE.Matrix3();
export const LEAN=.34;

// Collapse the original untextured, static parts into one opaque draw. Do this
// once per avatar during the lobby instead of cloning a face each frame.
function bake(root) {
  root.updateMatrixWorld(true);
  const positions=[], normals=[], colors=[];
  root.traverseVisible(o=>{
    if (!o.isMesh) return;
    const {index,attributes:a}=o.geometry;
    normalMatrix.getNormalMatrix(o.matrixWorld);
    for (let n=0;n<(index?.count ?? a.position.count);n++) {
      const i=index?index.getX(n):n;
      v.fromBufferAttribute(a.position,i).applyMatrix4(o.matrixWorld);
      positions.push(v.x,v.y,v.z);
      v.fromBufferAttribute(a.normal,i).applyNormalMatrix(normalMatrix);
      normals.push(v.x,v.y,v.z);
      c.copy(o.material.color);
      if (a.color) {
        c.r*=a.color.getX(i); c.g*=a.color.getY(i); c.b*=a.color.getZ(i);
      }
      colors.push(c.r,c.g,c.b);
    }
  });
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.computeBoundingSphere();
  return geometry;
}

// The far fallback has real wheels, kart, head and helmet in the same colours.
// Do not download assets until a reviewed model is assigned to a character.
function farRig(ch) {
  const rig=new THREE.Group();
  function shape(geometry,color,x,y,z) {
    const m=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color}));
    m.position.set(x,y,z); rig.add(m);
    return m;
  }
  const wheel=new THREE.CylinderGeometry(.32,.32,.28,6);
  for (const x of [-.83,.83]) for (const z of [-.79,.79])
    shape(wheel,'#172335',x,.34,z).rotation.z=Math.PI/2;
  shape(new THREE.BoxGeometry(1.6,.62,2.3),ch.accent,0,.62,0);
  shape(new THREE.BoxGeometry(1.92,.18,.4),'#ffe785',0,.96,-1);
  shape(new THREE.SphereGeometry(.96,9,7),ch.skin,0,1.87,0);
  shape(new THREE.SphereGeometry(.99,9,4,0,Math.PI*2,0,1.25),ch.accent,0,1.9,0);
  for(const x of [-.31,.31])shape(new THREE.BoxGeometry(.16,.23,.12),'#171727',x,1.9,.91);
  return rig;
}

// Everyone past the detailed limit: a tiny kart and head, still a single draw for the whole field.
function miniKart() {
  const rig=new THREE.Group();
  const add=(geometry,color,y,z=0)=>{
    const m=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color}));
    m.position.set(0,y,z); rig.add(m);
  };
  add(new THREE.BoxGeometry(1.7,.6,2.3),'#ffffff',.55);
  add(new THREE.SphereGeometry(.72,6,4),'#c9c9d6',1.6,-.1);
  return bake(rig);
}

function instances(parent,name,geometry,material,max) {
  const mesh=new THREE.InstancedMesh(geometry,material,max);
  mesh.name=name;
  mesh.frustumCulled=false;
  mesh.count=0;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parent.add(mesh);
  return mesh;
}

export function raceGrid(parent) {
  const group=new THREE.Group(), models=new Map();
  group.name='Racers'; parent.add(group);
  const create=(key,geometry,material=paint)=>instances(group,key,geometry,material,12);
  for (const ch of CHARACTERS) {
    models.set(ch.id,{
      full:[create('full '+ch.id,bake(buildHead(ch)))],
      far:[create('far '+ch.id,bake(farRig(ch)))]
    });
  }
  const flat=new THREE.CircleGeometry(1,10).rotateX(-Math.PI/2);
  const shadows=instances(group,'Kart shadows',flat,new THREE.MeshBasicMaterial({
    color:0x060924,transparent:true,opacity:.48,depthWrite:false}),25);
  const trail=new THREE.PlaneGeometry(.17,1).rotateX(-Math.PI/2);
  const streaks=instances(group,'Race trails',trail,new THREE.MeshBasicMaterial({
    color:0x80fff8,transparent:true,opacity:.65,depthWrite:false,toneMapped:false}),24);
  const dots=instances(group,'Field markers',miniKart(),
    new THREE.MeshBasicMaterial({vertexColors:true}),100);
  const tints=new Map(CHARACTERS.map(ch=>[ch.id,new THREE.Color(ch.accent)])), plain=new THREE.Color('#eaffff');
  const matrix=new THREE.Matrix4();
  function put(mesh,x,y,z,sx=1,sy=1,sz=1) {
    matrix.makeScale(sx,sy,sz).setPosition(x,y,z);
    mesh.setMatrixAt(mesh.count++,matrix);
  }
  function racer(mesh,x,y,z,pose) {
    if (!pose?.angle) {
      if (!pose?.roll) { put(mesh,x,y,z); return; }
      matrix.makeRotationZ(-pose.roll*LEAN).setPosition(x,y+Math.abs(pose.roll)*.25,z); // leaning over after a bump
      mesh.setMatrixAt(mesh.count++,matrix);
      return;
    }
    // Rotate the model about its centre, rather than around the track surface.
    const a=pose.angle;
    matrix.makeRotationX(a).setPosition(x,y+pose.lift+1-Math.cos(a),z-Math.sin(a));
    mesh.setMatrixAt(mesh.count++,matrix);
  }
  function shadow(p) {
    if (p.y>=0 && p.y<.4) put(shadows,p.x,.085,p.z,1.1,1,1.43);
  }
  return {
    clear() { for(const mesh of group.children) mesh.count=0; },
    draw(rows,roster,player,light) {
      this.clear();
      shadow(player);
      let full=0,far=0;
      for(const r of rows) {
        const {x,y,z}=r.at, model=models.get(roster.get(r.id));
        if (model && full<(light?3:8) && r.distance<(light?45:95)) {
          full++;
          for (const part of model.full) racer(part,x,y,z,r.pose);
          shadow(r.at);
          if(!light && y>=0 && y<.4 && r.next.z-r.from.z>1.6) {
            const len=Math.min(3,(r.next.z-r.from.z)*.6);
            for(const side of [-.64,.64]) put(streaks,x+side,.13,z-1.2-len/2,1,1,len);
          }
        } else if(model && far<(light?6:12) && r.distance<(light?95:140)) {
          far++;
          for (const part of model.far) racer(part,x,y,z,r.pose);
          if(!light) shadow(r.at);
        } else { put(dots,x,y,z); dots.setColorAt(dots.count-1,tints.get(roster.get(r.id))??plain); }
      }
      for(const mesh of group.children) {
        mesh.visible=mesh.count>0;
        if(mesh.visible) mesh.instanceMatrix.needsUpdate=true;
        if(mesh.visible && mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
      }
    },
    // Lobby-only handoff for a reviewed static kart, centred and scaled
    // in local race coordinates. Retain the fallback on any failed check.
    install(id,tier,rig) {
      const model=models.get(id);
      if(!model || !['full','far'].includes(tier) || !rig?.isObject3D || rig.parent) return false;
      const parts=[];
      let budget=tier==='full'?6000:1200;
      rig.updateMatrixWorld(true);
      rig.traverseVisible(part=>{
        if(part.isMesh || part.isLine || part.isPoints || part.isSprite) parts.push(part);
      });
      if(!parts.length || parts.length>3) return false;
      for(const part of parts) {
        const g=part.geometry;
        if(!part.isMesh || part.isSkinnedMesh || part.isInstancedMesh ||
           !part.material?.isMaterial || part.material.transparent || !g?.attributes?.position ||
           Object.keys(g.morphAttributes).length || !part.matrixWorld.elements.every(Number.isFinite) ||
           part.matrixWorld.determinant()<=0) return false;
        const n=g.index?.count ?? g.attributes.position.count;
        budget-=n/3;
        if(!n || n%3 || budget<0) return false;
        g.computeBoundingSphere();
        if(!Number.isFinite(g.boundingSphere.radius) || g.boundingSphere.radius<=0) return false;
      }
      const draws=parts.map(part=>create(tier+' '+id,
        part.geometry.clone().applyMatrix4(part.matrixWorld),part.material));
      for(const old of model[tier]) {
        group.remove(old);
        old.dispose();
        old.geometry.dispose();
      }
      model[tier]=draws;
      return true;
    }
  };
}
