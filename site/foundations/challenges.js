/* COURT KINGZ Challenge Centre foundation.
 * Source: https://github.com/controlmars1-byte/bla-members-bundle/blob/team-notes/specs/challenge-centre.md
 * Clutch: https://github.com/controlmars1-byte/bla-members-bundle/blob/team-notes/specs/clutch-mode.md
 * Owner update 10 Dec 2026: three-point visuals use a hoop; member success
 * follows the saved accepted entry, independent of the challenge goal.
 * One-Way Middling climbs only per verified completed leg.
 * No Coin mutations, settlement or invented player/odds data.
 */

const modes = [
  {id:'three-pm', title:'3PM Challenge', category:'props', mark:'03', eyebrow:'Three-point made', route:'three-point-made', routeLabel:'Open the hoop view', description:'Hoop celebrations follow verified made threes. Your saved entry sets your success target.', summary:'Your accepted entry controls when your target is reached. The overall challenge goal remains separate. Official rounds need approval before entry opens.', rules:[['Your entry and the challenge goal','Your own accepted Over 4.5 entry first reaches its target at 5 made threes; Over 3.5 reaches it at 4. An inclusive 2+ target means at least 2. These are rule examples, not available entries or odds. A separate challenge goal, such as 7, does not change your entry threshold. Without your verified accepted entry, no success is shown.'],['Matchup quality','PERFECT (95–100) qualifies by default. ELITE is 90–94, GOOD is 80–89, and below 80 is REJECT. Missing critical data leaves a selection pending or rejected.'],['Stake structure','Standard selection: 1 unit. Extension 1: 0.5 units. Extension 2: 0.5 units. Total simulated exposure: 2 units. Extensions must be no more than two made three-pointers above the standard line.'],['Verified markets','Standard odds must be between 1.00 and 1.90. Higher lines seek plus-money opportunities where available. Only verified available lines and odds may be used.'],['Nominations','Tiffany and the Top Three members by verified settled 3PM prop hit percentage may nominate. Each nomination requires administrator approval.']]},
  {id:'ladder', title:'Ladder Challenge', category:'props', mark:'01', eyebrow:'Climb together', description:'Create your own ladder or follow Tiffany, the Top Three, and eligible members.', summary:'Each follower keeps an independent ladder and selection history. Published member ladders require Orbit or higher.', rules:[['Entry','The original specification sets 50 virtual Coins to create or follow a ladder. Confirm the published entry cost before joining; no entry is available in this foundation.'],['Selections','A maximum of two displayed player-prop legs. Use only eligible lines and odds already available in the Ladder Challenge.'],['Daily customisation','One free edit window per day, per ladder. Change either or both legs before the relevant games start. Each selection locks at its game start.'],['Independent progress','Editing your followed ladder never changes the original creator’s selections. Preserve the original selections and full change history.']]},
  {id:'one-way', title:'One-Way Middling', category:'props', mark:'02', eyebrow:'One verified leg at a time', route:'one-way-middling', routeLabel:'Open the climbing ladder', description:'A fictional character climbs one rung for each completed, verified challenge leg.', summary:'The ladder moves on verified leg completions, not raw NBA three-point counts. Settlement mechanics need approval before entry opens.', rules:[['Rules before entry','Publish how lines are selected, exposure is allocated, and wins, losses, pushes and voids are calculated before accepting entries.'],['Verified information','Use only available player markets and verified odds. Show exposure, potential returns, status and result history.'],['Independent mode','Keep this separate from the standard Ladder and three-over 3PM Challenge.']]},
  // Original canonical mode: 3PM Ladder. Owner now requests hoop milestones.
  {id:'three-pm-ladder', title:'3PM Milestones', category:'props', mark:'04', eyebrow:'Live SWISH experience', route:'three-point-made', routeLabel:'View live three-point milestones', description:'Follow verified made-three totals, your accepted entry target and the overall challenge goal.', summary:'The live three-point view uses a basketball hoop. Your accepted entry threshold and the overall challenge goal stay separate; neither can be replaced by a shared success target for every member.', rules:[['Confirmed counts','Verified box-score counts update one large circular counter, including makes below your accepted line. Only new qualifying makes celebrate; repeated polls never replay them.'],['SWISH','A newly observed make at or above your accepted threshold triggers the hoop-and-net celebration. Swish sound is optional and starts off. Delayed or stale counts are labelled.'],['Progress','Show the member’s verified accepted entry threshold separately from the overall goal. A stat correction can remove a reached target. Display progress never settles a wager or pays a reward.']]},
  {id:'clutch', title:'Clutch Mode', category:'props', mark:'05', eyebrow:'Five picks. One screen.', description:'Tiffany, three leading members and your own superstar ladder share the TV view.', summary:'Five independent selections compete side by side. Tiffany and Top Three picks require approval before they appear publicly.', rules:[['The five selections','Tiffany AI, Top Member #1, #2, #3, and Your Pick. Top members are ranked by verified historical prop hit percentage. Picks remain independent.'],['Three-rung ladder','Each selection has three separate Over rungs with verified odds, stake, gross return, net result, live points and settlement status.'],['Optional star floor','An opposing-star floor can use 1.20+ combined odds where verified markets exist. Do not force a pick when reliable data or odds are missing.'],['Separate records','Keep Clutch and 3PM Ladder staking and performance records separate. Track hit percentage, ROI and net result independently.']]},
  {id:'special', title:'Special Challenges', category:'events', mark:'06', eyebrow:'For the big occasions', description:'Limited-time events with their own schedules, entry rules and milestones.', summary:'Each approved event publishes its dates, eligibility, markets and rewards before it opens.', rules:[['Event details','An administrator sets the title, description, start and end dates, eligible markets, selection limits and entry terms.'],['Published rules','Show availability, eligibility and virtual Coin rewards before entry. An example event is not an active competition.'],['Results','Only approved, verified outcomes can close and settle the competition.']]},
  {id:'members', title:'Member Competitions', category:'community', mark:'07', eyebrow:'Find your competition', description:'Public member competitions and supported private invitations, with independent results.', summary:'Every competition needs clear rules and a schedule before members join.', rules:[['Compete fairly','Show the entry process, start and end times, individual selections and leaderboard.'],['Locked selections','Selections cannot change once locked. Prevent duplicate results and preserve a full entry and result history.'],['Virtual Coins','Use the existing virtual Coin system only. No real-money execution is part of this foundation.']]},
  {id:'season', title:'Season Champions', category:'events', mark:'08', eyebrow:'Build a season story', description:'Follow weekly and monthly rankings through a season-long championship.', summary:'Accumulate verified competition results and retain a permanent champions archive.', rules:[['Season view','Show registration, season progress, weekly and monthly rankings, accumulated points and championship stages.'],['Performance','Track challenges, wins, losses, pushes, hit percentage, virtual Coin performance, ROI and current streak.'],['Honest history','Exclude pushes from the win/loss hit-percentage denominator. Preserve settled losses and historical results.']]}
];

