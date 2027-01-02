import test from 'node:test';
import assert from 'node:assert/strict';
import { createCourtKingsSlateService } from '../site/court-kings/pipeline.mjs';
import { observedRegular } from '../regular-observations.mjs';

const clock=Date.parse('2027-01-02T20:00:00Z'), target='2027-01-03T00:30:00Z';
const teams=[{id:'2',abbreviation:'BOS'},{id:'3',abbreviation:'NYK'}];
const athlete=(team,i)=>({id:String((Number(team.id)-1)*10+i),displayName:i?'Other '+team.id+' '+i:'Player '+team.id,position:{abbreviation:'PG'}});
const prior=new Map(Array.from({length:7},(_,i)=>[new Date(clock-(i+1)*86400000).toISOString().slice(0,10).replaceAll('-',''),String(70-i)]));
const pre={id:'20',date:target,status:{type:{state:'pre'}},competitions:[{competitors:teams.map((team,i)=>({homeAway:i?'home':'away',team}))}]};
function past(id) {
  return {
    header:{competitions:[{id,status:{period:4,type:{state:'post',completed:true}}}]},
    boxscore:{
      teams:teams.map(team=>({team,statistics:[]})),
      players:teams.map(team=>({team,statistics:[{keys:['minutes','points','threePointFieldGoalsMade-threePointFieldGoalsAttempted'],
        athletes:Array.from({length:6},(_,i)=>({athlete:athlete(team,i),starter:i<5,stats:['30','31','4-8']}))}]})),
    }
  };
}
const ok=json=>({ok:true,json:async()=>json});
async function replay(mode, change=(x)=>x) {
  const keys=['CK_KING_V3_ENABLED','CK_KING_3PM_ENABLED'];
  const prev=keys.map(k=>process.env[k]);
  for (const k of keys)process.env[k]=mode;
  const calls=[];
  const fetchImpl=async raw=>{
    const url=new URL(raw), path=url.pathname; calls.push(path);
    if (path.endsWith('/scoreboard')) {
      const d=url.searchParams.get('dates'),id=prior.get(d);
      return ok({events:id?[{id,status:{type:{state:'post',completed:true}}}]:d==='20270102'?[pre]:[]});
    }
    if (path.endsWith('/roster')) {
      const team=teams.find(t=>path.includes('/teams/'+t.id+'/'));
      return ok({team,athletes:team?[athlete(team,0)]:[]});
    }
    if (path.endsWith('/propBets')) {
      const items=['Total Points','Total 3-Point Field Goals'].flatMap((name,i)=>[0,1].map(n=>({
        athlete:{$ref:'/athletes/10'},competition:{$ref:'/competitions/20'},provider:{$ref:'/providers/100'},
        type:{name},current:{target:{value:i?2.5:19.5}},odds:{american:{value:n?'-115':'-105'}}
      })));
      return ok(change({items}));
    }
    if (path.endsWith('/summary'))return ok(change(past(url.searchParams.get('event'))));
    throw new Error('unexpected source');
  };
  try {
    const svc=createCourtKingsSlateService({fetchImpl,getBdlKey:()=>'',now:()=>new Date(clock)});
    const slate=await svc.buildSlate({kv:{get:async()=>null}});
    return {slate,calls,overs:slate.props.filter(r=>r.side==='over')};
  } finally {
    keys.forEach((k,i)=>{if(prev[i]===undefined)delete process.env[k];else process.env[k]=prev[i]});
  }
}
test('real parser binds two regular markets, no new requests or browser evidence',async()=>{
  const a=await replay('0'),b=await replay('1');
  assert.deepEqual(a.calls,b.calls);
  assert.equal(JSON.stringify(a.slate),JSON.stringify(b.slate));
  assert.deepEqual(b.overs.map(r=>r.market).sort(),['fg3m','pts']);
  for(const r of a.overs)assert.equal(observedRegular(r,clock),null);
  for(const r of b.overs){
    const verified=observedRegular(r,clock);
    assert.ok(verified,r.market);
    assert.equal(verified.score,r.score);
    assert.equal(verified.projection.gameId,'70');
    assert.deepEqual(verified.appearances.map(g=>g.gameId),['70','69','68','67','66']);
    assert.equal(verified.overOdds,r.decimalOdds);
    assert.ok(verified.underOdds>1);
    assert.equal(verified.capturedMs,clock);
    assert.equal(observedRegular({...r},clock),null);
    assert.equal(observedRegular(r,clock+16*60000),null);
  }
});
test('latest incomplete lineup never uses a prior game as substitute',async()=>{
  const b=await replay('1',x=>{if(x.header?.competitions[0].id==='70')x.boxscore.players[0].statistics[0].athletes[0].starter=false;return x});
  assert.equal(b.overs.length,2);
  for(const r of b.overs)assert.equal(observedRegular(r,clock).projection,null);
});

for(const [name,change] of [
 ['different event',q=>q.competition.$ref='/competitions/101'],
 ['different source',q=>q.provider.$ref='/providers/2'],
 ['alternate',q=>q.is_alternate=true],['wrong side',q=>q.side='over']
])test('untrusted pair stays on ordinary board only: '+name,async()=>{
  const after=await replay('1',x=>{ if (x.items) change(x.items[1]); return x; });
  assert.equal(after.overs.length,2);
  assert.equal(observedRegular(after.overs.find(x=>x.market==='pts'),clock),null);
  assert.ok(observedRegular(after.overs.find(x=>x.market==='fg3m'),clock));
});
