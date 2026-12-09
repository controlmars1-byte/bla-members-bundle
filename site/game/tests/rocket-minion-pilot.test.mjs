import test from "node:test";
import assert from "node:assert/strict";
import { createPilot } from "../tournament/pilot.js";
import { AVATAR_WINDOW_MS } from "../tournament/rooms.js";

test("a human collects a mystery pickup, hits the locked Minion leader and sees it respawn", () => {
  let time=0;
  const pilot=createPilot({ now:()=>time, minionsEnabled:true, finishZ:104, pickupLane:()=>0, disconnectMs:10_000 });
  const shooter=pilot.join("Shooter");
  const watcher=pilot.join("Watcher");
  time=AVATAR_WINDOW_MS;
  let view=pilot.state(shooter.token).room;
  assert.equal(view.crates.length,10);
  assert.equal(view.roster.length,2);
  assert.ok(view.racers.some(r=>r.minion));
  const round=view.round.number;
  assert.equal(pilot.apply(shooter.token,"fire-rocket",{round}).fired,false);
  for(let i=0;i<110&&!view.hasRocket;i++){
    time+=16;
    view=pilot.state(shooter.token).room;
  }
  assert.ok(view.hasRocket);
  assert.equal(view.crates.length,9);
  // Humans stay on the center approach; the bots avoid its rolling basketballs.
  // Wait for a real, still-running Minion to lead rather than forcing a position.
  for(let i=0;i<170;i++){
    const leader=view.racers.filter(r=>!r.dnf&&!r.finished&&r.y>=0).sort((a,b)=>b.z-a.z)[0];
    if(leader?.minion && leader.z>Math.max(...view.racers.filter(r=>!r.minion).map(r=>r.z)))break;
    time+=16;
    view=pilot.state(shooter.token).room;
  }
  const leader=view.racers.filter(r=>!r.dnf&&!r.finished&&r.y>=0).sort((a,b)=>b.z-a.z)[0];
  assert.equal(leader?.minion,true);
  // A client-supplied target is ignored. The server chooses the eligible leader.
  assert.equal(pilot.apply(shooter.token,"fire-rocket",{round,target:watcher.state.self.id}).fired,true);
  assert.equal(pilot.state(shooter.token).room.hasRocket,false);
  assert.equal(pilot.apply(shooter.token,"fire-rocket",{round}).fired,false);
  time+=360;
  view=pilot.state(shooter.token).room;
  const [projectile]=view.rockets;
  assert.ok(projectile.z>projectile.from.z);
  const target=view.racers.find(r=>r.id===projectile.target);
  assert.ok(target?.minion);
  assert.deepEqual(pilot.state(watcher.token).room.rockets,view.rockets);
  let reset=false;
  for(let i=0;i<100;i++){
    time+=16;
    const v=pilot.state(shooter.token).room.racers.find(r=>r.id===projectile.target);
    if(v.z<target.z/2) { reset=true; break; }
  }
  assert.ok(reset,"locked Minion returns to the course start after the hit");
});

test("independent rooms keep their own pickups; reusing an identity token preserves its race and progress",()=>{
  let time=0;
  const pilot=createPilot({ now:()=>time, minionsEnabled:true, finishZ:400, pickupLane:()=>0, disconnectMs:10_000 });
  const a=pilot.join("First");
  const b=pilot.join("Second");
  time=8_000;pilot.state(a.token);pilot.state(b.token);
  time=AVATAR_WINDOW_MS;
  const c=pilot.join("Other room");
  assert.equal(a.state.room.id,b.state.room.id);
  assert.notEqual(c.state.room.id,a.state.room.id);
  const start=pilot.state(a.token);
  pilot.apply(a.token,"input",{round:start.room.round.number,seq:1});
  time+=1000;
  const back=pilot.state(a.token);
  assert.equal(back.self.id,start.self.id);
  assert.equal(back.self.lastInputSeq,1);
  assert.equal(back.room.id,start.room.id);
  assert.equal(back.room.round.startedAt,start.room.round.startedAt);
  assert.ok(back.room.racers.find(r=>r.id===back.self.id).z>0);
  // Keep the first room alive through the second room's countdown.
  while(time<2*AVATAR_WINDOW_MS){
    time=Math.min(time+1500,2*AVATAR_WINDOW_MS);
    pilot.state(a.token);pilot.state(b.token);pilot.state(c.token);
  }
  const room1=pilot.state(a.token).room, room2=pilot.state(c.token).room;
  assert.notEqual(room1.round.startedAt,room2.round.startedAt);
  assert.ok(room1.crates.length<10);
  assert.equal(room2.crates.length,10);
  assert.equal(room2.rockets.length,0);
  assert.ok(room1.racers.every(r=>!room2.racers.some(s=>s.id===r.id)));
});
