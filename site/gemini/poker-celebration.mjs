import {createCelebration} from './hand-celebration.mjs';
// Subscribe from the signed-in table view only. No result mutation, sound, sockets or play actions.
export function attachCelebration(dialog,{life=1800}={}){
 const model=createCelebration(),media=matchMedia('(prefers-reduced-motion: reduce)');
 let room=null,timer,layer=null,plays=0;
 // Clip out every text, card and action rectangle, including cards outside seat bounds.
 // Only geometry enters the mask. No member data, network or external asset.
 function mask(){
  if(!layer)return;
  const r=layer.getBoundingClientRect();
  const holes=[...dialog.querySelectorAll('.pk-seat,.pk-dealer,.pk-mine,.pk-middle,.pk-card,.pk-foot button,.pk-top,.pk-note')].map(el=>{
   const b=el.getBoundingClientRect();
   return b.width&&b.height?'<rect x="'+(b.x-r.x-3)+'" y="'+(b.y-r.y-3)+'" width="'+(b.width+6)+'" height="'+(b.height+6)+'" rx="4" fill="black"/>':''
  }).join('');
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+r.width+'" height="'+r.height+'"><mask id="cut"><rect width="100%" height="100%" fill="white"/>'+holes+'</mask><rect width="100%" height="100%" fill="white" mask="url(#cut)"/></svg>';
  layer.style.maskImage='url("data:image/svg+xml,'+encodeURIComponent(svg)+'")'
 }
 const resize=new ResizeObserver(mask);
 function removeLayer(){
  clearTimeout(timer);resize.disconnect();
  layer?.remove();layer=null
 }
 function clear(){removeLayer();model.clear()}
 function reduce(){
  if(media.matches&&layer)layer.dataset.mode='static'
 }
 function leave(){room=null;clear()}
 function enter(id){
  if(typeof id!=='string'||!id.trim()||id!==id.trim()||id.length>256)throw Error('Trusted room key required');
  if(id!==room)clear();room=id
 }
 function draw(mode){
  // Reconnect may skip directly to a newer completed hand. Retire only the previous visual.
  removeLayer();
  layer=document.createElement('div');layer.className='ck-win';layer.setAttribute('aria-hidden','true');
  layer.dataset.mode=mode;layer.dataset.winNumber=String(++plays);
  for(const side of ['left','right']){
   const fan=document.createElement('span');fan.className='ck-fan '+side;
   for(let i=0;i<6;i++){
    const beam=document.createElement('i');
    beam.style.setProperty('--angle',(i*10+14)+'deg');
    beam.style.setProperty('--delay',(i*48)+'ms');
    fan.append(beam)
   }
   layer.append(fan)
  }
  dialog.append(layer);mask();resize.observe(dialog);timer=setTimeout(clear,life)
 }
 function observe(key,view){
  if(!room||key!==room||!dialog.open)return;
  if(!view||view.t!=='table'||view.stage==='waiting'||!Number.isSafeInteger(view.hand)||view.hand<=0){clear();return}
  const me=Number.isInteger(view.me)&&view.me>=0&&Array.isArray(view.seats)?view.seats[view.me]:null;
  // Use the server's own-seat award, never display-name matching (names need not be unique).
  const won=view.stage==='done'&&Array.isArray(view.result?.winners)&&view.result.winners.length>0&&
    Number.isSafeInteger(me?.won)&&me.won>0&&!me.folded;
  let result;
  try{result=model.update({room,hand:view.hand,stage:view.stage,won,reducedMotion:media.matches})}
  catch{clear();return}
  if(!result.active)clear();
  else if(result.play)draw(result.mode);
  else {reduce();mask()}
 }
 media.addEventListener('change',reduce);dialog.addEventListener('close',leave);
 const dispose=()=>{leave();media.removeEventListener('change',reduce);dialog.removeEventListener('close',leave)};
 return Object.freeze({enter,observe,leave,dispose})
}
