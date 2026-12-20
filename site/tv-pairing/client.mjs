import {mountTvRemote, mountPhoneRemote, mountWatchBox, applyRemoteTheme, normalizeRemoteStyle} from './remote.mjs';
const base='/api/tv-pairing/';
const messages={
 MEMBER_SIGN_IN_REQUIRED:'Sign in',
 CODE_NOT_AVAILABLE:'Code unavailable',
 PAIRING_ENDED:'Pairing ended',
 TV_OFFLINE:'TV offline',
 AWAITING_TV_CONFIRMATION:'Connecting',
 SELECT_AT_LEAST_ONE:'Select a pick',
 SELECTION_CHANGED:'Picks changed',
 RETRY_LATER:'Try again',
};
async function call(action,body={}){
 const r=await fetch(base+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});
 if(r.status===404)throw Object.assign(Error('Unavailable'),{status:404});
 const data=await r.json();
 if(!r.ok)throw Object.assign(Error(messages[data.error]||'Try again'),{status:r.status});
 return data;
}
const node=(tag,label)=>{const e=document.createElement(tag);if(label)e.textContent=label;return e;};
function button(label,onClick){const el=node('button',label);el.type='button';el.onclick=onClick;return el;}
const pickLabel=p=>p.player+' · '+(p.side==='over'?'Over ':'Under ')+p.line+' '+p.market;
function readTvDisplay(){
 const style=normalizeRemoteStyle(document.documentElement.getAttribute('data-tv-style')||(()=>{try{return localStorage.getItem('npb.tv.style')}catch{return 'f'}})());
 const view=Number(document.documentElement.getAttribute('data-tv-layout'));
 const size=document.documentElement.getAttribute('data-tv-size')||(()=>{try{return localStorage.getItem('npb.tv.size')}catch{return null}})();
 return {style, view:[1,2,3,4,5,6].includes(view)?view:undefined, size:['s','m','l'].includes(size)?size:undefined};
}
export function mountTvPairing(box) {
 let live=true, ws, reconnect, expiry,saved=null, busy=false, delay=500, last=null, publishTimer=0, lastPublish='';
 const remote=mountTvRemote();
 const title=node('h3','Phone picks'), msg=node('p'), invite=node('div'), list=node('ul');
 const connect=button('Pair a phone',start);
 msg.setAttribute('role','status');list.setAttribute('aria-label','Picks shared from your phone');box.classList.add('ck-tv-pairing');box.hidden=true;
 box.replaceChildren(title,msg,connect,invite,list);invite.hidden=list.hidden=true;
 function text(s){msg.textContent=s;}
 function publishDisplay(){
  if(!live||!last?.paired)return;
  const payload=readTvDisplay();
  const key=JSON.stringify(payload);
  if(key===lastPublish)return;
  lastPublish=key;
  call('tv-sync',payload).catch(()=>{lastPublish='';});
 }
 function queuePublish(){
  clearTimeout(publishTimer);
  publishTimer=setTimeout(publishDisplay,80);
 }
 function paint(s){
  if(!live)return;
  last=s;
  if(s.paired){
   title.hidden=msg.hidden=connect.hidden=invite.hidden=true;
   list.replaceChildren(...(s.open?s.picks.map(p=>node('li',pickLabel(p))):[]));
   list.hidden=!s.open;
   box.hidden=!s.open;
   remote.apply(s.remote);
   queuePublish();
   return;
  }
  box.hidden=false;title.hidden=msg.hidden=connect.hidden=false;list.hidden=true;list.replaceChildren();
  if(saved&&Date.now()<saved.expiresAt){invite.hidden=false;text('Scan the QR on your phone and sign in to this same member account.');}
  else{invite.hidden=true;text('Pair a phone to display selected Court Kings picks here.');}
 }
 function socket(){
  if(!live)return;
  const u=(location.protocol==='https:'?'wss://':'ws://')+location.host+base+'socket';
  const x=new WebSocket(u);ws=x;
  x.onmessage=({data})=>{if(ws!==x||!live)return;delay=500;paint(JSON.parse(data));};
  x.onclose=e=>{
   if(ws!==x||!live)return;
   if(e.code===4001){reset();box.hidden=false;text('Pairing ended. Pair again to continue.');return;}
   if(!saved&&!last)return;
   if(last?.paired){list.hidden=true;box.hidden=true;}
   else text('Disconnected. Reconnecting… Shared picks are hidden until synced.');
   list.hidden=true;invite.hidden=true;clearTimeout(reconnect);reconnect=setTimeout(socket,delay);delay=Math.min(delay*2,10000);
  };
 }
 function reset(){
  saved=null;last=null;lastPublish='';clearTimeout(reconnect);clearTimeout(expiry);clearTimeout(publishTimer);const x=ws;ws=null;x?.close();invite.hidden=list.hidden=true;
  list.replaceChildren();connect.textContent='Pair a phone';connect.hidden=false;title.hidden=msg.hidden=false;
 }
 async function start(){
  if(busy||!live)return;busy=true;connect.disabled=true;
  try{
   const r=await call('start');if(!live)return;reset();saved=r;
   const img=node('img');img.alt='Scan this QR code to connect your phone';img.src=r.qr;img.width=160;img.height=160;
   const code=node('b',r.code.slice(0,4)+' '+r.code.slice(4));code.className='ck-tv-pairing-code';
   invite.replaceChildren(img,code,node('small',r.connectUrl),node('small','Code expires in 3 minutes.'));invite.hidden=false;
   box.hidden=false;text('Scan the QR on your phone and sign in to this same member account.');socket();
   expiry=setTimeout(()=>{if(last?.paired||!live||saved!==r)return;invite.hidden=true;text('Code expired. Start a new pairing for a fresh code.');},Math.max(0,r.expiresAt-Date.now()));
  }catch(e){text(e.message);}finally{busy=false;connect.disabled=false;}
 }
 const styleWatch=new MutationObserver(queuePublish);
 styleWatch.observe(document.documentElement,{attributes:true,attributeFilter:['data-tv-style','data-tv-layout','data-tv-size']});
 window.addEventListener('tvstyle',queuePublish);
 window.addEventListener('tvlayout',queuePublish);
 call('status').then(async()=>{
  if(!live)return;
  box.hidden=false;text('Pair a phone to display selected Court Kings picks here.');
  try{
   const r=await call('tv-state');
   if(!live)return;
   paint(r);socket();
   if(!r.paired){text('Previous code hidden after refresh. Start a new pairing for a fresh code.');invite.hidden=true;}
  }catch{}
 }).catch(()=>{});
 return ()=>{live=false;clearTimeout(reconnect);clearTimeout(expiry);clearTimeout(publishTimer);styleWatch.disconnect();window.removeEventListener('tvstyle',queuePublish);window.removeEventListener('tvlayout',queuePublish);ws?.close();remote.stop();};
}
export function mountPhone(root){
 applyRemoteTheme('f');
 const pairStatus=node('p'); pairStatus.className='ck-pair-status'; pairStatus.setAttribute('role','status');
 mountWatchBox(root,{getPhone:()=>phone,call,onStatus:s=>{pairStatus.textContent=s||'';}});
 const pairPod=node('section'); pairPod.className='ck-pair-pod';
 const invite=node('form'); invite.className='ck-pair-row';
 const remote=node('form'); remote.className='ck-phone-picks';
 const field=node('input');
 const msg=pairStatus;
 const sign=node('a','Sign in');
 const rows=node('fieldset');
 const show=button('Show picks',()=>submit(true)), hide=button('Hide picks',()=>submit(false)), disconnect=button('Disconnect',()=>unpair());
 sign.href='/sign-in';sign.target='_blank';sign.rel='noopener';sign.hidden=true;
 field.inputMode='numeric';field.maxLength=8;field.pattern='[0-9]{8}';field.autocomplete='off';field.required=true;field.placeholder='TV code';field.setAttribute('aria-label','TV pairing code');
 const pair=node('button','Connect');pair.className='ck-pair-connect';invite.append(field,pair);
 remote.append(rows,show,hide,disconnect);remote.hidden=true;disconnect.hidden=true;
 pairPod.append(invite,sign,msg);
 root.append(pairPod,remote);
 const key='ck.tv.phone.v1';let phone='',timer,busy=false,loaded=false,online=false,checking=false,phoneWs,phoneDelay=500;
 const phoneRemote=mountPhoneRemote(root,{getPhone:()=>phone,call});
 try{phone=localStorage.getItem(key)||sessionStorage.getItem(key)||'';}catch{}
 const hash=location.hash.slice(1);
 if(/^\d{8}$/.test(hash)){field.value=hash;history.replaceState(null,'','/tv-connect');phone='';try{localStorage.removeItem(key);sessionStorage.removeItem(key);}catch{}}
 function updateToken(value){phone=value;try{if(value){localStorage.setItem(key,value);sessionStorage.setItem(key,value);}else{localStorage.removeItem(key);sessionStorage.removeItem(key);}}catch{}}
 function error(e){msg.textContent=e.message;sign.hidden=e.status!==401;}
 function applyLive(r){
  if(!r)return;
  online=r.tvOnline!==false;
  if(r.stage && r.stage!=='paired'){msg.textContent='Connecting';return;}
  disconnect.hidden=false;remote.hidden=false;invite.hidden=true;sign.hidden=true;pairPod.hidden=false;
  phoneRemote.show(r.remote);
  applyRemoteTheme(r.remote?.style);
  show.disabled=hide.disabled=!online||busy;disconnect.disabled=busy;
  msg.textContent=online?(r.open?'Picks on TV':'Connected'):'TV offline';
 }
 function closePhoneSocket(){const x=phoneWs;phoneWs=null;x?.close();}
 function openPhoneSocket(){
  if(!phone)return;
  closePhoneSocket();
  const u=(location.protocol==='https:'?'wss://':'ws://')+location.host+base+'phone-socket';
  const x=new WebSocket(u);phoneWs=x;
  x.onopen=()=>{if(phoneWs===x)x.send(JSON.stringify({phone}));};
  x.onmessage=({data})=>{if(phoneWs!==x)return;phoneDelay=500;try{applyLive(JSON.parse(data));}catch{}};
  x.onclose=()=>{
   if(phoneWs!==x)return;
   phoneWs=null;
   if(!phone)return;
   setTimeout(openPhoneSocket,phoneDelay);phoneDelay=Math.min(phoneDelay*2,8000);
  };
 }
 async function poll(){
  if(checking||!phone)return;clearTimeout(timer);checking=true;
  try{
   const r=await call('phone-state',{phone});invite.hidden=true;sign.hidden=true;
   online=r.tvOnline;
   if(r.stage!=='paired')msg.textContent='Connecting';
   else{
    applyLive(r);
    if(!loaded){
     const data=await call('list',{phone});rows.replaceChildren(node('legend','Picks'));
     for(const p of data.rows){const l=node('label'), c=node('input');c.type='checkbox';c.value=p.id;l.append(c,document.createTextNode(' '+pickLabel(p)));rows.append(l);}
     if(!data.rows.length){const a=node('a','Court Kings');a.href='/dashboard#/?member=court-kings';rows.append(a);}
     loaded=true;
    }
    if(!phoneWs||phoneWs.readyState>1)openPhoneSocket();
   }
  }catch(e){
   online=false;show.disabled=hide.disabled=true;error(e);
   if(e.status===410||e.status===401){updateToken('');loaded=false;remote.hidden=true;disconnect.hidden=true;invite.hidden=false;phoneRemote.hide();closePhoneSocket();}
  }
  checking=false;if(phone)timer=setTimeout(poll,document.hidden?10000:1200);
 }
 invite.onsubmit=async e=>{
  e.preventDefault();if(busy)return;busy=true;pair.disabled=true;
  try{const r=await call('join',{code:field.value.trim()});updateToken(r.phone);loaded=false;sign.hidden=true;applyRemoteTheme(r.remote?.style);openPhoneSocket();void poll();}
  catch(e){error(e);}finally{busy=false;pair.disabled=false;}
 };
 async function submit(open){
  if(busy||!online||!phone)return;busy=true;show.disabled=hide.disabled=disconnect.disabled=true;
  const ids=open?Array.from(rows.querySelectorAll('input:checked'),x=>x.value):[];
  if(open&&(!ids.length||ids.length>8)){msg.textContent='Select 1–8 picks';busy=false;show.disabled=hide.disabled=!online;disconnect.disabled=false;return;}
  try{await call('send',{phone,open,ids});msg.textContent=open?'Picks on TV':'Picks hidden';}
  catch(e){error(e);if(e.message===messages.SELECTION_CHANGED){remote.hidden=true;loaded=false;}}
  finally{busy=false;show.disabled=hide.disabled=!online;disconnect.disabled=false;}
 }
 async function unpair(){
  if(busy||!phone)return;busy=true;disconnect.disabled=true;
  try{await call('phone-end',{phone});updateToken('');loaded=false;remote.hidden=true;disconnect.hidden=true;invite.hidden=false;phoneRemote.hide();closePhoneSocket();msg.textContent='Disconnected';applyRemoteTheme('f');}
  catch(e){error(e);if(e.status===410||e.status===401){updateToken('');loaded=false;remote.hidden=true;disconnect.hidden=true;invite.hidden=false;phoneRemote.hide();closePhoneSocket();}}
  finally{busy=false;disconnect.disabled=false;}
 }
 remote.onsubmit=e=>e.preventDefault();
 if(phone){openPhoneSocket();void poll();}
 window.addEventListener('online',poll);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void poll();});
}
