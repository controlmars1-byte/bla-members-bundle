import test from "node:test";
import assert from "node:assert/strict";
import { flameVolumes, rocketRackFlameVolumes, touchesFlameVolume } from "../shared/flame-hazards.js";
import { COURSE, HALFWAY_CHECKPOINT, START_SPAWN, obstacleState, obstacleLabelAt, isSafeRespawnPoint } from "../shared/course.js";
import { PLAYER, SIM } from "../shared/constants.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";

const IDLE = {x:0,forward:0,jump:false,dive:false};
const first = (type,past=false) => COURSE.find(o => o.type===type && (o.z>HALFWAY_CHECKPOINT.ribbonZ)===past);
const bodyAt = (x,y,z) => Object.assign(makePlayerState("bloop"), {x,y,z,grounded:y===0});

for(const past of [false,true]) {
  test("visible rolling flame outside the old basketball body resets " + (past?"to halfway":"to the start"),()=>{
    const def=first("rolling-balls",past), t=0;
    const state=obstacleState(def,t), volume=flameVolumes(def,state)[0], ball=state.balls[0];
    const p=bodyAt(ball.x+ball.radius+PLAYER.radius+0.04,volume.y-PLAYER.radius,volume.z);
    p.checkpointReached=past;
    const gapToOldBody=Math.hypot(p.x-ball.x,p.y+PLAYER.radius-ball.y,p.z-ball.z);
    assert.ok(gapToOldBody>PLAYER.radius+ball.radius);
    assert.ok(touchesFlameVolume(p,volume));
    const halo=bodyAt(ball.x+volume.radius+PLAYER.radius+0.04,volume.y-PLAYER.radius,volume.z);
    assert.ok(flameVolumes(def,state).every(v=>!touchesFlameVolume(halo,v)));
    assert.deepEqual(stepPlayer(halo,IDLE,t),[]);
    const events=stepPlayer(p,IDLE,t);
    assert.deepEqual(events,["hit:ball","fall"]);
    for(let i=1;i<90&&!events.includes("respawn");i++) events.push(...stepPlayer(p,IDLE,t+i*SIM.dt));
    assert.deepEqual(events,["hit:ball","fall","respawn"]);
    const spawn=past?HALFWAY_CHECKPOINT.spawn:START_SPAWN;
    assert.deepEqual({x:p.x,z:p.z},spawn);
    assert.ok(isSafeRespawnPoint(spawn));
    assert.equal(p.checkpointReached,past);
  });
}

test("the raised firebursts physically miss a low dive but hit a standing runner",()=>{
  const o=first("sneaker-cannon"), t=0.2, state=obstacleState(o,t), [core]=flameVolumes(o,state);
  const stand=bodyAt(core.x,0,core.z), low={...stand,dive:0.35};
  assert.equal(touchesFlameVolume(stand,core),true);
  assert.equal(touchesFlameVolume(low,core),false);
  assert.deepEqual(stepPlayer(stand,IDLE,t),["hit:sneaker","fall"]);
  assert.deepEqual(stepPlayer(low,IDLE,t),[]);
  assert.ok([...Array(120)].some((_,i)=>{
    const s=obstacleState(o,i*SIM.dt);
    return s.shots.some(sh=>!sh.active) && flameVolumes(o,s).length===2*s.shots.filter(sh=>sh.active).length;
  }));
});

test("safe architecture is not given invisible flame cores; the moving ball cue is clear on both sides",()=>{
  for(const type of ["shot-clock-platform","disappearing-tiles","spring-pads"]) {
    const def=first(type);
    assert.deepEqual(flameVolumes(def,obstacleState(def,1)),[]);
  }
  assert.equal(rocketRackFlameVolumes().length,2);
  const o=first("rolling-balls");
  assert.equal(PLAYER.baseSpeed,29.1);
  assert.equal(obstacleLabelAt(o.z-30),"FIREBALLS · SIDELINES OPEN");
  for(let i=0;i<900;i++){
    const state=obstacleState(o,i*SIM.dt);
    const volumes=flameVolumes(o,state);
    for(const v of volumes) for(const side of [-1,1]) {
      assert.equal(touchesFlameVolume(bodyAt(side*(SIM.laneHalfWidth-0.67),0,v.z),v),false);
    }
  }
});
