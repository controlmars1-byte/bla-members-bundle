import test from "node:test";
import assert from "node:assert/strict";
import { COURSE, START_SPAWN, obstacleState, resolveObstacles } from "../shared/course.js";
import { PLAYER, SIM } from "../shared/constants.js";
import { makePlayerState, stepPlayer } from "../shared/sim.js";

const def = COURSE.find(o => o.type === "disappearing-tiles");
const noInput = { x: 0, forward: 0, jump: false, dive: false };

test("exactly the first two screen-left tiles are lava; all other tile timings/lane geometry remain identical", () => {
  assert.deepEqual(obstacleState(def, 0).tiles.filter(t => t.lava).map(({x,z,size}) => ({x,z,size})), [
    {x:10.5,z:def.z + 1.5,size:3}, {x:10.5,z:def.z + 4.5,size:3},
  ]);
  const baseline = { ...def, lavaCells: [] };
  for (let frame=0;frame<5*60;frame++) {
    const t=frame*SIM.dt;
    const old=obstacleState(baseline,t).tiles, next=obstacleState(def,t).tiles;
    for (let i=0;i<next.length;i++) {
      if (!def.lavaCells.includes(i)) assert.deepEqual(next[i],old[i]);
      else { assert.equal(next[i].visible,true); assert.equal(next[i].warn,false); }
    }
  }
});

test("each hot slab resets on grounded contact; the approach and space above the flames do not", () => {
  for (const z of [def.z + 1.5, def.z + 4.5]) {
    const p=Object.assign(makePlayerState("bloop"),{x:10.5,z});
    const events=stepPlayer(p,noInput,0);
    assert.ok(events.includes("fall"));
    assert.equal(p.falling,true);
    for(let frame=1;frame<60&&!events.includes("respawn");frame++) events.push(...stepPlayer(p,noInput,frame*SIM.dt));
    assert.equal(events.filter(e=>e==="respawn").length,1);
    assert.deepEqual({x:p.x,z:p.z},START_SPAWN);
    assert.equal(p.falls,1);
    for (const x of [2.99, -1.5, -4.5]) {
      const other=Object.assign(makePlayerState("bloop"),{x,z});
      const index=Math.floor((z-def.z)/def.tileSize)*def.cols+Math.floor((x+SIM.laneHalfWidth)/def.tileSize);
      const visibleTime=Array.from({length:180},(_,i)=>i*SIM.dt)
        .find(t=>obstacleState(def,t).tiles[index].visible);
      assert.ok(Number.isFinite(visibleTime));
      assert.deepEqual(resolveObstacles(other,visibleTime),[]);
    }
  }
  const air=Object.assign(makePlayerState("bloop"), {x:10.5,z:def.z + 3.4,y:1.4,grounded:false});
  assert.deepEqual(stepPlayer(air,noInput,0),[]);
  const advance=Object.assign(makePlayerState("bloop"), {x:10.5,z:def.z-1.15});
  assert.deepEqual(stepPlayer(advance,noInput,0),[]);
});

test("a jump clears the left lava, and the marked far-right route crosses the entire section", () => {
  const jump=Object.assign(makePlayerState("bloop"),{x:10.5,z:def.z - 1,vz:PLAYER.baseSpeed});
  for(let i=0;i<60 && jump.z<=def.z + 6;i++) {
    const e=stepPlayer(jump,{...noInput,jump:i===0},i*SIM.dt);
    assert.ok(!e.includes("fall"));
  }
  assert.ok(jump.z>def.z + 6);

  const right=Object.assign(makePlayerState("bloop"),{x:-10.5,z:def.z - 8,vz:PLAYER.baseSpeed});
  for(let i=0;i<300 && right.z<def.z+def.length+2;i++) {
    const e=stepPlayer(right,noInput,0.2+i*SIM.dt);
    assert.ok(!e.includes("fall"));
  }
  assert.ok(right.z>=def.z+def.length+2);
  assert.equal(right.x,-10.5);
});
