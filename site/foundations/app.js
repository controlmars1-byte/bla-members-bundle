import { AVATAR_SLOTS, reviewedImageUrl } from './assets.js';
import { mountSettings } from './settings.js';
import './experience-shell.js';
const DRAFT_KEY = 'ck.foundation.creator-draft.v1';
const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));

function mountGarage(main) {
  main.innerHTML = `<header class="ck-view-heading"><p class="ck-eyebrow">YOUR LOOK. YOUR CHARACTER.</p><h1>Avatar Garage</h1><p>Ten places for the Top 10 character collection. Your final artwork and models come next.</p><span class="ck-chip">Design placeholders · No purchases or unlocks</span></header><section class="ck-garage-grid" aria-label="Planned avatar collection">${AVATAR_SLOTS.map((slot, i) => `<article class="ck-avatar-card ${i === 0 ? 'ck-avatar-featured' : ''}" data-avatar-id="${escape(slot.id)}"><div class="ck-avatar-art"><span class="ck-avatar-number">${String(i + 1).padStart(2, '0')}</span><span class="ck-head-placeholder" aria-hidden="true"><i></i></span><img hidden alt="${escape(slot.imageAlt)}" data-avatar-image><span class="ck-avatar-art-label">ARTWORK TO COME</span></div><div class="ck-avatar-description"><p class="ck-eyebrow">${escape(slot.nameStatus)}</p><h2>${escape(slot.displayName)}</h2><p>2D artwork pending<br>3D model pending</p></div></article>`).join('')}</section><section class="ck-two-column ck-garage-notes"><div class="ck-panel"><p class="ck-eyebrow">THE ART DIRECTION</p><h2>Start with the personality.</h2><p>Add your original head designs and card artwork when they are ready. The garage keeps the same layout as the collection takes shape.</p><a class="ck-inline-link" href="#creator-studio">Prepare an artwork draft <span aria-hidden="true">↗</span></a></div><div class="ck-panel"><p class="ck-eyebrow">THE NEXT STEP</p><h2>From artwork to the court.</h2><p>Image previews and 3D game models are separate assets. This garage is a display foundation; model loading stays with the existing game.</p><p class="ck-small">Character names, rank prices and unlock requirements have not been finalised here.</p></div></section>`;
  for (const slot of AVATAR_SLOTS) {
    const src = reviewedImageUrl(slot.image);
    if (!src) continue;
    const card = main.querySelector(`[data-avatar-id="${slot.id}"]`);
    const img = card.querySelector('img');
    img.addEventListener('load', () => { img.hidden = false; card.querySelector('.ck-head-placeholder').hidden = true; card.querySelector('.ck-avatar-art-label').textContent = 'CONCEPT ARTWORK'; }, { once: true });
    img.addEventListener('error', () => { img.hidden = true; }, { once: true });
    img.src = src;
  }
  return () => {};
}

function readDraft() {
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (!saved || typeof saved !== 'object') return null;
    return { title: typeof saved.title === 'string' ? saved.title.slice(0, 80) : '', artist: typeof saved.artist === 'string' ? saved.artist.slice(0, 80) : '', category: ['card', 'avatar', 'vehicle', 'hat'].includes(saved.category) ? saved.category : '', description: typeof saved.description === 'string' ? saved.description.slice(0, 1000) : '', rights: saved.rights === true };
  } catch { return null; }
}

