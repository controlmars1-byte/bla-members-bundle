import { makeOwnRacer } from './netplay.js';
const $ = s=>document.querySelector(s);
const btn = (text,fn)=>{
  const b=document.createElement('button');
  b.textContent=text; b.type='button'; b.onclick=fn;
  return b;
};

export function connectLobby({ avatar, ready, start, field, self, end, countdown, result }) {
  const enter=$('#btn-race'), queue=$('#queue'), touch=$('#btn-hoops'), hoop=$('#hoops');
  const chat=$('#game-chat'), info=$('#chat-status'), results=$('#classification'), fire=$('#fire');
  // This phone's own racer online: its controls carry the step they start from, so the server drives the same race step for step.
  const own=makeOwnRacer();
  let socket, state, active, channel, closed=false, latest=0, sentAt=0;
  function send(m) {
    if (socket?.readyState!==1 || socket.bufferedAmount>16384) return false;
    socket.send(JSON.stringify(m));
    return true;
  }
  function sendChat(t, fields={}) { return send({t,...fields,room:channel}); }
  function hoops(open) {
    hoop.hidden=!open;
    touch.textContent=open?'BACK TO QUEUE':'SHOOT HOOPS';
    send({t:'hoops',open});
    if (!open) return;
    window.CKStreetArena.seat(1);
    window.CKStreetArena.render({done:0,level:1});
    window.CKStreetArena.settle();
    hoop.scrollIntoView({block:'center'});
  }
  touch.onclick=()=>hoops(hoop.hidden);
  enter.onclick=()=>{
    ready();
    if (!hoop.hidden) hoops(false);
    if (send(state?.state==='idle'?{t:'join',avatar:avatar(),live:true}:{t:'leave'})) enter.disabled=true;
  };
  function shoot() { if (active && !fire.hidden && !fire.disabled) send({t:'fire',seq:own.nextShot(),raceId:active}); }
  const hand = $('#item-hand');
  if (hand) {
    const handKey = 'lolnba.itemHand.v1';
    try { hand.value = localStorage.getItem(handKey) === 'left' ? 'left' : 'right'; } catch {}
    fire.dataset.hand = hand.value;
    hand.addEventListener('change', () => {
      fire.dataset.hand = hand.value;
      try { localStorage.setItem(handKey, hand.value); } catch {}
    });
  }
  // A steering thumb can already own the primary pointer. Fire on the second
  // thumb directly, without relying on a compatibility click after a drag.
  fire.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    shoot();
  });
  fire.addEventListener('click', e => { if (e.detail === 0) shoot(); }); // keyboard / assistive tech
  fire.addEventListener('contextmenu', e => e.preventDefault());
  window.addEventListener('keydown',e=>{ if (!e.repeat && e.code==='KeyF') shoot(); });
  let tap = -Infinity;
  $('#gl').addEventListener('pointerdown',()=>{
    const at=performance.now();
    if(at-tap < 300) { shoot(); tap=-Infinity; } else tap=at;
  });
  const form=chat.querySelector('form'), input=form.querySelector('input');
  input.onkeydown=e=>e.stopPropagation();
  form.onsubmit=e=>{
    e.preventDefault();
    if (input.value.trim() && sendChat('say',{text:input.value,nonce:crypto.randomUUID()})) input.value='';
  };
  function placeChat(racing) {
    const dock = racing ? $('#app') : $('#game-settings').parentNode;
    if (chat.parentNode === dock) return;
    chat.open=false;
    $('#messages').replaceChildren();
    $('#reports').replaceChildren();
    input.value='';
    info.textContent='';
    channel=null;
    if (racing) dock.append(chat);
    else dock.insertBefore(chat,$('#game-settings'));
  }
  function showChat(m) {
    if (channel!==m.room) {
      input.value='';
      info.textContent='';
    }
    channel=m.room;
    chat.querySelector('summary').textContent=({hoops:'Hoops',race:'Race',lobby:'Lobby'})[channel]+' chat';
    const list=$('#messages');
    list.replaceChildren(...m.messages.map(({id,text,name,mine})=>{
      const row=document.createElement('li');
      row.textContent=name+' · '+text+' ';
      if (mine || m.admin) row.append(btn('Delete',()=>sendChat('del',{id})));
      if (!mine) row.append(btn('Report',()=>sendChat('report',{id})));
      if (!mine && m.admin) row.append(btn('Block',()=>sendChat('block',{id})));
      return row;
    }));
    list.scrollTop=list.scrollHeight;
    $('#reports').replaceChildren(...(m.review||[]).map(({id,kind,name,text})=>{
      const row=document.createElement('p'), report=kind==='report';
      row.textContent=[kind,name,text].join(' · ');
      row.append(btn(report?'Dismiss':'Restore access',()=>sendChat('review',{id,action:report?'dismiss':'restore'})));
      return row;
    }));
  }
  function describe() {
    if (!state) return;
    const {state:role,phase,level,active:n,waiting,queue:place,msToRace,theme}=state;
    const until=msToRace ?? (level && place && place<=100 ? state.next-state.now : null);
    const secs=until==null?null:Math.max(0,Math.ceil((until-performance.now()+latest)/1000));
    const clock=secs==null?'Waiting for racers':(msToRace==null?'Est. ':'')+
      Math.floor(secs/60)+':'+String(secs%60).padStart(2,'0');
    const inRace=role==='racing', locked=role!=='idle';
    enter.disabled=socket?.readyState!==1;
    enter.dataset.role=role;
    // One shared race: start it alone, or join whoever is already waiting.
    enter.textContent=locked?(inRace?'LEAVE TOURNAMENT':'LEAVE QUEUE'):(waiting||n?'JOIN RACE':'START RACE');
    for (const b of document.querySelectorAll('.character,#btn-start,#ghost-practice')) b.disabled=locked;
    if (inRace && state.held) queue.textContent='We are fixing saving. The next round starts as soon as it works.';
    else if (inRace) queue.textContent='Level '+level+' · '+theme+' · '+n+' racers'+(phase==='lounge'?' · '+clock:'');
    else if (locked) queue.textContent=phase==='countdown' && secs!=null?'Race starts in '+clock+' · '+waiting+(waiting===1?' racer':' racers')+' in':
      state.joinsNext?'You are in the next round. It starts when this one ends.':'You are number '+place+' in line · '+clock;
    else queue.textContent=n?n+' racing now · '+waiting+' waiting':waiting?waiting+' waiting · join them':'Start now. Other members can join you.';
    const due=locked && (phase==='lounge'||phase==='countdown') && secs!=null && secs<=3 && msToRace!=null;
    if (due && !active) {
      if (!hoop.hidden) hoops(false);
      countdown(-secs,state);
    }
  }
  setInterval(describe,250);
  function handle(m) {
    switch(m.t) {
      case 'lobby':
        if (active && (m.state!=='racing'||m.phase!=='race')) { active=null; fire.hidden=true; end(); }
        if (state?.state!=='idle' && m.state==='idle') end();
        if (state?.phase==='countdown' && m.phase==='waiting') end();
        placeChat(m.state==='racing' && m.phase==='race');
        state=m; latest=performance.now(); describe(); break;
      case 'start':
        if (!hoop.hidden) hoops(false);
        active=m.raceId; own.reset(); results.hidden=true;
        start(m,state); break;
      case 'field': if(m.raceId===active) field(m); break;
      case 'self':
        if(m.raceId!==active) break;
        own.heardSeq(m.seq);
        fire.hidden=!m.held || m.sim.finished;
        // Always pressable while an item is held. With no rival to lock on to, the server launches it into the air instead.
        fire.disabled=false;
        fire.dataset.item=m.held||'';
        const countdown = m.held==='rocket' && m.rocketSeconds > 0 ? String(m.rocketSeconds) : '';
        if (fire.textContent !== countdown) fire.textContent=countdown;
        fire.setAttribute('aria-label', (m.aim===false ? 'Launch '+m.held+' into the air' : 'Use '+(m.held||'item')) +
          (countdown ? ', automatic launch in '+countdown+(countdown==='1'?' second':' seconds') : ''));
        self(m); break;
      case 'result':
        results.hidden=false; result?.(m);
        results.textContent='Level '+m.level+' · '+(m.place?'Place '+m.place:'Did not finish')+
          ' · '+(m.tokens==null?'Token save pending':m.tokens+' tokens')+(m.advanced?' · Qualified':'')+
          (m.podium.length?' · Podium '+m.podium.map(s=>'#'+s).join(' / '):'');
        break;
      case 'chat':showChat(m); break;
      case 'notice':
        info.textContent=m.error;
        if (m.join) { results.hidden=false; results.textContent=m.error; enter.disabled=false; }
        break;
      case 'warning':if(!$('#spam-warning').open) $('#spam-warning').showModal(); break;
      case 'blocked':closed=true; break;
      case 'pong':if (m.c===sentAt) queue.dataset.rtt=Math.round(performance.now()-sentAt);break;
    }
  }
  function connect() {
    socket=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host+'/api/lolnba/socket');
    socket.onmessage=e=>handle(JSON.parse(e.data));
    socket.onclose=e=>{
      if (active || state?.state==='queued') end();
      active=state=channel=null;
      placeChat(false);
      chat.hidden=true;
      $('#messages').replaceChildren(); $('#reports').replaceChildren();
      enter.disabled=true; fire.hidden=true;
      const denied=closed || [4001,4003,1008].includes(e.code);
      queue.textContent=denied?'Game session closed':'Race connection lost';
      touch.disabled=true; $('#btn-start').disabled=true; hoop.hidden=true;
      if (denied) end();
      else if (e.wasClean || sentAt || latest) setTimeout(connect,1500);
    };
    socket.onopen=()=>{chat.hidden=false; touch.disabled=false;};
  }
  connect();
  setInterval(()=>{if(socket?.readyState===1) send({t:'ping',c:sentAt=performance.now()});},3000);
  return {
    get active(){return active;},
    own,
    // What is pressed at this step. Online, only what the server has been told counts, so both sides steer the same.
    controls(input,now,tick) {
      return active?own.press(input,tick,now,m=>send({t:'input',raceId:active,...m})):input;
    },
  };
}
