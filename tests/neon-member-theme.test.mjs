import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const code=read('site/gemini/ck-ui-theme.js');
function boot(saved,path='/dashboard',hash='#/?member=settings',deny=false) {
 const attrs=new Map([['data-theme','oled'],['data-ck-theme','legacy']]);
 const listeners={};const button={dataset:{ckUiChoice:'red-black'},setAttribute(k,v){this[k]=v}};
 const logo={tagName:'IMG',attrs:new Map([['src','/brand/ck-logo.png']]),hasAttribute(k){return this.attrs.has(k)},getAttribute(k){return this.attrs.get(k)},setAttribute(k,v){this.attrs.set(k,v)}};
 const doc={documentElement:{setAttribute(k,v){attrs.set(k,v)},getAttribute:k=>attrs.get(k),toggleAttribute(k,v){if(v)attrs.set(k,'');else attrs.delete(k)}},querySelectorAll:selector=>selector.includes('img[')?[logo]:[button],addEventListener:(k,v)=>listeners[k]=v};
 let writes=[];const location={pathname:path,search:'',hash};
 vm.runInNewContext(code,{location,URLSearchParams,document:doc,window:{addEventListener:(k,v)=>listeners[k]=v},localStorage:{getItem(){if(deny)throw Error('storage denied');return saved},setItem(k,v){if(deny)throw Error('storage denied');writes.push([k,v])}}});
 return {attrs,listeners,location,button,logo,writes};
}
test('theme whitelist persists on click and does not touch legacy TV state',()=>{
 for(const theme of ['green-black','red-black','black-white','invalid',null]){
  const x=boot(theme);assert.equal(x.attrs.get('data-ck-ui-theme'),['green-black','red-black','black-white'].includes(theme)?theme:'green-black');
  assert.equal(x.logo.getAttribute('src'),'/gemini/design-art/ck-logo-'+(x.attrs.get('data-ck-ui-theme')==='green-black'?'green':'red')+'-2k.webp');
  assert.equal(x.attrs.get('data-theme'),'oled');assert.equal(x.attrs.get('data-ck-theme'),'legacy');assert.equal(x.writes.length,0);
  x.listeners.click({target:{closest:()=>x.button}});assert.deepEqual(x.writes,[['ck_ui_theme','red-black']]);
  x.location.hash='#/?member=court-kings';x.listeners.hashchange();assert.equal(x.attrs.has('data-ck-settings-route'),false);
 }
 const denied=boot('red-black','/settings','',true);assert.equal(denied.attrs.get('data-ck-ui-theme'),'green-black');
 const tv=boot('red-black','/dashboard','#/live?tv=1');assert.equal(tv.attrs.has('data-ck-ui-theme'),false);
});
test('approved backgrounds are confined to settings and challenge; no generic semantic selectors',()=>{
 const css=read('site/gemini/ck-ui-theme.css');
 assert.match(css,/\[data-ck-settings-route\].*\.app-bg/);
 assert.match(css,/body\.ck-challenge-court/);
 assert.match(css,/pointer-events:none/);
 assert.match(css,/ck-bg-settings-court-desktop-2k\.webp/);assert.match(css,/ck-bg-settings-court-mobile-2k\.webp/);
 assert.doesNotMatch(css,/\.ck-prop-card|\.cks-stamps|\.shot-zone|\.ck-semantic|--ck-semantic|body\s+\*/);
 assert.match(read('site/gemini/dash-settings.js'),/ck:settings-mounted/);
 assert.match(read('site/settings.html'),/data-ck-ui-choice="black-white"/);
 for(const f of ['index','settings','info','challenge-center','leaderboard','bot','profile']){
  assert.match(read('site/'+f+'.html'),/<script src="\/gemini\/ck-ui-theme.js"><\/script>/);
 }
});
