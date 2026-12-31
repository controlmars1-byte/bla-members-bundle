import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeRaceItems} from '../site/game/tournament/race-items.js';
import {makeHeat,track} from '../lolnba-heat.mjs';

const kart = (id, z, y=0, x=0) => ({id, input:{x:-1}, sim:{x,y,z,grounded:y===0,finished:false,falling:false}});
function shot(opponents, roll=0, update=()=>{}) {
  const owner=kart('owner',10), impact=[], path=[];
  let rolls=0;
  const items=makeRaceItems({finishZ:110,aimed:true,sites:[{x:0,z:10,kind:'turtle'}],
    turtleRoll:()=>{rolls++;return roll;},bench:(r,kind,from)=>impact.push([r.id,kind,from]),slow:()=>assert.fail('unexpected laser')});
  assert.ok(items.collect(owner,9,0));
  const field=[owner,...opponents];
  const fired=items.fire(owner,field,'turtle',0);
  if (fired) assert.equal(items.fire(owner,field,'turtle',0),false);
  for(let tick=1;tick<=95;tick++) {
    update(tick,field);
    items.advance(field,tick);
    const [p]=items.visible(tick).turtles;
    if (p) path.push(p);
    else break;
  }
  assert.deepEqual(items.visible(96).turtles,[]);
  assert.equal(rolls,opponents.length ? +fired : 0, 'a turtle with nobody to home in on never rolls');
  assert.ok(impact.length<=1);
  if (impact.length) assert.deepEqual(impact[0].slice(1),['turtle','owner']);
  return {hit:impact[0]?.[0],path,held:items.held(owner.id),fired};
}

test('nearest track position wins in either order, whether the closer rival is jumping or grounded',()=>{
  const high=kart('air',14,5), ground=kart('ground',16);
  for(const pair of [[high,ground],[ground,high],[high]]) {
    const {hit,path}=shot(pair);
    assert.equal(hit,'air');
    assert.ok(path[0].y>0 && path.at(-1).y>4);
  }
  ground.sim.z=13;
  assert.equal(shot([high,ground]).hit,'ground');
  assert.equal(shot([ground]).hit,'ground');
  assert.equal(shot([kart('side',11,0,9),high]).hit,'air');
  assert.equal(shot([ground,kart('behind',8,6)]).hit,'behind');
  assert.equal(shot([kart('b',14),kart('a',14,4)]).hit,'a');
  assert.equal(shot([kart('a',14,4),kart('b',14)]).hit,'a');
});

test('a valid launch has exactly nine hits across ten roll values at every height, and a miss never rerolls',()=>{
  for (const y of [0,1.25,1.251,5,12]) {
    const results=Array.from({length:10},(_,roll)=>shot([kart('near',14,y),kart('other',17)],roll));
    assert.deepEqual(results.map(r=>r.hit),[...Array(9).fill('near'),undefined]);
    assert.ok(results.every(r=>r.fired && r.held===null));
    assert.ok(Math.abs(results[9].path.at(-1).x)>2);
  }
});

test('tracking follows the locked racer through motion, reacquires only on invalidation, and never hits the owner',()=>{
  const move=(i,field)=>{field[1].sim.x=i*.35; field[1].sim.y=i*.6; field[2].sim.z=10.5;};
  const result=shot([kart('jump',14),kart('pass',20)],0,move);
  assert.equal(result.hit,'jump');
  assert.ok(result.path.at(-1).x>1 && result.path.at(-1).y>2);
  const remove=(i,field)=>{if(i===2)field.splice(1,1);};
  assert.equal(shot([kart('a',13,5),kart('b',18)],0,remove).hit,'b');
  assert.equal(shot([kart('a',13,5),kart('b',18)],9,remove).hit,undefined);
  assert.equal(shot([kart('a',13,5)],0,remove).hit,undefined);
  // Alone on the course the turtle still leaves the kart: spent once, rolling ahead, hitting nobody.
  const empty=shot([]);
  assert.equal(empty.fired,true);
  assert.equal(empty.held,null);
  assert.equal(empty.hit,undefined);
  assert.ok(empty.path.length>=50 && empty.path.at(-1).z>empty.path[0].z+40);
});

test('retired, falling, finished and protected racers cannot intercept a turtle',()=>{
  const invalid=[{dnf:true},{sim:{falling:true}},{sim:{finished:true}},{impactUntil:80},{sim:{clearUntil:41}}];
  for (const reason of invalid) {
    const change=r=>Object.assign(r,{...reason,sim:{...r.sim,...reason.sim}});
    assert.equal(shot([change(kart('near',12)),kart('far',15)]).hit,'far');
    assert.equal(shot([kart('near',12),kart('far',15)],0,(i,f)=>{if(i===4)change(f[1]);}).hit,'far');
  }
});

test('the multiplayer field sends vertical flight and awards one impact even when the client asks for a different target',()=>{
  for (const roll of [0,9]) {
    let draws=0;
    const h=makeHeat([1,2,3].map(seat=>({uid:'p'+seat,seat,avatar:'bloop'})),0,123,
      {turtleRoll:()=>{draws++;return roll;}});
    const [shooter,jumper,far]=h.racers, pad=track.items.find(p=>p.kind==='turtle');
    Object.assign(shooter.sim,{x:pad.x,z:pad.z-.02,vz:13});
    h.advance(17);
    assert.equal(h.self(shooter).held,'turtle');
    const place=()=>{
      for(const [i,r] of h.racers.entries())
        Object.assign(r.sim,{x:0,z:100+i*5,vz:0,y:i===1?5:0,grounded:i!==1,falling:false});
    };
    place();
    assert.ok(h.control('p1',{seq:1,t:'fire',target:far.id,roll:0}));
    assert.equal(h.control('p1',{seq:1,t:'fire'}),false);
    let raised=false;
    for(let t=2;t<=21;t++){
      place();h.advance(t*1000/60+1);
      const p=h.frame().shots.find(s=>s[0]===0);
      if (p?.[5]>100 && p[6]>0) raised=true;
    }
    assert.ok(raised);
    assert.equal(draws,1);
    assert.equal(shooter.hits,roll===0?1:0);
    assert.equal(jumper.impactUntil>0,roll===0);
    assert.equal(far.impactUntil,0);
    assert.equal(shooter.impactUntil,0);
    assert.deepEqual(h.frame().shots,[]);
  }
});
