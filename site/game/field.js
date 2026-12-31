import * as THREE from 'three';
import { HIT_TICKS, impactPose } from './shared/item-impact.js';
import { MODE, reaches } from './shared/race-step.js';
import { FLIGHT_TICKS, rocketAt } from './shared/rocket-flight.js';
import { lean, makeBalls, makeOthers } from './netplay.js';
import { loadItems } from './graphics/race-models.js';
import { raceGrid } from './graphics/race-grid.js';
import { makeBlasts, makeFlame, makePops } from './graphics/race-sparks.js';

const TURTLE = 0, ROCKET = 1, LASER = 2, TOKEN = 3;

// Reuse geometry across levels. Distant markers share a single draw call.
// `say` is told what just happened: a token taken, a rocket on the track, in the air, or on its way here.
export function fieldView(scene, say = () => {}) {
  const layer = new THREE.Group(), others = makeOthers(), balls = makeBalls(others);
  const racers = raceGrid(layer);
  layer.visible=false;
  scene.add(layer);
  const objects = new THREE.Group();
  const box = new THREE.BoxGeometry(1.5,1.5,1.5);
  const globe = new THREE.SphereGeometry(.75,10,6);
  const coin = new THREE.TorusGeometry(.75,.2,6,14);
  const bolt = new THREE.ConeGeometry(.6,2.4,7);
  const beam = new THREE.BoxGeometry(.18,.18,1);
  const paints = [0x62ff8a,0xff6a43,0xf78cff,0xffd040].map(color=>new THREE.MeshBasicMaterial({color}));
  const shapes = [globe,bolt,box,coin,beam];
  const effects = [], flights = new Map(), rockets = [], pops = makePops(layer), blasts = makeBlasts(layer);
  let roster, self, pads, shots = [], shotTick = 0, used, out, collected, held = null, bump = null, bumps = [];
  // Real models take over from the plain shapes as soon as they arrive, even mid-race.
  let models = [];
  function wear(mesh, kind) {
    mesh.geometry = models[kind]?.geometry ?? shapes[kind];
    mesh.material = models[kind]?.material ?? paints[kind];
  }
  function dress() {
    if (models.length) return;
    models = [null];
    void loadItems().then(list => { models = list; for (const { m, k } of pads ?? []) wear(m, k); for (const m of rockets) wear(m, ROCKET); });
  }
  function piece(type, parent) {
    const mesh = new THREE.Mesh(shapes[type],paints[type === 4 ? 2 : type]);
    if (type < 4) wear(mesh, type);
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }
  function pad(k, i, x, z) {
    const m = piece(k, objects);
    m.position.set(x, 1.2, z);
    pads.push({ m, k, i, x, z, gone: -Infinity });
  }
  // A pick-up this phone has just seen taken stays away for a second. By then the server has said so too, or it comes back.
  const there = (p, n) => n - p.gone > 60 && !(p.k===ROCKET ? used : p.k===TOKEN ? collected : out).has(p.i);
  layer.add(objects);
  return {
    installRacer:racers.install,
    others, // where everybody else is, for the race to work out who touches whom
    get bumps() { return bumps; },
    ballAt: balls.at, // where a loose ball is, once somebody has knocked it away
    reset() {
      layer.visible=false;
      others.reset(self); balls.reset(self);
      objects.clear();
      shots=[]; flights.clear(); pops.clear(); blasts.clear();
      held=bump=null; bumps=[];
      for (const m of [...effects,...rockets]) m.visible=false;
      racers.clear();
    },
    start(start) {
      self = start.seat; this.reset(); dress();
      roster = new Map(start.roster);
      used = new Set(); out = new Set(); collected = new Set();
      pads = [];
      start.track.items.forEach((p,i)=>pad(p.kind==='turtle'?TURTLE:LASER,i,p.x,p.z));
      start.track.marks.forEach((p,i)=>pad(TOKEN,i,p.x,p.z));
      layer.visible=true;
    },
    // `mine` is this phone's own step number, which everybody else's news is compared with.
    receive(frame, mine = frame.tick) {
      others.hear(frame.pos.filter(([id,,,,finished]) => id!==self && !finished).map(([id,x,y,z,,until=0,late=0,vx=0,vy=0,vz=0,steer=0,mode=0,bumped=0]) =>
        ({ id, x:x/100, y:y/100, z:z/100, tick:frame.tick-late, vx:vx/10, vy:vy/10, vz:vz/10, steer:steer/20, mode, until, bumped })), mine);
      balls.hear(frame.balls, frame.tick);
      out = new Set(frame.out); shotTick = frame.tick;
      const here = new Set((frame.rockets ?? []).map(([id]) => id));
      for (const [id,x,z] of frame.rockets ?? []) if (!pads.some(p=>p.k===ROCKET && p.i===id)) { pad(ROCKET,id,x,z); say('rocket-here'); }
      used = new Set(pads.filter(p=>p.k===ROCKET && !here.has(p.i)).map(p=>p.i));
      shots = frame.shots.filter(([kind])=>kind!==1);
      const up = new Map(frame.shots.filter(([kind])=>kind===1).map(s=>[s[4]+':'+s[5]+':'+s[6],s]));
      for (const [key,s] of up) if (!flights.has(key)) { flights.set(key,{ x:s[1]/100, z:s[2]/100, y:s[3]/100, at:s[4], target:s[5], land:s.length>8 ? { x:s[7]/100, y:4, z:s[8]/100 } : null }); say(s[5]===self?'rocket-coming':'rocket-up'); }
      for (const [key,f] of flights) if (!up.has(key)) { flights.delete(key); if (f.seen) blasts.add(f.seen.x,f.seen.y,f.seen.z,performance.now()); }
    },
    // My own racer has just made step `n`, coming from `z0`. Everybody else makes it too, and then: did I touch a racer or a loose ball, or reach a
    // pick-up? `until` is until when I am slowed by a hit.
    step(p, z0, n, until = 0) {
      const news = []; others.step(n);
      const hit = others.meet(p,n);
      if (hit) { bump = hit; bumps.push(hit); news.push('kart-bump'); }
      const ball = balls.step(p,n,until);
      if (ball) news.push(ball === 'hurt' ? 'ball-hurt' : 'ball-kick');
      if (p.falling || p.finished) return news;
      for (const q of pads) {
        if (Math.abs(q.z-p.z)>4 || !there(q,n) || !reaches(q,z0,p) || q.k!==TOKEN && (held || !p.grounded)) continue;
        q.gone = n; pops.add(q.x,q.z,performance.now(),q.k===TOKEN);
        if (q.k===TOKEN) news.push('token'); else held='soon';
      }
      return news;
    },
    // Until when my racer is slowed by a hit, by the server's word and what this phone has seen since.
    until: balls.until,
    // The server's word on my own racer. Returns what this phone had not noticed by itself.
    told(m, mine) {
      const news = [];
      held = m.held; others.slowed(balls.until(m));
      for (const i of m.marks) if (!collected.has(i) && !(mine-pads.find(p=>p.k===TOKEN && p.i===i)?.gone < 90)) news.push('token');
      collected = new Set(m.marks);
      if ((m.bumpedAt ?? 0) > (bump?.n ?? 0)+12) { bump = { n:Math.round(mine), way:Math.sign(m.sim.vx)||1, late:true }; bumps.push(bump); news.push('kart-bump'); }
      return news;
    },
    lean: step => lean(bump,step),
    draw(player, now, light, reducedMotion=false, mine=0) {
      if (!layer.visible || !pads) return;
      const rows = [], where = others.at(mine);
      for (const [id,s] of where) {
        const r = s.r;
        s.id = id; s.distance = Math.hypot(s.at.z-player.z,s.at.x-player.x);
        // Just back on court: they blink for a moment, and nobody can bump them.
        if (r.mode & MODE.clear && !(r.mode & (MODE.fall|MODE.script)) && !reducedMotion && Math.floor(now/110)%2) continue;
        const flip = r.flip === undefined ? null : impactPose(r.flip+HIT_TICKS,mine), roll = lean(r.bump,mine);
        s.pose = reducedMotion ? null : flip?.angle ? flip : roll ? { angle:0, lift:0, roll } : null;
        rows.push(s);
      }
      rows.sort((a,b)=>a.distance-b.distance);
      racers.draw(rows,roster,player,light);
      for (const p of pads) {
        p.m.visible=Math.abs(p.z-player.z)<140 && there(p,mine);
        if (p.m.visible) p.m.rotation.y=now*.002;
      }
      pops.draw(now,player,reducedMotion); blasts.draw(now,reducedMotion);
      for (const m of [...effects,...rockets]) m.visible=false;
      const ahead = Math.min(20,Math.max(0,mine-shotTick));
      shots.forEach(([kind,x,z,x1,z1,y=0,dy=0,remaining],i)=>{
        if (!effects[i]) effects[i]=piece(kind===2?4:kind,layer);
        const m=effects[i];
        m.visible=true; m.scale.set(1,1,1); m.rotation.set(0,0,0);
        if (kind===2) {
          m.geometry=beam; m.material=paints[2];
          m.position.set((x+x1)/200,1,(z+z1)/200);
          m.scale.z=Math.hypot(x1-x,z1-z)/100;
          m.rotation.y=Math.atan2(x1-x,z1-z);
        } else {
          // Predict only to the end of the flight. The server decides the hit.
          wear(m,kind);
          const lead = Math.min(ahead, remaining ?? ahead);
          m.position.set(x/100+(x1??0)/1000*lead, 1+y/100+dy/1000*lead, z/100+(z1??0)/1000*lead);
          if (!reducedMotion) m.rotation.y=now*.012;
        }
      });
      let n = 0;
      for (const f of flights.values()) {
        const at = f.land ?? (f.target===self ? player : where.get(f.target)?.at ?? f.seen);
        if (!at) continue;
        if (!rockets[n]) { rockets[n]=piece(ROCKET,layer); rockets[n].add(makeFlame()); }
        const m = rockets[n++], go = rocketAt(f,f.y,at,Math.min(1,Math.max(0,(mine-f.at)/FLIGHT_TICKS)));
        f.seen = { x:at.x, y:at.y, z:at.z };
        m.visible=true; m.position.set(go.x,go.y,go.z); m.rotation.set(go.pitch, Math.atan2(at.x-f.x, at.z-f.z), 0, 'YXZ'); m.scale.setScalar(1.5);
        m.children[0].scale.y=reducedMotion?1:1+.28*Math.sin(now*.045)+.14*Math.sin(now*.11);
      }
    },
  };
}
