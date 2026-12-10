import { fireGestures } from "./pilot-gestures.js";

const el=id=>document.getElementById(id);
const emit=(name,detail)=>document.dispatchEvent(new CustomEvent("lolnba-pilot-"+name,{detail}));
const control=(kind,x)=>emit("3d-control",{kind,x});
const cv=el("court3d");
const fullscreenGuest=document.body.hasAttribute("data-guest-race");
let latest, active=false;
document.addEventListener("lolnba-pilot-state",e=>{latest=e.detail;});

const aim=()=>latest?.room?.phase==="race";
const classifier=fireGestures({jump:()=>control("jump"),fire:()=>control("fire")});
let down=false, primary=null, secondary=null;
const steeringButtons=new Set();
addEventListener("keydown",e=>{
  if(aim()&&e.key==="ArrowDown"&&!e.target.matches?.("input,select,textarea")){down=true;if(active)e.preventDefault();}
});
addEventListener("keyup",e=>{
  if(e.key==="ArrowDown"){down=false;classifier.clear();}
});
addEventListener("blur",()=>{
  down=false;primary=null;secondary=null;steeringButtons.clear();classifier.clear();control("aim",0);
});
const touch=el("touch");
touch.addEventListener("pointerdown",e=>{
  if(e.pointerType==="mouse"||!["left","right"].includes(e.target.dataset.control))return;
  steeringButtons.add(e.pointerId);
});
for(const k of ["pointerup","pointercancel","lostpointercapture"]) touch.addEventListener(k,e=>{
  if(steeringButtons.delete(e.pointerId)&&!steeringButtons.size)classifier.clear();
});
const steering=()=>steeringButtons.values().next().value ?? (primary?.moving?primary.id:null);
cv.addEventListener("contextmenu",e=>e.preventDefault());
cv.addEventListener("pointerdown",e=>{
  if(!active||e.pointerType==="mouse"||!aim())return;
  e.preventDefault();
  cv.setPointerCapture(e.pointerId);
  const ref=steering();
  if(!primary&&!steeringButtons.size) {
    primary={id:e.pointerId,x:e.clientX,y:e.clientY,moving:false,anchor:e.clientX,at:e.timeStamp};
  } else if(ref!==null&&!secondary) {
    secondary={id:e.pointerId,x:e.clientX,y:e.clientY,ref,at:e.timeStamp};
  }
});
cv.addEventListener("pointermove",e=>{
  if(primary?.id!==e.pointerId)return;
  const p=primary, dx=e.clientX-p.x;
  if(Math.abs(dx)>10)p.moving=true;
  if(!p.moving)return;
  const range=38;
  p.anchor=Math.max(e.clientX-range,Math.min(e.clientX+range,p.anchor));
  control("aim",-(e.clientX-p.anchor)/range);
});
function release(e) {
  if(e.pointerType==="mouse")return;
  const validTap=p=>e.type==="pointerup"&&e.timeStamp-p.at<=250&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=13;
  if(secondary?.id===e.pointerId) {
    const p=secondary;secondary=null;
    if(e.type!=="pointerup")classifier.clear();
    else if(validTap(p))classifier.tap({at:e.timeStamp,steer:steering()===p.ref?p.ref:null,immediate:!!latest?.room?.purpleRelease});
  }
  if(primary?.id===e.pointerId) {
    const p=primary;primary=null;secondary=null;classifier.clear();control("aim",0);
    if(!p.moving&&validTap(p))classifier.tap({at:e.timeStamp,immediate:true});
  }
}
for(const k of ["pointerup","pointercancel","lostpointercapture"])cv.addEventListener(k,release);
cv.addEventListener("click",e=>{
  if(active&&aim()&&e.pointerType!=="touch"&&down)
    classifier.tap({at:e.timeStamp,steer:"down",canJump:false});
});

