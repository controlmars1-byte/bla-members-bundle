import {test} from 'node:test';
import assert from 'node:assert/strict';
import {register} from 'node:module';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';

const vendor=process.env.LOLNBA_THREE_MODULE ||
  (process.env.LOLNBA_THREE_DIR && join(process.env.LOLNBA_THREE_DIR,'build/three.module.js'));
if (vendor) {
  const src='export function resolve(s,c,n){return s==="three"?{shortCircuit:true,url:'+
    JSON.stringify(pathToFileURL(vendor).href)+'}:n(s,c)}';
  register("data:text/javascript,"+encodeURIComponent(src));
}

test('the full and light fields can enter every level including the podium final',
  {skip:!vendor && 'Requires the pinned Three r170 test distribution'},async()=>{
    const T=await import('three');
    const {fieldView}=await import('../field.js');
    const scene=new T.Scene(), field=fieldView(scene);
    assert.equal(T.REVISION,'170');
    for(const level of [1,2,3,4,1]) {
      field.start({roster:[],seat:1,track:{items:[],crates:[],marks:[]}});
      field.receive({tick:0,pos:[],used:[],out:[],shots:[]});
      for(const light of [false,true]) {
        field.draw({x:0,z:35},performance.now(),light);
        const visible=[];
        scene.traverseVisible(o=>{if(o.isMesh&&!o.isInstancedMesh)visible.push(o.geometry.type);});
        // The worlds beside the court are drawn by graphics/worlds.js, so the field itself adds nothing.
        assert.deepEqual(visible,[],`level ${level}`);
      }
      field.reset();
    }
  });

test('100 entrants use a bounded set of full, far and marker draws with independent Light Mode',
  {skip:!vendor && 'Requires the pinned Three r170 test distribution'},async()=>{
    const T=await import('three');
    const {fieldView}=await import('../field.js');
    const {CHARACTERS}=await import('../shared/characters.js');
    const scene=new T.Scene(), field=fieldView(scene);
    const roster=Array.from({length:100},(_,i)=>[i+1,CHARACTERS[i%8].id]);
    const track={items:[],marks:[],crates:[]};
    field.start({roster,track,seat:1});
    const frame=(tick,z)=>field.receive({tick,shots:[],out:[],used:[],
      pos:roster.map(([seat])=>[seat,0,0,z+seat*180,0,0,0,0,0,310,0,0,0])});
    frame(0,0);frame(6,280);
    const racers=scene.getObjectByName('Racers');
    const count=prefix=>racers.children.filter(m=>m.name.startsWith(prefix)).reduce((n,m)=>n+m.count,0);
    for (const [light,full,far,dots] of [[false,8,12,79],[true,3,6,90],[false,8,12,79]]) {
      field.draw({x:0,y:0,z:0},performance.now(),light,false,12);
      assert.equal(count('full '),full);
      assert.equal(count('far '),far);
      assert.equal(count('Field markers'),dots);
      assert.equal(count('Race trails'),light?0:full*2);
      assert.equal(count('Kart shadows'),1+full+(light?0:far));
      for(const m of racers.children) {
        const triangles=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
        assert.ok(triangles<=(m.name.startsWith('full ')?6000:1200),m.name);
      }
    }
    const id=roster[0][1], rig=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
    assert.equal(field.installRacer(id,'far',new T.Mesh(new T.SphereGeometry(1,80,80))),false);
    assert.equal(field.installRacer('absent','full',rig),false);
    assert.equal(field.installRacer(id,'far',rig),true);
    const fallback=()=>racers.getObjectByName('far '+id);
    assert.notEqual(fallback().geometry,rig.geometry);
    assert.equal(fallback().material,rig.material);
    const assembly=new T.Group();
    assembly.add(rig,rig.clone());
    assembly.children[1].position.y=2;
    const first=fallback();
    const extra=new T.Mesh(new T.SphereGeometry(1,26,24));
    assembly.add(extra);
    assert.equal(field.installRacer(id,'far',assembly),false,'combined budget');
    assert.equal(fallback(),first,'failed installation leaves the previous rig in place');
    assembly.remove(extra);
    assert.equal(field.installRacer(id,'far',assembly),true);
    const draws=racers.children.filter(o=>o.name==='far '+id);
    assert.equal(draws.length,2);
    assert.equal(draws[1].geometry.boundingSphere.center.y,2);
    field.draw({x:0,y:0,z:0},performance.now(),false,false,12);
    assert.ok(draws[0].count>0);
    assert.equal(draws[1].count,draws[0].count);
    field.reset();
    assert.equal(count(''),0);
  });
