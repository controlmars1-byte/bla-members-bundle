import { test } from "node:test";
import assert from "node:assert/strict";
import { createPilot } from "../tournament/pilot.js";
import { PLAYER, SIM } from "../shared/constants.js";

function elapsedPilot(options) {
  let t = 0;
  const pilot = createPilot({now:()=>t,disconnectMs:90000,...options});
  return { pilot, jumpTo(ms){t=ms;pilot.advance();}, tick(n=1){for(let i=0;i<n;i++){t+=17;pilot.advance();}} };
}
const racer=(view,self)=>view.room.racers.find(r=>r.id===self);
test("hosted full field accelerates without input and continues the exact same cruise while steering",()=>{
  const trajectory = x=>{
    const f=elapsedPilot({populationSettings:true,keepCruiseAfterContact:true,spawnAt:()=>({x:7,z:3})});
    const user=f.pilot.join("Racer");
    f.jumpTo(14000);
    const original=f.pilot.state(user.token);
    f.tick(28);
    const first=f.pilot.state(user.token);
    if(x) f.pilot.apply(user.token,"input",{round:first.room.round.number,seq:1,x,jump:false,dive:false});
    f.tick(14);
    const last=f.pilot.state(user.token);
    return { before:racer(original,user.state.self.id), first:racer(first,user.state.self.id), last:racer(last,user.state.self.id),
      tickDiff:last.room.tick-first.room.tick, field:last.room.racers.length,
      minions:last.room.racers.filter(r=>r.minion).length };
  };
  const neutral=trajectory(0), steer=trajectory(.8);
  assert.equal(neutral.field,30);assert.equal(neutral.minions,12);
  assert.ok(neutral.first.z>neutral.before.z+4,"no throttle needed");
  assert.ok(steer.last.x>steer.first.x+.5);
  for(const t of [neutral,steer]) {
    assert.equal(t.last.falling,false);
    assert.ok(Math.abs((t.last.z-t.first.z)-PLAYER.baseSpeed*t.tickDiff*SIM.dt)<1e-8);
  }
  assert.equal(neutral.last.z,steer.last.z);
});

test("ordinary Minion contact no longer caps hosted cruise; private training behavior is unchanged",()=>{
  function run(keepCruiseAfterContact) {
    const f=elapsedPilot({populationSettings:true,keepCruiseAfterContact});
    const jo=f.pilot.join("Racer");
    f.jumpTo(14000);f.tick(33);
    const snapshot=f.pilot.state(jo.token);
    assert.ok(snapshot.room.racers.some(r=>r.minion));
    return racer(snapshot,jo.state.self.id).z;
  }
  const original=run(false), cruise=run(true);
  assert.ok(cruise>original+1,`${cruise} / ${original}`);
});

test("firing consumes the held pickup and displays a beam without reducing either kart's normal cruise",()=>{
  const {pilot,jumpTo,tick}=elapsedPilot({keepCruiseAfterContact:true,leaderPickups:false});
  const target=pilot.join("Ahead"), shooter=pilot.join("Laser");
  jumpTo(14000);
  const round=pilot.state(shooter.token).room.round.number;
  const step=()=>{tick();return pilot.state(shooter.token);};
  const steer=(who,seq,x,dive=false)=>pilot.apply(who.token,"input",{round,seq,x,dive});
  steer(target,1,0,true);steer(shooter,1,-1);
  let view;
  for(let i=0;i<21;i++){view=step();if(view.room.heldItem)break;}
  assert.equal(view.room.heldItem,"laser");
  steer(shooter,2,1);
  for(let i=0;i<40;i++){view=step();if(racer(view,shooter.state.self.id).x > -1.6)break;}
  const before=view;
  assert.equal(pilot.apply(shooter.token,"fire-item",{round,kind:"laser"}).fired,true);
  assert.equal(pilot.apply(shooter.token,"fire-item",{round,kind:"laser"}).fired,false);
  const after=step();
  assert.equal(after.room.heldItem,null);
  assert.equal(after.room.itemBeams.length,1);
  for(const who of [target,shooter]){
    const a=racer(before,who.state.self.id),b=racer(after,who.state.self.id);
    assert.equal(b.falling,false);
    assert.ok(b.z-a.z>=PLAYER.baseSpeed*(after.room.tick-before.room.tick)*SIM.dt-1e-8);
  }
});