function mountCreators(main, notify) {
  main.innerHTML = `<header class="ck-view-heading"><p class="ck-eyebrow">MADE BY THE COMMUNITY</p><h1>Creator Studio</h1><p>Your ideas can become part of COURT KINGZ. Start with an original design and a story behind it.</p><span class="ck-chip">Local draft only · Submissions are not connected</span></header><div class="ck-creator-layout"><section class="ck-panel ck-draft-panel" aria-labelledby="creator-draft-title"><div class="ck-section-title"><div><p class="ck-eyebrow">STEP INTO THE STUDIO</p><h2 id="creator-draft-title">Prepare your artwork</h2></div><span class="ck-draft-status" data-draft-status>Unsaved draft</span></div><p class="ck-small ck-muted">Saving keeps text on this device. It does not upload your artwork, submit an entry or award rewards.</p><form class="ck-creator-form"><div class="ck-form-row"><label for="art-title">Design title <span>Required</span><input id="art-title" name="title" required maxlength="80" placeholder="Give your design a name" autocomplete="off"></label><label for="artist-name">Artist credit <span>Required</span><input id="artist-name" name="artist" required maxlength="80" placeholder="The name to credit" autocomplete="nickname"></label></div><label for="art-category">Design type <span>Required</span><select id="art-category" name="category" required><option value="">Choose a design type</option><option value="card">Player card</option><option value="avatar">Avatar head</option><option value="vehicle">Vehicle</option><option value="hat">Hat or accessory</option></select></label><label for="art-description">The story behind it <span>Required</span><textarea id="art-description" name="description" required maxlength="1000" rows="5" placeholder="Tell us about your character, the idea and the details you want people to notice."></textarea><small>Up to 1,000 characters.</small></label><label for="art-file">Preview an image <span>Optional</span><input id="art-file" name="image" type="file" accept="image/png,image/jpeg,image/webp" aria-describedby="art-file-help art-file-error"><small id="art-file-help">PNG, JPEG or WebP, up to 5 MiB. The image stays in this browser and is not saved with the text draft.</small><small id="art-file-error" class="ck-field-error" role="alert"></small></label><label class="ck-checkbox"><input type="checkbox" name="rights" required><span>This is my original work, or I have permission to use it.</span></label><div class="ck-actions"><button class="ck-button ck-button-gold" type="submit">Save draft on this device</button><button class="ck-button ck-button-quiet" type="button" data-clear-draft>Clear draft</button></div><p class="ck-form-feedback" role="status" aria-live="polite" data-draft-feedback></p></form></section><aside class="ck-creator-aside"><section class="ck-art-preview-panel" aria-labelledby="art-preview-title"><p class="ck-eyebrow">YOUR CANVAS</p><h2 id="art-preview-title">Artwork preview</h2><div class="ck-art-preview"><div class="ck-preview-empty"><span aria-hidden="true">✳</span><p>Your design goes here.</p><small>Choose a local image to preview it.</small></div><img hidden alt="Preview of your selected artwork" data-art-preview></div></section><section class="ck-panel ck-submission-flow"><p class="ck-eyebrow">THE PLANNED JOURNEY</p><ol><li><strong>Create</strong><span>Make something original.</span></li><li><strong>Review</strong><span>Approved submissions will enter the gallery.</span></li><li><strong>Celebrate</strong><span>Artist credit stays with the design.</span></li></ol><p class="ck-small ck-muted">Community voting, creator payments and Pinterest sharing will be connected in later releases.</p></section></aside></div>`;
  const form = main.querySelector('form');
  const status = main.querySelector('[data-draft-status]');
  const feedback = main.querySelector('[data-draft-feedback]');
  const fileInput = form.elements.image;
  const image = main.querySelector('[data-art-preview]');
  const imageEmpty = main.querySelector('.ck-preview-empty');
  const fileError = main.querySelector('#art-file-error');
  let imageUrl = null;
  let closed = false;
  let imageVersion = 0;
  const clearImage = () => { if (imageUrl) URL.revokeObjectURL(imageUrl); imageUrl = null; image.hidden = true; image.removeAttribute('src'); imageEmpty.hidden = false; };
  const draft = readDraft();
  if (draft) {
    for (const field of ['title', 'artist', 'category', 'description']) form.elements[field].value = draft[field];
    form.elements.rights.checked = draft.rights;
    status.textContent = 'Draft restored';
    feedback.textContent = 'Saved text restored from this device. Choose an image again if you want a preview.';
  }
  const onInput = () => { status.textContent = 'Unsaved changes'; feedback.textContent = ''; };
  const onFile = async () => {
    const version = ++imageVersion;
    clearImage();
    fileError.textContent = '';
    fileInput.setCustomValidity('');
    const file = fileInput.files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
      fileError.textContent = 'Choose a PNG, JPEG or WebP image no larger than 5 MiB.';
      fileInput.setCustomValidity(fileError.textContent);
      return;
    }
    imageUrl = URL.createObjectURL(file);
    image.src = imageUrl;
    try {
      await image.decode();
      if (closed || version !== imageVersion) return;
      image.hidden = false;
      imageEmpty.hidden = true;
    } catch {
      if (closed || version !== imageVersion) return;
      clearImage();
      fileError.textContent = 'This image could not be opened. Choose another PNG, JPEG or WebP file.';
      fileInput.setCustomValidity(fileError.textContent);
    }
  };
  const onSubmit = event => {
    event.preventDefault();
    for (const field of ['title', 'artist', 'description']) {
      form.elements[field].value = form.elements[field].value.trim();
      if (!form.elements[field].value) { form.elements[field].setCustomValidity('Please enter a value.'); form.elements[field].reportValidity(); form.elements[field].setCustomValidity(''); return; }
    }
    if (!form.reportValidity()) return;
    const value = { version: 1, title: form.elements.title.value, artist: form.elements.artist.value, category: form.elements.category.value, description: form.elements.description.value, rights: form.elements.rights.checked };
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(value));
      status.textContent = 'Saved on this device';
      feedback.textContent = 'Text draft saved on this device. Nothing has been submitted or uploaded.';
      notify('Creator text draft saved on this device.');
    } catch { feedback.textContent = 'This browser could not save the draft. Your text remains in the form; copy it before leaving.'; }
  };
  const clearButton = main.querySelector('[data-clear-draft]');
  const onClear = () => {
    try { localStorage.removeItem(DRAFT_KEY); } catch { feedback.textContent = 'The saved draft could not be removed in this browser.'; return; }
    imageVersion += 1; clearImage(); form.reset(); fileInput.setCustomValidity(''); fileError.textContent = ''; status.textContent = 'Unsaved draft'; feedback.textContent = 'Local draft cleared.'; form.elements.title.focus();
  };
  form.addEventListener('input', onInput);
  form.addEventListener('submit', onSubmit);
  fileInput.addEventListener('change', onFile);
  clearButton.addEventListener('click', onClear);
  return () => { closed = true; imageVersion += 1; clearImage(); form.removeEventListener('input', onInput); form.removeEventListener('submit', onSubmit); fileInput.removeEventListener('change', onFile); clearButton.removeEventListener('click', onClear); };
}

