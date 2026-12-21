(() => {
  let current=null, pending=false, version=0, timer;
  const message=s=>{const out=document.querySelector('[data-copy-status]');if(out)out.textContent=s;};
  function paint(){
    const stop=document.querySelector('[data-stop-copy]');if(stop){stop.hidden=!current?.target;stop.disabled=pending;}
    for(const b of document.querySelectorAll('[data-ck-copy]')) {
      const self=current?.viewer===b.dataset.ckCopy, active=current?.target===b.dataset.ckCopy;
      b.disabled=pending || !current || self || active || current.locked;
      b.textContent=self?'You':current?.locked?current.reason:active?'Copying':current?.target?'Swap':'Copy';
    }
  }
  async function refresh(){
    const id=++version;
    try{const r=await fetch('/api/ladder/follow?mode=member-copy',{credentials:'same-origin',cache:'no-store'});if(id!==version)return;current=r.ok?await r.json():null;}
    catch{if(id===version)current=null;}
    if(id!==version)return;
    clearTimeout(timer);
    if(current && !current.locked && current.tip) timer=setTimeout(()=>{current.locked=true;current.reason='Locked until tomorrow';paint();},Math.max(0,Date.parse(current.tip)-Date.now()));
    paint();
  }
  document.addEventListener('click',async e=>{
    const b=e.target.closest('[data-ck-copy],[data-stop-copy]');if(!b||b.disabled||pending)return;
    const stop=b.hasAttribute('data-stop-copy');
    pending=true;paint();
    try{
      const r=await fetch('/api/ladder/follow',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(stop?{action:'stop-copy'}:{action:'copy-member',target:b.dataset.ckCopy})});
      const d=await r.json();message(r.ok?(stop?'Stopped copying picks.':'Following shared picks. No Coins spent.'):d.error||'Could not copy');
    }catch{message('Could not copy');}finally{pending=false;await refresh();}
  });
  document.addEventListener('ck:copy-rows',paint);window.addEventListener('focus',refresh);
  refresh();
})();