const gradeWeights = [['Opponent three-point defence',20],['Player recent performance',20],['Three-point attempts',15],['Minutes and role',15],['Positional matchup',10],['Pace and game environment',10],['Injuries and defensive changes',10]];

const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function renderThreePmRules() {
  const mode = modes.find(item => item.id === 'three-pm');
  const disclosure = (title, body) => `<details class="ckch-rules ck3pm-disclosure"><summary>${escape(title)} <span class="ck3pm-chevron" aria-hidden="true">›</span></summary><div class="ck3pm-disclosure-body">${body}</div></details>`;
  return `<div data-3pm-rules>${mode.rules.map(([title,text]) => disclosure(title, `<p>${escape(text)}</p>` + (title === 'Stake structure' ? `<div class="ckch-exposure"><div class="ckch-exposure-title"><h3>Three selections</h3><span>2 units total</span></div><ol><li><div><strong>Standard line</strong><small>Verified line and odds required</small></div><span>1 <small>unit</small></span></li><li><div><strong>Extension 1</strong><small>Higher available three-point line</small></div><span>0.5 <small>units</small></span></li><li><div><strong>Extension 2</strong><small>Within two made threes of standard</small></div><span>0.5 <small>units</small></span></li></ol></div>` : ''))).join('')}${disclosure('How matchups are graded', `<div class="ckch-grade-body"><p>Only PERFECT-grade opportunities qualify by default. Missing critical information is marked pending or rejected.</p><div class="ckch-grade-bands"><span><strong>95–100</strong>PERFECT</span><span><strong>90–94</strong>ELITE</span><span><strong>80–89</strong>GOOD</span><span><strong>&lt;80</strong>REJECT</span></div></div>`)}${disclosure('Matchup factor weights', `<div class="ckch-grade-body"><table><caption>Matchup factor weights</caption><thead><tr><th scope="col">Factor</th><th scope="col">Weight</th></tr></thead><tbody>${gradeWeights.map(([name,weight])=>`<tr><th scope="row">${escape(name)}</th><td>${weight}%</td></tr>`).join('')}</tbody><tfoot><tr><th scope="row">Total</th><td>100%</td></tr></tfoot></table></div>`)}${disclosure('Funding method · Pending approval', `<div class="ckch-funding"><span class="ckch-funding-dot" aria-hidden="true"></span><div><h3>Funding method awaiting approval</h3><p><strong>Option A:</strong> all three simulated stakes upfront.<br><strong>Option B:</strong> extensions funded from the standard selection’s winning return/profit.</p><p>The administrator must confirm the method before entry opens.</p></div></div>`)}</div>`;
}