async function mount() {
  const [THREE,{Arena},{SIM},course,{rocketRampRise}]=await Promise.all([
    import("three"),import("../arena.js"),import("../shared/constants.js"),
    import("../shared/course.js"),import("../shared/rocket-mode.js"),
  ]);
  const reduced=matchMedia("(prefers-reduced-motion: reduce)");
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x0b1326);
  scene.fog=new THREE.Fog(0x0b1326,65,155);
  const renderer=new THREE.WebGLRenderer({canvas:cv,antialias:false,powerPreference:"high-performance"});
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.setPixelRatio(Math.min(devicePixelRatio,fullscreenGuest?1.25:1.5));
  const camera=new THREE.PerspectiveCamera(68,1,.1,200);
  camera.position.set(0,6,-12);camera.lookAt(0,2,18);
  scene.add(new THREE.HemisphereLight(0x9fc4ff,0x2a1d12,1.2));
  const sun=new THREE.DirectionalLight(0xffe7b8,1.6);
  sun.position.set(-18,40,-20);scene.add(sun);
  const arena=new Arena(scene);
  if(arena.checkpointRibbons?.length)arena.presentCheckpoint({visible:false});
  const mat=color=>new THREE.MeshBasicMaterial({color,toneMapped:false});
  const deck=new THREE.BoxGeometry(1.55,.44,2.15), head=new THREE.IcosahedronGeometry(.55,1);
  const crateGeo=new THREE.BoxGeometry(1.15,1.15,1.15), outline=new THREE.EdgesGeometry(crateGeo);
  const orb=new THREE.IcosahedronGeometry(.52,1), shellGeo=new THREE.DodecahedronGeometry(.58), cone=new THREE.ConeGeometry(.35,1.65,7);
  const beamGeo=new THREE.CylinderGeometry(.07,.07,1,6), yAxis=new THREE.Vector3(0,1,0);
  const flameGeo=new THREE.ConeGeometry(.26,1.6,7);flameGeo.rotateX(-Math.PI/2);
  const deckMat=mat(0x0a1754), botMat=mat(0x61d4b1), aiMat=mat(0xffc267), flame=mat(0x67ff6f), laser=mat(0x63ddff), turtle=mat(0x43dd74);
  const lockedRocket=mat(0xff792e), mystery=mat(0x492b86), mysteryEdge=new THREE.LineBasicMaterial({color:0xffd966});
  const racers=new Map(), items=new Map(), effects=new Map();
  // Miniatures are carried inventory from the server, never inferred from nearby boxes.
  const rackAssets={laser:[orb,laser],turtle:[shellGeo,turtle],rocket:[cone,lockedRocket]};
  const from=new THREE.Vector3(), to=new THREE.Vector3(), delta=new THREE.Vector3(), camGoal=new THREE.Vector3();
  let currentRoom=null, obs=null, sizeW=0,sizeH=0,idleRendered=false;
  function reset(map){for(const o of map.values()){scene.remove(o);o.userData.ownMat?.dispose();}map.clear();}
  function visible(map,key,make){
    let obj=map.get(key);
    if(!obj){obj=make();map.set(key,obj);scene.add(obj);}
    obj.visible=true;return obj;
  }
  const hidden=map=>{for(const o of map.values())o.visible=false;};
  function newRacer(r,colour) {
    const rig=new THREE.Group(), hmat=r.minion?botMat:r.aiRacer?aiMat:mat(colour);
    if(!r.minion&&!r.aiRacer)rig.userData.ownMat=hmat;
    const body=new THREE.Mesh(deck,deckMat);body.position.y=.27;rig.add(body);
    const face=new THREE.Mesh(head,hmat);face.position.y=.99;rig.add(face);
    const exhaust=new THREE.Mesh(flameGeo,flame);exhaust.position.set(0,.36,-1.68);rig.add(exhaust);rig.userData.exhaust=exhaust;
    const rack=new THREE.Group();
    rack.position.set(.9,1.23,-.15);rig.add(rack);
    for(const [kind,[shape,material]] of Object.entries(rackAssets)) {
      const sign=new THREE.Mesh(shape,material);sign.name=kind;sign.visible=false;sign.scale.setScalar(.53);
      if(kind==="rocket")sign.rotation.z=-Math.PI/5;
      rack.add(sign);
    }
    rig.userData.rack=rack;
    if(r.minion)rig.scale.setScalar(.67);
    return rig;
  }
  function pose(r,o,time,old,k) {
    const blend=old&&!r.falling&&!old.falling&&Math.abs(old.z-r.z)<12;
    const x=blend?THREE.MathUtils.lerp(old.x,r.x,k):r.x, y=blend?THREE.MathUtils.lerp(old.y,r.y,k):r.y;
    const z=blend?THREE.MathUtils.lerp(old.z,r.z,k):r.z;
    const rocket=course.ROCKET_PLATFORM;
    const ramp=r.rampGrounded&&Math.abs(x)<rocket.platformHalf
      && z>=rocket.z&&z<rocket.z+rocket.length&&!course.obstacleState(rocket,time).platform.dropped;
    o.position.set(x,y+(ramp?rocketRampRise(z):0),z);
    o.rotation.y=r.facing||0;
    o.userData.exhaust.visible=r.perfectBoost;
    for(const sign of o.userData.rack.children) {
      const index=r.armed.indexOf(sign.name);sign.visible=index>=0;sign.position.x=index*.56;
    }
  }
  function frame(now) {
    if(!active)return;
    requestAnimationFrame(frame);
    const view=latest, room=view?.room;
    if((!room&&!fullscreenGuest)||!cv.clientWidth||!cv.clientHeight)return;
    const resized=cv.clientWidth!==sizeW||cv.clientHeight!==sizeH;
    if(resized){
      sizeW=cv.clientWidth;sizeH=cv.clientHeight;renderer.setSize(sizeW,sizeH,false);camera.aspect=sizeW/sizeH;
      if(fullscreenGuest)camera.fov=sizeW<720?72:60;
      camera.updateProjectionMatrix();
    }
    if(!room){
      if(!idleRendered||resized){arena.update(0,0);renderer.render(scene,camera);idleRendered=true;}
      return;
    }
    idleRendered=false;
    const identity=room.id+":"+room.round?.number;
    if(currentRoom!==identity){currentRoom=identity;reset(racers);reset(items);reset(effects);obs=null;}
    if(obs?.view!==view)obs={view,prior:obs?.view,at:now};
    const k=reduced.matches?1:Math.min(1,(now-obs.at)/75);
    const svrTime=room.tick*SIM.dt;
    const self=room.racers.find(p=>p.id===view.self.id)||room.racers.find(p=>!p.dnf);
    const localZ=self?.z??0;
    const inView=z=>z>localZ-30&&z<localZ+155;
    arena.update(svrTime,localZ);
    hidden(racers);hidden(items);hidden(effects);
    const carMap=new Map((obs.prior?.room?.racers??[]).map(r=>[r.id,r]));
    const classes=new Map(room.roster.map(m=>[m.id,m.avatar]));
    for(const r of room.racers){
      if(r.dnf||!inView(r.z))continue;
      const colour=view.avatars.find(a=>a.id===classes.get(r.id))?.colour??0xb8ddff;
      pose(r,visible(racers,r.id,()=>newRacer(r,colour)),svrTime,carMap.get(r.id),k);
    }
    for(const p of room.crates) {
      if(!inView(p.z))continue;
      const o=visible(items,"rocket-crate-"+p.id,()=>{
        const g=new THREE.Group();g.add(new THREE.Mesh(crateGeo,mystery),new THREE.LineSegments(outline,mysteryEdge));
        return g;
      });
      o.position.set(p.x,1.05+(reduced.matches?0:Math.sin(now/300+p.id)*.13),p.z);
      o.rotation.y=reduced.matches?.65:now/1000;
    }
    for(const p of room.itemPads) {
      if(!inView(p.z))continue;
      const o=visible(items,p.kind+":"+p.z,()=>new THREE.Mesh(p.kind==="laser"?orb:shellGeo,p.kind==="laser"?laser:turtle));
      o.position.set(p.x,.85+(reduced.matches?0:Math.sin(now/280+p.z)*.17),p.z);
      if(!reduced.matches)o.rotation.set(0,now/900,p.kind==="laser"?.24:.08);
    }
    room.rockets.forEach((r)=>{
      if(!inView(r.z))return;
      const prev=obs.prior?.room?.rockets.find(p=>p.target===r.target);
      const x=prev?THREE.MathUtils.lerp(prev.x,r.x,k):r.x,z=prev?THREE.MathUtils.lerp(prev.z,r.z,k):r.z;
      const o=visible(effects,"rocket:"+r.target,()=>new THREE.Mesh(cone,lockedRocket));
      const target=room.racers.find(p=>p.id===r.target);
      o.position.set(x,1.8,z);
      delta.set((target?.x??x)-x,0,(target?.z??z+1)-z);
      if(delta.lengthSq()>0)o.quaternion.setFromUnitVectors(yAxis,delta.normalize());
    });
    room.turtles.slice(0,64).forEach((r,i)=>{
      if(!inView(r.z))return;
      const o=visible(effects,"turtle:"+i,()=>new THREE.Mesh(shellGeo,turtle));
      o.position.set(r.x,.54,r.z);if(!reduced.matches)o.rotation.set(now/135,now/180,0);
    });
    room.itemBeams.slice(0,64).forEach((b,i)=>{
      if(!inView(b.z)&&!inView(b.toZ))return;
      const o=visible(effects,"beam:"+i,()=>new THREE.Mesh(beamGeo,laser));
      from.set(b.x,1,b.z);to.set(b.toX,1,b.toZ);delta.subVectors(to,from);
      o.position.copy(from).lerp(to,.5);o.scale.y=delta.length();
      if(o.scale.y>0)o.quaternion.setFromUnitVectors(yAxis,delta.normalize());
    });
    const selfPose=self&&racers.get(self.id)?.position;
    if(selfPose) {
      camGoal.set(selfPose.x*.72,Math.max(0,selfPose.y)+6.6,selfPose.z-11.5);
      if(camera.position.distanceTo(camGoal)>25)camera.position.copy(camGoal);
      else camera.position.lerp(camGoal,reduced.matches?1:.25);
      camera.lookAt(selfPose.x*.78,Math.max(0,selfPose.y)+1.4,selfPose.z+17);
    }
    renderer.render(scene,camera);
  }
  const switchDisplay=enabled=>{
    active=enabled;
    cv.hidden=!enabled;el("court").hidden=enabled;
    el("three-instructions").hidden=!enabled;el("alternate-instructions").hidden=enabled;
    el("three-status").textContent=enabled?"3D private playtest · one authoritative race":
      "3D unavailable on this device. The same race is shown in 2D.";
    emit("3d-ready",enabled);
  };
  cv.addEventListener("webglcontextlost",e=>{e.preventDefault();switchDisplay(false);});
  switchDisplay(true);
  requestAnimationFrame(frame);
}
mount().catch(()=>{
  el("three-status").textContent="3D couldn’t load. The same race is shown in 2D.";
  emit("3d-ready",false);
});
