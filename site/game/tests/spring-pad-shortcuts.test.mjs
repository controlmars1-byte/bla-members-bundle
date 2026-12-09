import test from "node:test";
import assert from "node:assert/strict";
import { COURSE, FINISH_Z, HALFWAY_CHECKPOINT, ROCKET_PLATFORM, START_SPAWN, groundAt, obstacleState, isSafeRespawnPoint } from "../shared/course.js";
import { PLAYER, SIM } from "../shared/constants.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";
import { SPRING_SHORTCUT_TICKS, SPRING_SHORTCUT_INITIAL_SPEED } from "../shared/spring-shortcut.js";

const sets = COURSE.filter(o => o.type === "spring-pads");
const I = { x: 0, forward: 0, jump: false, dive: false };
const place = (pad, seed, checkpointReached = false) =>
  Object.assign(makePlayerState("bloop", seed), { x: pad.x, z: pad.z - .4, vz: PLAYER.baseSpeed, checkpointReached });

test("each seeded crossing has one random red, one distinct green, and three blue pads; roles don't flicker", () => {
  const redPositions = new Set();
  for (const def of sets) for (let seed = 0; seed < 100; seed++) {
    const roles = obstacleState(def, 0, seed).pads.map(p => p.role);
    assert.deepEqual(roles, obstacleState(def, 200, seed).pads.map(p => p.role));
    assert.equal(roles.filter(r=>r==="red").length,1);
    assert.equal(roles.filter(r=>r==="green").length,1);
    assert.equal(roles.filter(r=>r==="blue").length,3);
    redPositions.add(roles.indexOf("red"));
  }
  assert.equal(redPositions.size, 4);
});

test("red contact triggers the ordinary safe respawn before and after halfway; blue stays an ordinary spring", () => {
  for (const def of [sets[0], sets[5]]) {
    const seed=21, past=def.z>HALFWAY_CHECKPOINT.ribbonZ, pads=obstacleState(def,0,seed).pads;
    const p=place(pads.find(p=>p.role==="red"),seed,past);
    assert.deepEqual(stepPlayer(p,I,0),["hit:red-pad","fall"]);
    let recovered=false;
    for(let i=1;i<90;i++)if(stepPlayer(p,I,i*SIM.dt).includes("respawn")){recovered=true;break}
    assert.equal(recovered,true);
    assert.equal(p.padSeed,seed);
    assert.deepEqual({x:p.x,z:p.z}, past ? HALFWAY_CHECKPOINT.spawn : START_SPAWN);
    const blue=place(pads.find(p=>p.role==="blue"),seed,past);
    assert.deepEqual(stepPlayer(blue,I,0),["spring"]);
    assert.equal(blue.springShortcut,null);
  }
});

test("every green launch lasts 1.75 seconds, starts at 10x, lands safely after at most two hazards, and preserves the final ramp", () => {
  assert.equal(SPRING_SHORTCUT_TICKS*SIM.dt,1.75);
  assert.equal(SPRING_SHORTCUT_INITIAL_SPEED,PLAYER.baseSpeed*10);
  for (const def of sets) for(const seed of [1,11,101,2001]) {
    const pad=obstacleState(def,0,seed).pads.find(p=>p.role==="green");
    const p=place(pad,seed,def.z>HALFWAY_CHECKPOINT.ribbonZ);
    assert.deepEqual(stepPlayer(p,I,0),["spring-shortcut"],def.id);
    assert.equal(p.vz,SPRING_SHORTCUT_INITIAL_SPEED);
    assert.ok(p.springShortcut.skipped<=2);
    assert.ok(p.springShortcut.targetZ<FINISH_Z);
    let prior=p.z;
    for(let i=1;i<=SPRING_SHORTCUT_TICKS;i++){
      const events=stepPlayer(p,I,i*SIM.dt);
      assert.ok(p.z>prior);prior=p.z;
      assert.equal(p.falling,false);
      assert.equal(p.rocketTicks,0);
      if(i<SPRING_SHORTCUT_TICKS){assert.ok(p.y>0);assert.ok(!events.includes("land"));}
      else assert.ok(events.includes("land"));
    }
    assert.equal(p.y,0);
    assert.equal(p.grounded,true);
    assert.equal(p.springShortcut,null);
    assert.ok(isSafeRespawnPoint(p));
    assert.ok(groundAt(p.x,p.z,1.75));
    if(def===sets.at(-1))assert.ok(p.z<ROCKET_PLATFORM.z);
  }
});
