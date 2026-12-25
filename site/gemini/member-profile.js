(() => {
  let allowed = false, viewer = "";
  const sync = () => document.querySelectorAll('[data-member-profile]').forEach(button => {
    button.hidden = !allowed || button.dataset.memberProfile === viewer;
    const fallback = button.nextElementSibling;
    if (fallback?.matches('[data-member-name]')) fallback.hidden = !button.hidden;
  });
  document.addEventListener('ck:member-profile-rows', sync);
  fetch('/api/member-profile', { credentials: 'same-origin', cache: 'no-store' })
    .then(r => r.ok ? r.json() : null).then(data => { allowed = data?.available === true; viewer = data?.viewer || ""; sync(); }).catch(() => {});
  const el = (tag, text, cls) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  async function open(button) {
    if (document.querySelector('.ck-member-profile')) return;
    const dialog = el('dialog', null, 'ck-member-profile');
    dialog.setAttribute('aria-labelledby','ck-member-profile-title');
    const header = el('header', null, 'ck-member-profile__header');
    const icon = el('img'); icon.src='/icons/icon-512.png'; icon.alt='';
    const title = el('h2','Member profile'); title.id='ck-member-profile-title';
    const close = el('button','Close','ck-member-profile__close'); close.type='button'; close.addEventListener('click',()=>dialog.close());
    header.append(icon,el('p','COURT KINGZ · PLAY COINS ONLY'),title,close);
    const body = el('section',null,'ck-member-profile__body');
    const status = el('p','Loading published member stats…','ck-member-profile__full'); status.setAttribute('role','status');
    body.append(status); dialog.append(header,body); document.body.append(dialog);
    dialog.addEventListener('close',()=>{dialog.remove(); if(button.isConnected)button.focus();},{once:true});
    dialog.showModal(); close.focus();
    try {
      const r = await fetch('/api/member-profile?id='+encodeURIComponent(button.dataset.memberProfile),{credentials:'same-origin',cache:'no-store'});
      if(!r.ok) throw new Error();
      const profile = await r.json();
      if(!dialog.isConnected) return;
      title.textContent=profile.displayName;
      body.replaceChildren();
      const card=(heading,value,note)=>{const c=el('article',null,'ck-member-profile__card');c.append(el('h3',heading),el('strong',value),el('p',note));return c;};
      const rate=profile.hitRate;
      body.append(card('Strike rate',rate ? rate.percent+'%' : 'Unavailable',rate ? rate.hits+' of '+rate.decided+' settled results' : 'No matching published record with a verified denominator.'));
      body.append(card('Recorded hits',rate ? String(rate.hits) : 'Unavailable',rate ? rate.timeframe : 'No confirmed denominator.'));
      const locked=el('article',null,'ck-member-profile__card ck-member-profile__full');
      locked.append(el('h3','Private details'),el('p','Locked: Play Coin bankroll, Play Coin profit/loss and historical leaderboard appearances. These details are not shared.'));
      body.append(locked);
    } catch { status.textContent='Member profile unavailable.'; }
  }
  document.addEventListener('click',event=>{
    const button=event.target.closest('button[data-member-profile]');
    if(allowed && button && !button.hidden) open(button);
  });
})();
