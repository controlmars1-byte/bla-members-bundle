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
    const shapes={2:'ConeGeometry',3:'TorusGeometry',4:'OctahedronGeometry'};
    for(const level of [1,2,3,4,1]) {
      field.start({roster:[],seat:1,track:{items:[],crates:[],marks:[]}});
      field.theme(level);
      field.receive({pos:[],used:[],out:[],shots:[]});
      for(const light of [false,true]) {
        field.draw({x:0,z:35},performance.now(),light);
        const visible=[];
        scene.traverseVisible(o=>{if(o.isMesh&&!o.isInstancedMesh)visible.push(o.geometry.type);});
        assert.deepEqual([...new Set(visible)],light || level===1 ? [] :
          [shapes[level]]);
      }
      field.reset();
    }
  });