export const memberContentLabels = Object.freeze({
  'court-kings': 'Court Kings',
  challenges: 'Challenge Center',
  'three-point-made': '3-Point Made Challenge',
  'one-way-middling': 'One-Way Middling',
  'creator-studio': 'Creator Studio',
  'avatar-garage': 'Avatar Garage',
  'challenge-guide': 'How This Works',
});

// The 3PM Challenge catalogue page was removed. Old links open the Challenge Centre list.
const RETIRED_MEMBER_PAGES = Object.freeze({ 'three-pm': 'challenges' });

const LEGACY_NESTED_TABS = new Set([
  'ladder',
  'progress',
  'bot',
  'live-alerts',
  'daily-props',
  'ai-watching',
  'leaderboard',
  'forums',
  'settings',
  'slip',
  'how-it-works',
  'multi-builder',
  'bankroll',
]);

export function currentMemberContent() {
  const [path, query] = location.hash.slice(1).split('?');
  if (path !== '/') return null;
  const params = new URLSearchParams(query);
  const page = params.get('member');
  if (page === 'prop-scorecard') {
    params.set('member', 'court-kings');
    params.set('view', 'scorecard');
    history.replaceState(history.state, '', '#/?' + params.toString());
    return 'court-kings';
  }
  if (Object.hasOwn(RETIRED_MEMBER_PAGES, page)) {
    const next = RETIRED_MEMBER_PAGES[page];
    params.set('member', next);
    history.replaceState(history.state, '', '#/?' + params.toString());
    return next;
  }
  if (page === 'trophy-room') {
    params.set('member', 'leaderboard');
    const search = params.toString();
    history.replaceState(history.state, '', '#/' + (search ? '?' + search : ''));
    return 'leaderboard';
  }
  return Object.hasOwn(memberContentLabels, page) || LEGACY_NESTED_TABS.has(page) ? page : null;
}

export function setMemberContent(page) {
  if (Object.hasOwn(RETIRED_MEMBER_PAGES, page)) page = RETIRED_MEMBER_PAGES[page];
  const current = currentMemberContent();
  const query = new URLSearchParams(location.hash.split('?')[1]);
  if (page !== 'court-kings') query.delete('view');
  if (current === page && (page !== 'court-kings' || !query.has('view'))) return;
  if (!current && !Object.hasOwn(memberContentLabels, page)) return;
  if (Object.hasOwn(memberContentLabels, page)) query.set('member', page);
  else query.delete('member');
  const search = query.toString();
  history.replaceState(history.state, '', '#/' + (search ? '?' + search : ''));
}

