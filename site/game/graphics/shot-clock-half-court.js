// Cosmetic art for ordinary Shot-Clock decks. No geometry participates in collisions.
import { ROCKET_PLATFORM_ID } from "../shared/rocket-mode.js";

// The existing purple bank-shot feature is intentionally tied to this deck.

export const HALF_COURT_PLATFORM_ID = "d4-o8";

export function usesHalfCourtArt(def) {
  return def.type === "shot-clock-platform" && def.id !== ROCKET_PLATFORM_ID;
}

export function halfCourtPlan({ platformHalf, length }) {
  const x = platformHalf - .45, near=.55, far=length-.6, hoopZ=far-2.1;
  const xKey=Math.min(2.45,x*.4), freeThrowZ=hoopZ-4.1;
  const outerR=Math.min(6.45,x-.4), innerR=1.65, lines=[];
  const ln=(a,b,c,d)=>lines.push([a,b,c,d]);
  const arc=(cx,cz,r,from,to,n)=>{
    for(let i=0;i<n;i++){const a=from+(to-from)*i/n,b=from+(to-from)*(i+1)/n;
      ln(cx+r*Math.cos(a),cz+r*Math.sin(a),cx+r*Math.cos(b),cz+r*Math.sin(b));}
  };
  ln(-x,near,x,near);ln(-x,far,x,far);ln(-x,near,-x,far);ln(x,near,x,far);
  // Half-court line, key, free-throw semicircle and three-point arc.
  arc(0,near,1.6,0,Math.PI,18);
  ln(-xKey,far,-xKey,freeThrowZ);ln(xKey,far,xKey,freeThrowZ);ln(-xKey,freeThrowZ,xKey,freeThrowZ);
  arc(0,freeThrowZ,innerR,Math.PI,2*Math.PI,24);
  arc(0,hoopZ,outerR,Math.PI,2*Math.PI,38);
  ln(-outerR,hoopZ,-outerR,far);ln(outerR,hoopZ,outerR,far);
  return {lines,near,far,hoopZ,outerR,innerR,freeThrowZ,xKey};
}

