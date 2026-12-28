import * as THREE from 'three';
import { buildHead } from './heads.js';
import { characterById } from './shared/characters.js';

// Reuse geometry across levels. Distant markers share a single draw call.
export function fieldView(scene) {
  const layer = new THREE.Group(), models = new Map(), pool = [], points = new Map();
  const markers = new THREE.InstancedMesh(new THREE.SphereGeometry(.48,6,4),
    new THREE.MeshBasicMaterial({color:0xeaffff}),100);
  markers.frustumCulled = false;
  markers.count = 0;
  layer.add(markers);
  scene.add(layer);
  const pos = new THREE.Object3D(), objects = new THREE.Group();
  const box = new THREE.BoxGeometry(1.5,1.5,1.5);
  const globe = new THREE.SphereGeometry(.75,10,6);
  const coin = new THREE.TorusGeometry(.75,.2,6,14);
  const bolt = new THREE.ConeGeometry(.6,2.4,7);
  const beam = new THREE.BoxGeometry(.18,.18,1);
  const paints = [0x62ff8a,0xff6a43,0xf78cff,0xffd040].map(color=>new THREE.MeshBasicMaterial({color}));
  const shapes = [globe,bolt,box,coin,beam];
  const effects = [];
  // Four reusable pairs of trackside landmarks. Streetball keeps the original
  // court. Later levels use sails, sun rings and ice spires outside the lanes.
  const motifs = [
    null,
    [new THREE.ConeGeometry(4,12,3),0x9879fc,0x51e3ff],
    [new THREE.TorusGeometry(4,.55,6,24),0xffc354,0xfa5735],
    [new THREE.OctahedronGeometry(4),0x92fbf1,0x999bff]
  ];
  const landmarks = new THREE.Group();
  layer.add(landmarks);
  let level=1;
  for (let i=0;i<8;i++) {
    const m=new THREE.Mesh(motifs[2][0],new THREE.MeshBasicMaterial());
    landmarks.add(m);
  }
  let track, roster, self, updateAt, pads, shots = [], used, out, collected;
  function piece(type, parent) {
    const mesh = new THREE.Mesh(shapes[type],paints[type === 4 ? 2 : type]);
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }
  layer.add(objects);
  return {
    theme(index) {
      level=index;
      if (index===1) return;
      const [shape,primary,secondary]=motifs[index-1];
      landmarks.children.forEach((m,i)=>{
        m.geometry=shape;
        m.material.color.set(i%2 ? primary : secondary);
        m.scale.set(1,index===4?2.2:1,1);
        m.rotation.z=index===4 ? (i%2?-.3:.3) : 0;
      });
    },
    reset() {
      layer.visible=false;
      points.clear();
      objects.clear();
      shots=[];
      for (const m of effects) m.visible=false;
      for (const m of pool) m.visible=false;
      markers.count=0;
    },
    start(start) {
      this.reset();
      track = start.track;
      roster = new Map(start.roster);
      self = start.seat;
      used = new Set(); out = new Set(); collected = new Set();
      pads = [...track.items.map((p,i)=>[p,p.kind==='turtle'?0:2,i]),
        ...track.crates.map(p=>[p,1,p.id]),...track.marks.map((p,i)=>[p,3,i])]
        .map(([p,k,i])=>{
          const m=piece(k,objects);
          m.position.set(p.x,1.2,p.z);
          return {m,k,i};
        });
      layer.visible=true;
    },
    receive(frame) {
      updateAt = performance.now();
      const gone = new Set(points.keys());
      for (const [id,x,y,z,finished] of frame.pos) {
        if (id===self || finished) continue;
        gone.delete(id);
        const next = new THREE.Vector3(x/100,y/100,z/100);
        const old = points.get(id)?.at ?? next;
        points.set(id,{ id, from:old.distanceTo(next)>20 ? next : old, next, at:old.clone() });
      }
      for (const id of gone) points.delete(id);
      used = new Set(frame.used); out = new Set(frame.out); shots = frame.shots;
    },
    marks(list) { collected = new Set(list); },
    draw(player, now, light) {
      if (!layer.visible || !pads) return;
      const t=Math.min(1,Math.max(0,(now-updateAt)/100));
      landmarks.visible=level>1 && !light;
      if (landmarks.visible) {
        const base=Math.floor(player.z/42);
        landmarks.children.forEach((m,i)=>{
          const z=(Math.floor(i/2)+base)*42;
          m.position.set(i%2?-16:16,10,z);
        });
      }
      const rows = [...points.values()];
      for (const r of rows) {
        r.at.lerpVectors(r.from,r.next,t);
        r.distance = Math.hypot(r.at.z-player.z,r.at.x-player.x);
      }
      rows.sort((a,b)=>a.distance-b.distance);
      for (const m of pool) m.visible=false;
      let k=0, n=0;
      for (const r of rows) {
        if (k < (light ? 3 : 12) && r.distance < (light ? 45 : 100)) {
          const avatar=roster.get(r.id);
          if (!models.has(avatar)) models.set(avatar,buildHead(characterById(avatar)));
          if (!pool[k]) { pool[k]=new THREE.Group(); layer.add(pool[k]); }
          const m=pool[k++];
          if (m.name !== avatar) {
            m.name=avatar; m.clear(); m.add(models.get(avatar).clone());
          }
          m.position.copy(r.at); m.visible=true;
        } else {
          pos.position.copy(r.at); pos.position.y+=1.1; pos.updateMatrix();
          markers.setMatrixAt(n++,pos.matrix);
        }
      }
      markers.count=n;
      markers.instanceMatrix.needsUpdate=true;
      for (const {m,k,i} of pads) {
        m.visible=Math.abs(m.position.z-player.z)<140 && !(k===1?used:k===3?collected:out).has(i);
        if (m.visible) m.rotation.y=now*.002;
      }
      for (const m of effects) m.visible=false;
      shots.forEach(([kind,x,z,x1,z1],i)=>{
        const type=kind===2?4:kind;
        if (!effects[i]) effects[i]=piece(type,layer);
        const m=effects[i];
        m.geometry=shapes[type]; m.material=paints[kind]; m.visible=true;
        m.position.set(x/100,1,z/100); m.scale.set(1,1,1); m.rotation.set(0,0,0);
        if (type===4) {
          m.position.set((x+x1)/200,1,(z+z1)/200);
          m.scale.z=Math.hypot(x1-x,z1-z)/100;
          m.rotation.y=Math.atan2(x1-x,z1-z);
        } else if (type===1) m.rotation.x=Math.PI/2;
      });
    },
  };
}
