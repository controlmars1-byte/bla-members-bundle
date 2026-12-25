import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const html=read('site/index.html'), app=read('site/assets/index-e710ec1d32.js');
const boot=html.match(/<script id="ck-site-style-boot">([\s\S]*?)<\/script>/)[1];
const picker=app.slice(app.indexOf('function blaSiteStylePicker('),app.indexOf('function blaSettingsHub('));
function launch(url,{saved,blocked=false}={}) {
  const attributes=new Map(), storage=new Map([['ck.site.style',saved],['npb.tv.style','f']]);
  const root={setAttribute:(k,v)=>attributes.set(k,v),getAttribute:k=>attributes.get(k),hasAttribute:k=>attributes.has(k)};
  const jsx=(tag,props)=>({tag,...props});
  const ctx={location:new URL(url,'https://fixture.invalid'),document:{documentElement:root},
    localStorage:{getItem(k){if(blocked)throw Error('unavailable');return storage.get(k)},setItem(k,v){if(blocked)throw Error('unavailable');storage.set(k,v)}},
    S:{useState:init=>[init(),()=>{}]},a:{jsx,jsxs:jsx}};
  const render=()=>vm.runInNewContext(picker+';blaSiteStylePicker()',ctx);
  const reload=()=>vm.runInNewContext(boot,ctx);
  reload();return {root,render,reload,storage};
}
test('restore before stylesheets; unsupported or inaccessible storage defaults to unchanged green',()=>{
  assert.ok(html.indexOf(boot)<html.indexOf('rel="stylesheet"'));
  for(const opts of [{},{saved:'__proto__'},{saved:'legacy'},{blocked:true}])
    assert.equal(launch('/dashboard',opts).root.getAttribute('data-site-style'),'green');
});
test('three named controls set the document immediately, persist after reload and never change TV settings',()=>{
  const {root,storage,render,reload}=launch('/dashboard');
  const controls=()=>render().children[1].children;
  assert.deepEqual(Array.from(controls(),b=>b.children[1]),['Black and green','Red and black','Black']);
  assert.equal(controls()[0].children[0].src,'/icons/icon-512.png');
  for(const [i,id] of [[1,'red'],[2,'black'],[0,'green']]){
    controls()[i].onClick();assert.equal(root.getAttribute('data-site-style'),id);
    assert.equal(storage.get('ck.site.style'),id);reload();
    assert.equal(controls()[i]['aria-pressed'],true);
    assert.equal(controls().filter(b=>b['aria-pressed']).length,1);
    assert.equal(storage.get('npb.tv.style'),'f');
  }
  const denied=launch('/dashboard',{blocked:true}); denied.render().children[1].children[2].onClick();
  assert.equal(denied.root.getAttribute('data-site-style'),'black');
});
test('TV ignores the saved site style in links and hash routes (no dashboard picker)',()=>{
  for(const url of ['/live','/live?tv=1&style=c','/dashboard#/live?tv=1']){
    const {root,render}=launch(url,{saved:'red'});
    assert.equal(root.hasAttribute('data-site-style'),false);assert.equal(render(),null);
  }
});
test('alternate board paint is colour only, not filters, geometry, or semantic hit colours',()=>{
  const prism=read('site/theme/ck-prism.css').split('/* Member style is independent')[1].split('.ck-site-style-options { display:')[0];
  const board=read('site/court-kings/board.css').split('/* Alternate member colours only.')[1];
  for(const css of [prism,board]){
    assert.match(css,/data-site-style="red"/);assert.match(css,/data-site-style="black"/);
    assert.doesNotMatch(css,/data-site-style="green"|hue-rotate|(?:width|height|padding|margin|display|--cks-green|--cks-red)\s*:/);
  }
});
