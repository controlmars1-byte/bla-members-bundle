import { FINISH_Z, DISTRICT_LENGTH, DISTRICT_NAMES, isSafeRespawnPoint } from "../shared/course.js";
import { ROCKET_PICKUP_LIMIT } from "./leader-pickup.js";

// Give each of ten districts distinct pickup lanes and longitudinal spacing.
// Every point is selected on a safe lane, not at any race/checkpoint spawn.
export function playtestPickupSites(finishZ, pickupLane = id => [-3.5, 3.5, 0][(id - 1) % 3], leaderPickups = true) {
  if (finishZ !== FINISH_Z) {
    const open = [];
    for (let z=3;z<finishZ-3;z+=1.75) if(isSafeRespawnPoint({x:0,z}))open.push(z);
    const len=Math.min(ROCKET_PICKUP_LIMIT,open.length);
    const crates=Array.from({length:leaderPickups?len:0},(_,i)=>({id:i+1,x:pickupLane(i+1),
      z:open[Math.floor((i+.5)*open.length/len)]}));
    const items=open.filter(z=>!crates.some(c=>Math.abs(c.z-z)<.8)).filter((_,i)=>i%4===0)
      .map((z,i)=>({kind:i%2?"turtle":"laser",x:[-3,3,0][i%3],z}));
    return {crates,items};
  }
  const crates=[],items=[];
  const laserSectors=new Set([0,2,4,5,7,9]);
  const offsets=[46,103,153,210,263,310,348];
  for (let district=0;district<DISTRICT_NAMES.length;district++) {
    const kinds=["turtle","rocket","turtle",laserSectors.has(district)?"laser":null,"turtle","turtle","turtle"];
    const order=kinds.flatMap((kind,index)=>kind?[{kind,wanted:offsets[index]}]:[]);
    const candidates=[];
    for(let offset=42;offset<=374;offset++) {
      const z=district*DISTRICT_LENGTH+offset;
      const set=[-4,0,4].filter(x=>isSafeRespawnPoint({x,z}));
      if (set.length) candidates.push({offset,z,set});
    }
    // Choose the least-shifted placement that keeps every pickup separated
    // by at least 18m. Future course changes fail closed until revalidated.
    const cache=new Map();
    function visit(slot,last) {
      if(slot===order.length)return {score:0,sites:[]};
      const key=slot+":"+last;
      if(cache.has(key))return cache.get(key);
      let best;
      for(const c of candidates) {
        if(c.offset<last+18)continue;
        const rest=visit(slot+1,c.offset);
        const score=rest&&rest.score+(c.offset-order[slot].wanted)**2;
        if(!rest||best&&score>=best.score)continue;
        const pick=[-4,4,0][(district+slot)%3];
        const x=c.set.includes(pick)?pick:c.set[0];
        best={score,sites:[{x,z:c.z},...rest.sites]};
      }
      cache.set(key,best);
      return best;
    }
    const chosen=visit(0,0);
    if (!chosen) throw new Error("Unplaced private playtest pickups in district "+(district+1));
    for(let slot=0;slot<order.length;slot++){
      const {kind}=order[slot],site=chosen.sites[slot];
      if(kind==="rocket") crates.push({id:district+1,...site});
      else items.push({kind,...site});
    }
  }
  return {crates,items};
}

// Authoritative item impacts interrupt scripted travel before the shared
// fall logic runs. The normal simulation still owns fall timing and spawn.
export function benchRaceItemTarget({ sim }) {
  sim.courtLiftId = null;
  sim.springShortcut = null;
  sim.purpleFlight = null;
  sim.falling = true;
  sim.grounded = false;
  sim.vy = 0;
}
