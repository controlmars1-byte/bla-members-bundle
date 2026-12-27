(() => {
  let current=null, pending=false, version=0, timer, mine=[];
  // Ladders entered with Coins that can move to this member now. None: Swap trades who is copied, as before.
  const movable=id=>mine.some(l=>l.target===id)?[]:mine.filter(l=>l.canSwap);
  const message=s=>{const out=document.querySelector('[data-copy-status]');if(out)out.textContent=s;};
  function paint(){
    const stop=document.querySelector('[data-stop-copy]');if(stop){stop.hidden=!current?.target;stop.disabled=pending;}
    const locked=current?.locked, following=current?.target;
    for(const b of document.querySelectorAll('[data-ck-copy]')) {
      const id=b.dataset.ckCopy, self=current?.viewer===id, active=following===id, swap=b.dataset.act==='swap';
      const pro=!swap&&!b.parentElement?.querySelector('[data-act="swap"]');
      // Swap trades the ladder you copy now for this one, so it only works while you copy someone else.
      // The button on the ladder you copy is also the way out: tap it, then tap again to stop.
      b.disabled=pending||!current||self||(swap&&movable(id).length?false:active?swap:locked||(swap?!following:Boolean(following)&&!pro));
      if(!active)delete b.dataset.armed;
      b.hidden=self;
      b.classList.toggle('is-on',!swap&&active);
      b.textContent=swap?'Swap':active?(b.dataset.armed?'Stop?':'Copying'):'Copy';
      b.title=self?'':swap&&movable(id).length?'Move one of your ladders to this member. You keep your level and Coins.':locked?current.reason||'Locked':active?'You copy this member now. Tap to stop.':swap?(following?'Swap the ladder you copy now for this one':'Copy a ladder first, then you can swap'):following&&!pro?'You already copy a ladder. Use Swap.':'Copy every pick this member shares. No Coins are spent.';
    }
    for(const b of document.querySelectorAll('[data-ck-watch]')) {
      const on=Boolean(current?.watching?.includes(b.dataset.ckWatch));
      b.disabled=pending||!current;b.hidden=current?.viewer===b.dataset.ckWatch;
      b.classList.toggle('is-on',on);b.setAttribute('aria-pressed',String(on));
      b.title=on?'Bell is on: you get a notification when they share a pick':'Get a notification when they share a pick. You are not in their bets.';
    }
  }
  // An entry that has already won is never thrown away here: it is cashed out on the Challenge Center.
  async function leaveLadder(target){
    try{
      const f=await (await fetch('/api/ladder/follow',{credentials:'same-origin',cache:'no-store'})).json();
      if(!f.following||f.target!==target)return '';
      if(f.entryPaid&&Number(f.wins)>0)return ' Your Coins are still in this ladder. Cash out on the Challenge Center.';
      const r=await fetch('/api/ladder/follow',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'unfollow'})});
      return r.ok?' You have left the ladder.':'';
    }catch{return '';}
  }
  async function refresh(){
    const id=++version;
    try{const r=await fetch('/api/ladder/follow?mode=member-copy',{credentials:'same-origin',cache:'no-store'});if(id!==version)return;current=r.ok?await r.json():null;}
    catch{if(id===version)current=null;}
    if(id!==version)return;
    if(document.querySelector('[data-copy-status]')&&current) {
      const get=u=>fetch(u,{credentials:'same-origin',cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
      const [follow,own]=await Promise.all([get('/api/ladder/follow'),get('/api/ladder/personal?mode=member-game')]);
      if(id!==version)return;
      mine=window.CKLadderBalls?window.CKLadderBalls.entries({follow,own:own&&own.run}):[];
    }
    clearTimeout(timer);
    if(current && !current.locked && current.tip) timer=setTimeout(()=>{current.locked=true;current.reason='Locked until tomorrow';paint();},Math.max(0,Date.parse(current.tip)-Date.now()));
    paint();
  }
  // Asks which ladder to move, says what stays the same, and does nothing until one is chosen.
  function chooseLadder(id,name){
    const box=document.createElement('dialog');box.className='lb-swap-box';box.setAttribute('aria-label','Swap a ladder to '+name);
    const h=document.createElement('strong');h.textContent='Swap which ladder to '+name+'?';
    const p=document.createElement('p');p.textContent='You keep your level and your coins. From now on you ride '+name+"'s picks.";
    const note=document.createElement('p');note.setAttribute('role','status');box.append(h,p);
    for(const l of movable(id)) {
      const b=document.createElement('button');b.type='button';b.className='lb-act is-swap';b.textContent=l.name+(l.level?' · Level '+l.level:'');
      b.addEventListener('click',async()=>{
        for(const x of box.querySelectorAll('button'))x.disabled=true;
        const r=await fetch('/api/ladder/follow',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'swap',from:l.target,to:id})}).catch(()=>null);
        const d=r?await r.json().catch(()=>({})):{};
        if(r&&r.ok){message('Swapped. You are on '+name+"'s ladder at Level "+d.level+'.');box.close();await refresh();}
        else{note.textContent=d.error||'Could not swap. Please try again.';for(const x of box.querySelectorAll('button'))x.disabled=false;}
      });
      box.append(b);
    }
    const no=document.createElement('button');no.type='button';no.className='lb-act';no.textContent='Cancel';no.addEventListener('click',()=>box.close());
    box.append(no,note);box.addEventListener('close',()=>box.remove());document.body.append(box);box.showModal();
  }
  document.addEventListener('click',async e=>{
    const w=e.target.closest('[data-ck-watch]');
    if(w&&!w.disabled&&!pending){
      const on=w.getAttribute('aria-pressed')!=='true';pending=true;paint();
      try{
        const r=await fetch('/api/ladder/follow',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({action:'watch-member',target:w.dataset.ckWatch,on})});
        const d=await r.json().catch(()=>({}));
        message(r.ok?(on?'Bell on for '+w.dataset.name+'. You get a notification when they share a pick. You are not in their bets.':'Bell off for '+w.dataset.name+'.'):d.error||'Could not change the bell');
      }catch{message('Could not change the bell');}finally{pending=false;await refresh();}
      return;
    }
    const b=e.target.closest('[data-ck-copy],[data-stop-copy]');if(!b||b.disabled||pending)return;
    if(b.dataset.act==='swap'&&movable(b.dataset.ckCopy).length){chooseLadder(b.dataset.ckCopy,b.parentElement?.querySelector('[data-ck-watch]')?.dataset.name||'this member');return;}
    const leaving=b.dataset.act==='copy'&&b.classList.contains('is-on');
    if(leaving&&!b.dataset.armed){b.dataset.armed='1';b.textContent='Stop?';message('Tap again to stop copying.');setTimeout(()=>{delete b.dataset.armed;paint();},5000);return;}
    const stop=leaving||b.hasAttribute('data-stop-copy');
    pending=true;paint();
    try{
      const r=await fetch('/api/ladder/follow',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(stop?{action:'stop-copy'}:{action:'copy-member',target:b.dataset.ckCopy})});
      const d=await r.json();const kept=r.ok&&leaving?await leaveLadder(b.dataset.ckCopy):'';message(r.ok?(stop?'Stopped copying picks.'+kept:'Following shared picks. No Coins spent.'):d.error||'Could not copy');
    }catch{message('Could not copy');}finally{pending=false;await refresh();}
  });
  document.addEventListener('ck:copy-rows',paint);window.addEventListener('focus',refresh);
  refresh();
})();