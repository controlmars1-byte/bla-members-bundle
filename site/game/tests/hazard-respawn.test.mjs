import test from "node:test";
import assert from "node:assert/strict";
import { COURSE, START_SPAWN, HALFWAY_CHECKPOINT, obstacleState, groundAt } from "../shared/course.js";
import { PLAYER, SIM } from "../shared/constants.js";
import { ROCKET_BLOCKS, ROCKET_TRIGGER_Z } from "../shared/rocket-mode.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";

const IDLE = { x: 0, forward: 0, jump: false, dive: false };
const hazard = (type, past) => COURSE.find(o => o.type === type && (o.z > HALFWAY_CHECKPOINT.ribbonZ) === past);
const poses = [
  ["ball", "rolling-balls", 0, ({balls:[b]}) => [b.x,b.z]],
  ["hoop", "rotating-hoops", 0, ({hoops:[h]}) => [h.x+h.radius,h.z]],
  ["net", "swinging-nets", 0, ({nets:[n]}) => [n.x,n.z]],
  ["backboard", "moving-backboard", 0, ({board:b}) => [b.x+2.2,b.z]],
  ["sneaker", "sneaker-cannon", 0.2, ({shots:[s]}) => [s.x,s.z]],
];

function contact(p, hit, clock, spawn) {
  const before = [p.x,p.z];
  const events = stepPlayer(p, IDLE, clock);
  assert.deepEqual(events, [hit,"fall"]);
  assert.equal(p.hits,1);
  assert.equal(p.falling,true);
  assert.equal(p.falls,0);
  assert.deepEqual([p.x,p.z],before,"no old knockback before the BENCHED view");
  assert.equal(p.rocketTicks,0,"airborne boost cannot last through a contact");
  for(let i=1;i<90&&!events.includes("respawn");i++) events.push(...stepPlayer(p, IDLE, clock+i*SIM.dt));
  assert.deepEqual(events,[hit,"fall","respawn"]);
  assert.equal(p.falling,false);
  assert.equal(p.hits,1);
  assert.equal(p.falls,1);
  assert.equal(p.finished,false);
  assert.deepEqual({x:p.x,z:p.z},spawn);
  assert.equal(p.y,PLAYER.respawnHeight);
  assert.ok(groundAt(p.x,p.z,clock));
}

for(const past of [false,true]) {
  test(`genuine hits on ${past ? "late" : "early"} rolling balls, hoops, nets, boards and sneakers respawn safely`,()=>{
    for(const [kind,type,time,xy] of poses) {
      const o=hazard(type,past);
      assert.ok(o,type);
      const t=time+(past?120:0);
      // Pick an actual fixture from this hazard's live pose. Use all event predicates
      // as-is; an earlier stun does not turn genuine physical contact harmless.
      const angleTime = kind==="hoop" || kind==="sneaker" ? time : t;
      const [x,z]=xy(obstacleState(o,angleTime));
      const p=Object.assign(makePlayerState("bloop"),{x,z,checkpointReached:past,stun:0.2});
      contact(p,"hit:"+kind,angleTime,past?HALFWAY_CHECKPOINT.spawn:START_SPAWN);
      assert.equal(p.checkpointReached,past);
    }
  });
}

test("a swept, genuine basketball rack hit cancels the active boost and retains its one-shot flag",()=>{
  const rack=ROCKET_BLOCKS[0];
  const p=Object.assign(makePlayerState("bloop"),{x:rack.x,z:rack.z,
    checkpointReached:true,rocketTicks:16,rocketUsed:true,stun:0.2});
  contact(p,"hit:rocket-block",130,HALFWAY_CHECKPOINT.spawn);
  assert.equal(p.rocketUsed,true);
  Object.assign(p,{x:0,y:0,z:ROCKET_TRIGGER_Z-0.18,grounded:true,stun:0,vz:PLAYER.baseSpeed});
  assert.ok(!stepPlayer(p,IDLE,130).includes("rocket"));
});

test("existing dive, open board gap, and spring pad are still valid counterplay",()=>{
  for(const [kind,type,t,xy] of poses.filter(([kind])=>kind==="net"||kind==="sneaker")){
    const o=hazard(type,false);
    const [x,z]=xy(obstacleState(o,t));
    const p=Object.assign(makePlayerState("bloop"),{x,z});
    const e=stepPlayer(p,{...IDLE,dive:true},t);
    assert.ok(e.includes("dive"),kind);
    assert.equal(p.falling,false,kind);
  }
  const {board:b}=obstacleState(hazard("moving-backboard",false),0);
  const clear=Object.assign(makePlayerState("bloop"),{x:b.x,z:b.z});
  assert.deepEqual(stepPlayer(clear,IDLE,0),[]);
  const {pads:[pad]}=obstacleState(hazard("spring-pads",false),0);
  const spring=Object.assign(makePlayerState("bloop"),{x:pad.x,z:pad.z});
  assert.deepEqual(stepPlayer(spring,IDLE,0),["spring"]);
  assert.equal(spring.falling,false);
});
