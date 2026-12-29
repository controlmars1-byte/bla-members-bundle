import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root=new URL('../site/court-kings/',import.meta.url);
const css=readFileSync(new URL('board.css',root),'utf8');
const board=readFileSync(new URL('board.js',root),'utf8');
const asset=readFileSync(new URL('luka-king-signal.458ff037.webp',root));
const helper=board.match(/function withQualifiedKingPortrait\(avatar, mural\) \{[\s\S]*?\n\}/)[0];
const wrap=Function(helper+'; return withQualifiedKingPortrait;')();
const mural='<img class="cks-qualified-king-mural" alt="King Signal" src="data:image/webp;base64,'+asset.toString('base64')+'">';
const avatar='<span class="cks-avatar"><span class="cks-avatar-fallback">AR</span></span>';
test('exact King art and original qualification; avatar is wrapped only when a genuine mural is provided',()=>{
 assert.equal(createHash('sha256').update(asset).digest('hex'),'458ff037ec448dd4ed292d66207b211aadf456b42a25d653012f9c88b1dfa935');
 assert.equal(wrap(avatar,''),avatar);
 assert.equal(wrap(avatar,mural),'<span class="cks-avatar-with-king">'+avatar+mural+'</span>');
 assert.equal((board.match(/locallyQualifiedKing && r\.isKingSignal === true \? CK_QUALIFIED_KING_MURAL/g)||[]).length,3);
 for(const name of ['renderBeginnerCard','renderProTableRow','renderProMobileCard']){
  const block=board.slice(board.indexOf('function '+name+'(')).split('\n  function ')[0];
  assert.match(block,/withQualifiedKingPortrait\(renderPlayerAvatar\(r,[^\n]+locallyQualifiedKing && r\.isKingSignal === true \? CK_QUALIFIED_KING_MURAL/);
 }
 const styles=css.slice(css.indexOf('/* Anchor the original King graphic'),css.indexOf('/* ─── 3D Graffiti'));
 assert.match(styles,/\.cks-avatar-with-king\s*\{[^}]*flex-direction:\s*column;[^}]*align-items:\s*center/);
 assert.match(styles,/\.cks-avatar-with-king > \.cks-qualified-king-mural\s*\{[^}]*width:\s*72px;[^}]*margin:\s*-7px 0 0/);
 assert.doesNotMatch(styles,/position:\s*absolute|@supports/);
});
const {chromium}=await import('playwright').catch(()=>({chromium:null}));
test('real badge and CSS align under two separate eligible portraits, with no badge for ineligible rows, across all three layouts',{skip:!chromium&&'Playwright required'},async()=>{
 const browser=await chromium.launch();
 try {
  const page=await browser.newPage();
  for(const width of [375,1440]){
   await page.setViewportSize({width,height:950});
   const row=(eligible)=>'<div class="cks-player-cell">'+wrap(avatar,eligible?mural:'')+'<div><div class="cks-player-name">Austin Reaves</div><div>Over 20.5</div></div></div>';
   const html='<div class="cks-root"><article class="cks-bcard">'+row(true)+row(false)+'</article><article class="cks-mcard">'+row(true)+row(false)+'</article><table><tbody><tr class="cks-row"><td>'+row(true)+row(false)+'</td></tr></tbody></table></div>';
   await page.setContent('<style>'+css+'</style>'+html);
   const m=await page.evaluate(async()=>{
    await Promise.all([...document.querySelectorAll('.cks-qualified-king-mural')].map(img=>img.decode()));
    return [...document.querySelectorAll('.cks-player-cell')].map(cell=>{
     const a=cell.querySelector('.cks-avatar').getBoundingClientRect(), b=cell.querySelector('.cks-qualified-king-mural');
     if(!b)return null;
     const r=b.getBoundingClientRect();return {a:a.toJSON(),b:r.toJSON(),natural:b.naturalWidth};
    });
   });
   assert.equal(m.length,6);
   for(let i=0;i<m.length;i++){
    if(i%2){assert.equal(m[i],null);continue;}
    const {a,b,natural}=m[i];assert.ok(natural>0);assert.ok(b.width>50&&b.width<=72.5);assert.ok(Math.abs((a.left+a.right-b.left-b.right)/2)<1);assert.ok(b.top>=a.bottom-8&&b.top<=a.bottom+1);
   }
  }
 }finally{await browser.close();}
});