const pendingMemberContentKey = 'ck.member.deep-link';
const directLink = currentMemberContent();
if (directLink) {
  try { sessionStorage.setItem(pendingMemberContentKey, directLink); } catch {}
}

export function resumeMemberContent() {
  let pending;
  try {
    pending = sessionStorage.getItem(pendingMemberContentKey);
    sessionStorage.removeItem(pendingMemberContentKey);
  } catch {}
  const current = currentMemberContent();
  if (current) return current;
  if (Object.hasOwn(RETIRED_MEMBER_PAGES, pending)) pending = RETIRED_MEMBER_PAGES[pending];
  if (!Object.hasOwn(memberContentLabels, pending) && !LEGACY_NESTED_TABS.has(pending)) return null;
  if (Object.hasOwn(memberContentLabels, pending)) setMemberContent(pending);
  return pending;
}

export function mountMemberContent(container, page, navigate) {
  if (Object.hasOwn(RETIRED_MEMBER_PAGES, page)) page = RETIRED_MEMBER_PAGES[page];
  const content = document.createElement('div');
  const status = document.createElement('p');
  status.className = 'mb-small';
  status.setAttribute('role', 'status');
  status.hidden = true;
  container.replaceChildren(content, status);
  const notify = message => { status.textContent = message; status.hidden = false; };
  let disposed = false;
  let cleanView;

  const onClick = event => {
    const link = event.target.closest('a[href^="#"]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const rawTarget = link.getAttribute('href').slice(1);
    const target = Object.hasOwn(RETIRED_MEMBER_PAGES, rawTarget) ? RETIRED_MEMBER_PAGES[rawTarget] : rawTarget;
    if (target === 'trophy-room') {
      event.preventDefault();
      navigate('leaderboard');
      return;
    }
    if (Object.hasOwn(memberContentLabels, target) || target === 'home') {
      event.preventDefault();
      navigate(target === 'home' ? 'ladder' : target);
      return;
    }
    const section = document.getElementById(target);
    if (section && content.contains(section)) {
      event.preventDefault();
      section.scrollIntoView({ block: 'start' });
    }
  };
  content.addEventListener('click', onClick);

  if (page === 'trophy-room') {
    navigate('leaderboard');
  } else if (page === 'creator-studio') cleanView = mountCreators(content, notify);
  else if (page === 'avatar-garage') cleanView = mountGarage(content);
  else if (page === 'challenge-guide') cleanView = mountSettings(content, { notify, showAppearance: false });
  else {
    const modules = {
      'court-kings': () => (location.pathname.replace(/\/+$/, '') === '/props'
        ? import('../court-kings/guest-props.js?v=1').then(module => module.mountGuestCourtKings)
        : import('../court-kings/board.js?v=player-dp-2x-type-118-nowrap-5-live-refresh-1-scorecard-stable-1-search-filter-compact-1-props-cards-readable-1-meshy-heads-2-scorecard-scroll-1-cushion-1-qualified-king-art-1-austin-props-dp-1-neon-finals-1-queen-alt-lines-1-graffiti-court-1-curry-props-dp-1-signal-results-2-two-line-chart-1-queen-elite-8-setup-overlay-1-week-note-1-alt-line-1').then(module => module.mountCourtKings)),
      challenges: () => import('./challenges.js').then(module => module.mountChallenges),
      'three-point-made': () => import('./live-hoop.js').then(module => module.mountLiveHoop),
      'one-way-middling': () => import('./middling-ladder.js').then(module => module.mountMiddlingLadder),
    };
    content.innerHTML = '<p role="status">Loading view…</p>';
    modules[page]().then(mount => {
      if (!disposed) cleanView = mount(content, { notify, navigate });
    }).catch(() => {
      if (!disposed) {
        content.innerHTML = '<p role="alert">The view could not load. Refresh the page to try again.</p>';
      }
    });
  }

  return () => {
    disposed = true;
    cleanView?.();
    content.removeEventListener('click', onClick);
    container.replaceChildren();
  };
}
