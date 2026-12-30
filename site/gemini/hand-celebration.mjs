const IDLE = Object.freeze({active:false, play:false, mode:'none', room:null, hand:null});
const clean=(s,max)=>typeof s==='string'&&s.length>0&&s.length<=max&&s.trim()===s&&!/[\x00-\x1f\x7f]/.test(s);
export function createCelebration(){
 const rooms=new Map();
 let active=null;
 const snapshot=play=>active?Object.freeze({active:true,play,mode:active.mode,room:active.room,hand:active.hand}):IDLE;
 function clear(){active=null;return IDLE}
 function update(input){
  if(!input||typeof input!=='object'||![Object.prototype,null].includes(Object.getPrototypeOf(input))||
     !['room','hand','stage','won','reducedMotion'].every(key=>Object.hasOwn(input,key)))throw new TypeError('Invalid state');
  const {room,hand,stage,won,reducedMotion}=input;
  if(!clean(room,256)||!Number.isSafeInteger(hand)||hand<1||!clean(stage,64)||
     typeof won!=='boolean'||typeof reducedMotion!=='boolean')throw new RangeError('Invalid game state');
  let state=rooms.get(room);
  if(!state){state={maxHand:0,done:false};rooms.set(room,state)}
  if(hand<state.maxHand)return snapshot(false);
  if(active&&active.room!==room)active=null;
  if(hand>state.maxHand){
   active=null;state.maxHand=hand;state.done=false
  }
  if(stage!=='done')return clear();
  if(!state.done){
   state.done=true;
   if(!won)return clear();
   active={room,hand,mode:reducedMotion?'static':'animated'};
   return snapshot(true)
  }
  if(!won)active=null;
  else if(active&&reducedMotion)active.mode='static';
  return snapshot(false)
 }
 return Object.freeze({clear,update})
}