export function mountChallenges(container, {notify} = {}) {
  if (!container || typeof container.querySelector !== 'function') throw new TypeError('A Challenge Centre container is required.');
  let selected = 'three-pm';
  let category = 'all';
  let query = '';
  const controller = new AbortController();
  const signal = controller.signal;

  container.innerHTML = `<section class="ckch" aria-labelledby="ckch-title">
    <header class="ckch-heading"><div><p class="ckch-kicker">THE CHALLENGE CENTRE</p><h1 id="ckch-title">Make your next move.</h1><p class="ckch-intro">Find your challenge. Follow your progress. Build your COURT KINGZ story.</p></div><span class="ckch-mode-count"><strong>08</strong><span>distinct modes</span></span></header>
    <div class="ckch-toolbar"><div class="ckch-filters" role="group" aria-label="Filter challenge modes"><button type="button" class="ckch-filter" data-category="all" aria-pressed="true">All modes</button><button type="button" class="ckch-filter" data-category="props" aria-pressed="false">Player props</button><button type="button" class="ckch-filter" data-category="community" aria-pressed="false">Community</button><button type="button" class="ckch-filter" data-category="events" aria-pressed="false">Seasons &amp; events</button></div><label class="ckch-search"><span class="ckch-sr">Search challenges</span><input type="search" placeholder="Find a challenge" aria-label="Search challenges" maxlength="100"></label></div>
    <div class="ckch-layout"><div class="ckch-catalog"><p class="ckch-results" aria-live="polite"></p><div class="ckch-cards"></div></div><section class="ckch-detail" aria-labelledby="ckch-detail-title"></section></div>
    <p class="ckch-footnote">Coins are virtual and remain inside COURT KINGZ. Challenge entry stays closed until the rules, data and required approvals are ready.</p>
  </section>`;

  const cards = container.querySelector('.ckch-cards');
  const detail = container.querySelector('.ckch-detail');
  const results = container.querySelector('.ckch-results');

  function renderCatalog() {
    const shown = modes.filter(mode => (category === 'all' || mode.category === category) && `${mode.title} ${mode.description}`.toLowerCase().includes(query));
    results.textContent = `${shown.length} ${shown.length === 1 ? 'mode' : 'modes'}${query ? ' matching your search' : ' to explore'}`;
    cards.innerHTML = shown.length ? shown.map(mode => `<button type="button" class="ckch-mode${selected === mode.id ? ' is-selected' : ''}" data-mode="${mode.id}" aria-pressed="${selected === mode.id}"><span class="ckch-mode-top"><span class="ckch-number">${mode.mark}</span><span class="ckch-status">Not open yet</span></span><span class="ckch-eyebrow">${escape(mode.eyebrow)}</span><span class="ckch-mode-title">${escape(mode.title)}</span><span class="ckch-mode-description">${escape(mode.description)}</span><span class="ckch-mode-link">Explore mode <span aria-hidden="true">↗</span></span></button>`).join('') : '<div class="ckch-search-empty"><h2>No challenges match.</h2><p>Try a different name or choose All modes.</p><button type="button" class="ckch-text-button" data-clear>Clear search and filters</button></div>';
    container.querySelectorAll('[data-category]').forEach(button => button.setAttribute('aria-pressed',String(button.dataset.category === category)));
  }

  function renderDetail(focus = false) {
    const mode = modes.find(item => item.id === selected);
    const opening = `<div class="ckch-detail-top"><p class="ckch-kicker">${escape(mode.eyebrow)}</p><span class="ckch-detail-number" aria-hidden="true">${mode.mark}</span></div><h2 id="ckch-detail-title" tabindex="-1">${escape(mode.title)}</h2>`;
    const summary = `<p class="ckch-detail-summary">${escape(mode.summary)}</p>${mode.route ? `<a class="ckch-open-experience" href="#${mode.route}">${escape(mode.routeLabel)} <span aria-hidden="true">↗</span></a>` : ''}`;
    const emptyRound = `<div class="ckch-empty-round"><span class="ckch-empty-icon" aria-hidden="true">◎</span><div><h3>No approved round yet</h3><p>${mode.id === 'one-way' ? 'The final settlement rules need approval before this mode can open.' : 'Approved selections, verified data and entry details will appear here when a round is ready.'}</p></div></div>`;
    const entry = `<button type="button" class="ckch-enter" disabled aria-describedby="ckch-entry-reason">Enter challenge <span aria-hidden="true">↗</span></button><p id="ckch-entry-reason" class="ckch-entry-reason">Entry unavailable · no Coins will be deducted.</p>`;
    const rules = `<details class="ckch-rules"><summary>Explore the rules <span aria-hidden="true">+</span></summary><div class="ckch-rule-list">${mode.rules.map(([title,text]) => `<section><h3>${escape(title)}</h3><p>${escape(text)}</p></section>`).join('')}</div></details>`;
    if (mode.id === 'three-pm') {
      detail.innerHTML = opening + emptyRound + summary + entry + renderThreePmRules();
    } else {
      const lineup = `${mode.id === 'clutch' ? '<div class="ckch-tv-lineup" aria-label="Clutch TV selections"><span>Tiffany AI</span><span>Top #1</span><span>Top #2</span><span>Top #3</span><span>Your pick</span></div>' : ''}`;
      detail.innerHTML = opening + summary + lineup + emptyRound + entry + rules;
    }
    if (focus) detail.querySelector('h2').focus({preventScroll:true});
  }

  container.addEventListener('click', event => {
    const filter = event.target.closest('[data-category]');
    if (filter && container.contains(filter)) { category = filter.dataset.category; renderCatalog(); return; }
    const card = event.target.closest('[data-mode]');
    if (card && container.contains(card)) {
      selected = card.dataset.mode;
      renderCatalog();
      renderDetail(true);
      if (window.matchMedia('(max-width: 720px)').matches) {
        detail.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
      }
      return;
    }
    if (event.target.closest('[data-clear]')) { category='all'; query=''; container.querySelector('input[type="search"]').value=''; renderCatalog(); }
  }, {signal});
  container.querySelector('input[type="search"]').addEventListener('input', event => {query=event.target.value.trim().toLowerCase(); renderCatalog();}, {signal});
  renderCatalog();
  renderDetail();
  return () => {controller.abort(); container.innerHTML='';};
}