export function makeShotClockHalfCourt(THREE, def, laneHalfWidth) {
  const plan=halfCourtPlan(def);
  const makeMat=(color,side=THREE.FrontSide)=>new THREE.MeshBasicMaterial({color,toneMapped:false,side});
  const paint=makeMat(0xffdf88,THREE.DoubleSide), white=makeMat(0xfff6d9), dark=makeMat(0x283244);
  const walnut=makeMat(0x493021), warning=makeMat(0x722d2f), fenceMat=new THREE.LineBasicMaterial({color:0x9b9fac});
  const rimMat=makeMat(0xff7836), glass=makeMat(0x7c95a9);
  const floor=new THREE.Group();floor.name="Dropping half-court paint";floor.position.z=def.z;
  const fixed=new THREE.Group();fixed.name="Fixed outside fences";fixed.position.z=def.z;
  const put=(g,geo,m,x,y,z,name)=>{
    const obj=new THREE.Mesh(geo,m);obj.position.set(x,y,z);obj.name=name;g.add(obj);return obj;
  };
  const wood=new THREE.InstancedMesh(new THREE.BoxGeometry(1,.008,1,1,1,8),walnut,12);
  const m=new THREE.Matrix4(), color=new THREE.Color();
  for(let i=0;i<12;i++){
    const w=def.platformHalf/6;wood.setMatrixAt(i,m.makeScale(w-.018,1,def.length-.04).setPosition(-def.platformHalf+w*(i+.5),.004,def.length/2));
    wood.setColorAt(i,color.set(i%3===0?"#efbb87":"#fff0cc"));
  }
  wood.name="Half-court wood grain strips";floor.add(wood);
  const positions=[];
  // Long lines are cut into short ones so they follow the bends of the loop.
  const short=plan.lines.flatMap(([x,z,xx,zz])=>{const n=Math.max(1,Math.ceil(Math.abs(zz-z)/4)),at=(a,b,i)=>a+(b-a)*i/n;
    return Array.from({length:n},(_,i)=>[at(x,xx,i),at(z,zz,i),at(x,xx,i+1),at(z,zz,i+1)]);});
  for(const [x,z,xx,zz] of short){
    const mag=Math.hypot(xx-x,zz-z), a=.08*(zz-z)/mag,b=-.08*(xx-x)/mag;
    const A=[x+a,.016,z+b],B=[x-a,.016,z-b],C=[xx-a,.016,zz-b],D=[xx+a,.016,zz+b];
    positions.push(...A,...B,...C,...A,...C,...D);
  }
  put(floor,new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(positions,3)),paint,0,0,0,"Inner and outer half-court arcs");
  const poleZ=def.length+1.2, boardZ=plan.hoopZ+.95;
  put(floor,new THREE.CylinderGeometry(.13,.2,3.65,8),dark,0,1.825,poleZ,"Centered hoop support pole");
  put(floor,new THREE.BoxGeometry(.16,.16,poleZ-boardZ),dark,0,3.55,(poleZ+boardZ)/2,"Backboard support arm");
  put(floor,new THREE.BoxGeometry(2.6,1.45,.13),white,0,3.68,boardZ,"Basketball backboard");
  put(floor,new THREE.BoxGeometry(2.39,1.24,.03),glass,0,3.68,boardZ-.08,"Backboard inset");
  const target=new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute([
    -.46,3.29,boardZ-.10,.46,3.29,boardZ-.10,.46,3.29,boardZ-.10,.46,3.86,boardZ-.10,
    .46,3.86,boardZ-.10,-.46,3.86,boardZ-.10,-.46,3.86,boardZ-.10,-.46,3.29,boardZ-.10,
  ],3)),new THREE.LineBasicMaterial({color:0xfff6d9}));floor.add(target);
  const rim=put(floor,new THREE.TorusGeometry(.48,.052,6,20),rimMat,0,3.08,plan.hoopZ,"Basketball rim");
  rim.rotation.x=-Math.PI/2;
  const net=put(floor,new THREE.CylinderGeometry(.43,.26,.44,10,1,true),new THREE.MeshBasicMaterial({color:0xfff6de,wireframe:true,transparent:true,opacity:.75}),0,2.82,plan.hoopZ,"Basketball net");
  const art=[];
  const seg=(x,y,z,xx,yy,zz)=>art.push(x,y,z,xx,yy,zz);
  for(const side of [-1,1]){
    const x=side*(laneHalfWidth+.28);
    for(let z=0;z<=def.length;z+=3){
      seg(x,0,z,x,2.07,z);
      const end=Math.min(def.length,z+3);
      seg(x,.2,z,x,.2,end);seg(x,1.7,z,x,1.7,end);
      for(let j=z;j<end-.12;j+=.5){seg(x,.24,j,x,1.64,Math.min(end,j+.44));seg(x,1.64,j,x,.24,Math.min(end,j+.44));}
    }
    for(let z=0;z<def.length-.4;z+=.7){
      seg(x,1.9,z,x,2.05,z+.2);seg(x,2.05,z+.2,x,1.9,z+.4);
      seg(x,1.9,z+.4,x,2.05,z+.6);
    }
  }
  const wire=new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position",new THREE.Float32BufferAttribute(art,3)),fenceMat);
  wire.name="Decorative barbed side fences outside both safe bridges";fixed.add(wire);
  const glow=put(fixed,new THREE.BoxGeometry(1.22,.19,.08),rimMat,0,4.56,boardZ-.13,"Shot-clock drop warning light");
  return {floor,fixed,update(state){
    floor.position.y=state.yOffset;
    wood.material=state.warning?warning:walnut;
    glow.visible=state.warning||state.dropped;
  }};
}
