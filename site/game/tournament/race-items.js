// Fictional kart-race pickups. Round-local server state only.
const WIDTH = 12;
const LASER_TICKS = 72;
const PICKUP_COOLDOWN = 300;
const BALL_STEP = 0.95;
const MAX_TURTLE_TICKS = 180;
const FREE_TURTLE_TICKS = 60;
const TURTLE_RADIUS = 1.15;
const active = r => r && !r.dnf && !r.sim.finished && !r.sim.falling;
const types = new Set(["laser", "turtle"]);
const crosses = (p, previousZ, sim) => previousZ < p.z && p.z <= sim.z && Math.abs(sim.x-p.x) < 1.35;

// Online heats use homing turtles. The offline ricochet pilot stays independent.
export function makeRaceItems({ bench, slow, halfWidth = WIDTH, finishZ, sites, takes = crosses, aimed = false,
    turtleRoll = () => Math.floor(Math.random() * 10) }) {
  const charges = new Map(), turtles = [], beams = [];
  const pads = sites.map(p => ({ ...p, readyTick: 0 }));
  const sorted = pads.every((p, i) => !i || p.z >= pads[i - 1].z);
  const bucketCount = sorted ? ((Math.ceil(finishZ || 4096) + 64) >> 5) + 1 : 0;
  const padBuckets = sorted ? new Array(bucketCount).fill(null) : null;
  if (sorted) {
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (!types.has(p.kind)) continue;
      const b = Math.max(0, Math.min(bucketCount - 1, Math.floor(p.z) >> 5));
      if (!padBuckets[b]) padBuckets[b] = [p];
      else padBuckets[b].push(p);
    }
  }
  function collect(r, previousZ, tick) {
    if (!active(r) || r.bot || !r.sim.grounded || charges.has(r.id)) return false;
    let box = null;
    if (sorted) {
      const zMin = previousZ < r.sim.z ? previousZ : r.sim.z;
      const zMax = previousZ > r.sim.z ? previousZ : r.sim.z;
      const b0 = Math.max(0, Math.floor(zMin - 2) >> 5);
      const b1 = Math.min(bucketCount - 1, Math.floor(zMax + 2) >> 5);
      outer: for (let b = b0; b <= b1; b++) {
        const list = padBuckets[b];
        if (!list) continue;
        for (let i = 0; i < list.length; i++) {
          const p = list[i];
          if (p.readyTick <= tick && takes(p, previousZ, r.sim)) { box = p; break outer; }
        }
      }
    } else {
      for (let i = 0; i < pads.length; i++) {
        const p = pads[i];
        if (p.readyTick <= tick && types.has(p.kind) && takes(p, previousZ, r.sim)) { box = p; break; }
      }
    }
    if (!box) return false;
    box.readyTick = tick + PICKUP_COOLDOWN;
    charges.set(r.id, box.kind);
    return true;
  }
  // Compare positions on the track. Jump height changes the flight, never the
  // ranking. A racer leaving the field or gaining protection loses the lock.
  const eligible = (r, owner, tick) => r?.sim && r.id !== owner && active(r) &&
    Number.isFinite(r.sim.x) && Number.isFinite(r.sim.z) && Number.isFinite(r.sim.y) &&
    (r.tick ?? tick) >= (r.sim.clearUntil ?? 0) && (r.tick ?? tick) >= (r.impactUntil ?? 0);
  function nearest(from, owner, racers, tick) {
    let best = null, distance = Infinity;
    for (const r of racers) {
      if (!eligible(r, owner, tick)) continue;
      const d = (r.sim.x-from.x)**2 + (r.sim.z-from.z)**2;
      if (d < distance || (d === distance && r.id < best.id)) { distance = d; best = r; }
    }
    return best;
  }
  function guide(p, target, remaining) {
    const goal = target.sim;
    p.dx = (goal.x + p.offset - p.x) / remaining;
    p.dy = (goal.y - p.y) / remaining;
    p.dz = (goal.z - p.z) / remaining;
  }
  function fire(shooter, racers, kind, tick) {
    if (!active(shooter) || shooter.bot || !types.has(kind) || charges.get(shooter.id) !== kind) return false;
    if (kind === "laser") {
      const { x, y, z } = shooter.sim;
      const target = racers.filter(r => active(r) && r.id !== shooter.id &&
        r.sim.z > z && r.sim.z-z <= 26 && Math.abs(r.sim.x-x) < 2 &&
        Math.abs(r.sim.y-y) < 1.4).sort((a,b) => a.sim.z-b.sim.z || a.id.localeCompare(b.id))[0];
      if (target) {
        slow(target, tick+LASER_TICKS, shooter.id);
        beams.push({ x,z,toX:target.sim.x,toZ:target.sim.z,expires:tick+7 });
      // Online with no rival left to aim at: the beam still fires, straight ahead, and touches nobody.
      } else if (aimed && !racers.some(r => eligible(r, shooter.id, tick))) {
        beams.push({ x,z,toX:x,toZ:z+26,expires:tick+7 });
      } else return false;
    } else if (aimed) {
      const target = nearest(shooter.sim, shooter.id, racers, tick);
      const { x, y, z } = shooter.sim;
      if (!target) {
        // Nobody to home in on: it rolls straight ahead (or to the steering side), then is gone. It never hits anybody.
        const dx = shooter.input?.x < 0 ? -0.2 : shooter.input?.x > 0 ? 0.2 : 0;
        turtles.push({owner:shooter.id, target:null, free:true, x, y, z, offset:0, bounces:0, dx, dy:0, dz:BALL_STEP, at:tick+FREE_TURTLE_TICKS});
        charges.delete(shooter.id);
        return true;
      }
      const duration = Math.min(90, Math.max(10, Math.ceil(Math.hypot(target.sim.x-x, target.sim.z-z)/BALL_STEP)));
      // One roll for the whole flight. A miss flies wide and cannot hit a bystander.
      const offset = turtleRoll() < 9 ? 0 : (target.sim.x > 0 ? -3 : 3);
      const p = {owner:shooter.id, target:target.id, x, y, z, offset, bounces:0, at:tick+duration};
      guide(p, target, duration);
      turtles.push(p);
    } else {
      turtles.push({ owner: shooter.id, x: shooter.sim.x, z: shooter.sim.z+0.5,
        dx: shooter.input.x < 0 ? -BALL_STEP : BALL_STEP, dz: BALL_STEP,
        expires: tick + MAX_TURTLE_TICKS, bounces: 0 });
    }
    charges.delete(shooter.id);
    return true;
  }
  function traceHit(a, b, owner, racers) {
    const dx=b.x-a.x, dz=b.z-a.z, len=dx*dx+dz*dz;
    let first=null, firstT=Infinity;
    for (const racer of racers) {
      if (!active(racer) || racer.id === owner || Math.abs(racer.sim.y)>1.25) continue;
      const rx=a.x-racer.sim.x, rz=a.z-racer.sim.z;
      const c=rx*rx+rz*rz-TURTLE_RADIUS*TURTLE_RADIUS;
      const dot=rx*dx+rz*dz;
      const disc=dot*dot-len*c;
      const t=c<=0?0:len>0&&disc>=0?(-dot-Math.sqrt(disc))/len:Infinity;
      if (t >= 0 && t <= 1 && (t < firstT || t === firstT && racer.id < first.id)) {
        first=racer;firstT=t;
      }
    }
    return first;
  }
  function advance(racers, tick) {
    for(let i=beams.length-1;i>=0;i--) if(tick>=beams[i].expires) beams.splice(i,1);
    for (let i=turtles.length-1;i>=0;i--) {
      const p=turtles[i];
      if (p.free) {
        if (tick >= p.at || p.z >= finishZ) { turtles.splice(i,1); continue; }
        p.x = Math.max(-halfWidth, Math.min(halfWidth, p.x + p.dx)); p.z += p.dz;
        continue;
      }
      if (aimed) {
        let target = racers.find(r => r.id === p.target && eligible(r, p.owner, tick));
        if (!target && !p.offset) target = nearest(p, p.owner, racers, tick);
        if (!target || tick >= p.at) {
          turtles.splice(i,1);
          if (target && !p.offset) bench(target, "turtle", p.owner);
          continue;
        }
        p.target = target.id;
        guide(p, target, p.at-tick+1);
        p.x += p.dx; p.y += p.dy; p.z += p.dz;
        continue;
      }
      if (tick >= p.expires || p.z >= finishZ) { turtles.splice(i,1);continue; }
      let from={x:p.x,z:p.z};
      const portion=Math.min(1,(finishZ-p.z)/p.dz);
      let to={x:p.x+p.dx*portion,z:p.z+p.dz*portion};
      let hit;
      if (Math.abs(to.x)>halfWidth) {
        const wall=Math.sign(to.x)*halfWidth;
        const wallPoint={x:wall,z:p.z+((wall-p.x)/p.dx)*p.dz};
        hit=traceHit(from,wallPoint,p.owner,racers);
        to.x=2*wall-to.x;
        from=wallPoint;
        p.dx=-p.dx;p.bounces++;
      }
      hit ||= traceHit(from,to,p.owner,racers);
      if (hit) { turtles.splice(i,1);bench(hit,"turtle",p.owner);continue; }
      Object.assign(p,to);
    }
  }
  return {
    collect, fire, advance,
    held: id => charges.get(id) ?? null,
    visible: tick => ({
      pads: pads.filter(p => p.readyTick <= tick).map(({x,z,kind})=>({x,z,kind})),
      turtles: turtles.map(({x,y,z,bounces,dx,dy,dz,at})=>aimed ?
        {x,y,z,dx,dy,dz,remaining:at-tick} : {x,z,bounces,dx,dz}),
      beams: beams.map(({x,z,toX,toZ}) => ({x,z,toX,toZ})),
    }),
  };
}
