import {mountTvRemote, mountPhoneRemote} from './remote.mjs';
const base='/api/tv-pairing/';
const messages={
 MEMBER_SIGN_IN_REQUIRED:'Sign in to the same Court Kingz member account on both devices.',
 CODE_NOT_AVAILABLE:'Code expired, used, or belongs to another account. Start a new pairing on your TV.',
 PAIRING_ENDED:'Pairing ended. Scan a new code.',
 TV_OFFLINE:'TV is offline. Wait for it to reconnect before sharing.',
 AWAITING_TV_CONFIRMATION:'The TV is still connecting. Try again in a moment.',
 SELECT_AT_LEAST_ONE:'Choose at least one pick.',
 SELECTION_CHANGED:'Your saved picks changed. Refresh the list before sharing.',
 RETRY_LATER:'Please wait a minute before trying again.',
};
async function call(action,body={}){
 const r=await fetch(base+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'same-origin'});
 if(r.status===404)throw Object.assign(Error('Phone pairing is not available on this server.'),{status:404});
 const data=await r.json();
 if(!r.ok)throw Object.assign(Error(messages[data.error]||'Could not connect. Try again.'),{status:r.status});
 return data;
}
const node=(tag,label)=>{const e=document.createElement(tag);if(label)e.textContent=label;return e;};
function button(label,onClick){const el=node('button',label);el.type='button';el.onclick=onClick;return el;}
const pickLabel=p=>p.player+' · '+(p.side==='over'?'Over ':'Under ')+p.line+' '+p.market;
export function mountTvPairing(box) {
 let live=true, ws, reconnect, expiry,saved=null, busy=false, delay=500, last=null;
 const remote=mountTvRemote();
 const title=node('h3','Phone picks'), msg=node('p'), invite=node('div'), list=node('ul');
 const connect=button('Pair a phone',start);
 msg.setAttribute('role','status');list.setAttribute('aria-label','Picks shared from your phone');box.classList.add('ck-tv-pairing');box.hidden=true;
 box.replaceChildren(title,msg,connect,invite,list);invite.hidden=list.hidden=true;
 function text(s){msg.textContent=s;}
 function paint(s){
  if(!live)return;
  last=s;
  if(s.paired){
   title.hidden=msg.hidden=connect.hidden=invite.hidden=true;
   list.replaceChildren(...(s.open?s.picks.map(p=>node('li',pickLabel(p))):[]));
   list.hidden=!s.open;
   box.hidden=!s.open;
   remote.apply(s.remote);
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
  saved=null;last=null;clearTimeout(reconnect);clearTimeout(expiry);const x=ws;ws=null;x?.close();invite.hidden=list.hidden=true;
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
 return ()=>{live=false;clearTimeout(reconnect);clearTimeout(expiry);ws?.close();remote.stop();};
}
export function mountPhone(root){
 const invite=node('form'), remote=node('form'), label=node('label','TV pairing code'), field=node('input'), msg=node('p'), sign=node('a','Open Court Kingz sign-in'), rows=node('fieldset');
 const show=button('Show selected picks on TV',()=>submit(true)), hide=button('Hide phone picks on TV',()=>submit(false)), disconnect=button('Disconnect',()=>unpair());
 sign.textContent='Sign in in a new tab, then return here';sign.href='/sign-in';sign.target='_blank';sign.rel='noopener';sign.hidden=true;msg.setAttribute('role','status');
 field.inputMode='numeric';field.maxLength=8;field.pattern='[0-9]{8}';field.autocomplete='off';field.required=true;label.appendChild(field);
 const pair=node('button','Connect to TV');invite.append(label,pair);remote.append(rows,show,hide,disconnect);remote.hidden=true;disconnect.hidden=true;
 root.append(invite,sign,msg,remote);const key='ck.tv.phone.v1';let phone='',timer,busy=false,loaded=false,online=false,checking=false;
 const phoneRemote=mountPhoneRemote(root,{getPhone:()=>phone,call});
 try{phone=localStorage.getItem(key)||sessionStorage.getItem(key)||'';}catch{}
 const hash=location.hash.slice(1);
 if(/^\d{8}$/.test(hash)){field.value=hash;history.replaceState(null,'','/tv-connect');phone='';try{localStorage.removeItem(key);sessionStorage.removeItem(key);}catch{}}
 function updateToken(value){phone=value;try{if(value){localStorage.setItem(key,value);sessionStorage.setItem(key,value);}else{localStorage.removeItem(key);sessionStorage.removeItem(key);}}catch{}}
 function error(e){msg.textContent=e.message;sign.hidden=e.status!==401;}
 async function poll(){
  if(checking||!phone)return;clearTimeout(timer);checking=true;
  try{
   const r=await call('phone-state',{phone});invite.hidden=true;sign.hidden=true;
   online=r.tvOnline;
   if(r.stage!=='paired')msg.textContent='Connecting to your TV…';
   else{
    disconnect.hidden=false;remote.hidden=false;phoneRemote.show(r.remote);
    if(!loaded){
     const data=await call('list',{phone});rows.replaceChildren(node('legend','Choose up to eight saved picks'));
     for(const p of data.rows){const l=node('label'), c=node('input');c.type='checkbox';c.value=p.id;l.append(c,document.createTextNode(' '+pickLabel(p)));rows.append(l);}
     if(!data.rows.length){const a=node('a','Open Court Kings');a.href='/dashboard#/?member=court-kings';rows.append(node('p','Save picks to your Court Kings list first.'),a);}
     loaded=true;
    }
    show.disabled=hide.disabled=!online||busy;disconnect.disabled=busy;
    msg.textContent=online?(r.open?'Your selected picks are on the TV.':'Connected. Review your picks, then show them on the TV.'):'TV offline. Waiting for it to reconnect.';
   }
  }catch(e){
   online=false;show.disabled=hide.disabled=true;error(e);
   if(e.status===410||e.status===401){updateToken('');loaded=false;remote.hidden=true;disconnect.hidden=true;invite.hidden=false;phoneRemote.hide();}
  }
  checking=false;if(phone)timer=setTimeout(poll,document.hidden?10000:2500);
 }
 invite.onsubmit=async e=>{
  e.preventDefault();if(busy)return;busy=true;pair.disabled=true;
  try{const r=await call('join',{code:field.value.trim()});updateToken(r.phone);loaded=false;sign.hidden=true;void poll();}
  catch(e){error(e);}finally{busy=false;pair.disabled=false;}
 };
 async function submit(open){
  if(busy||!online||!phone)return;busy=true;show.disabled=hide.disabled=disconnect.disabled=true;
  const ids=open?Array.from(rows.querySelectorAll('input:checked'),x=>x.value):[];
  if(open&&(!ids.length||ids.length>8)){msg.textContent='Choose between one and eight picks.';busy=false;show.disabled=hide.disabled=!online;disconnect.disabled=false;return;}
  try{await call('send',{phone,open,ids});msg.textContent=open?'Your selected picks are on the TV.':'Phone picks hidden on the TV.';}
  catch(e){error(e);if(e.message===messages.SELECTION_CHANGED){remote.hidden=true;loaded=false;}}
  finally{busy=false;show.disabled=hide.disabled=!online;disconnect.disabled=false;}
 }
 async function unpair(){
  if(busy||!phone)return;busy=true;disconnect.disabled=true;
  try{await call('phone-end',{phone});updateToken('');loaded=false;remote.hidden=true;disconnect.hidden=true;invite.hidden=false;phoneRemote.hide();msg.textContent='Disconnected from the TV.';}
  catch(e){error(e);if(e.status===410||e.status===401){updateToken('');loaded=false;remote.hidden=true;disconnect.hidden=true;invite.hidden=false;phoneRemote.hide();}}
  finally{busy=false;disconnect.disabled=false;}
 }
 remote.onsubmit=e=>e.preventDefault();
 if(phone)void poll();else msg.textContent='Enter the code on your TV to connect this phone.';
 window.addEventListener('online',poll);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void poll();});
}
